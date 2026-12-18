// Owns conversation selection, thread rendering and message composition.
// The messages store supplies conversation loading and optimistic messages;
// foremanClient sends commands over the shared WebSocket connection.
// Unfiltered nodes resolve names while pickerNodes limits conversation choices.
import { formatNodeId as nodeHex, resolveNodeName } from "@foreman/shared";
import { useState, useRef, useEffect, useCallback } from "react";

import { useConversationList, loadConversation, clearConversation } from "../store/messages.js";

import { formatTime, nodeName } from "./messages/messageFormat.js";
import { ThreadView } from "./messages/ThreadView.js";
import styles from "./MessagesPage.module.css";

import type { DeviceInfo, NodeInfo, MqttNode } from "@foreman/shared";

interface Props {
  devices: DeviceInfo[];
  /** Unfiltered, so names resolve for nodes the last-seen filter hides. */
  nodes: NodeInfo[];
  mqttNodes: MqttNode[];
  /** Mesh nodes offered when starting a conversation. */
  pickerNodes: NodeInfo[];
  initialNodeId?: number | null;
  onInitialNodeConsumed?: () => void;
}

function truncate(text: string | null, max: number): string {
  if (!text) return "(encrypted)";
  if (text.length <= max) return text;
  return text.slice(0, max) + "…";
}

// ─── Main page ───────────────────────────────────────────────────────────────

export function MessagesPage({
  devices,
  nodes,
  mqttNodes,
  pickerNodes,
  initialNodeId,
  onInitialNodeConsumed,
}: Props) {
  const conversations = useConversationList();
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const deviceId = devices.find((d) => d.status === "connected")?.id ?? null;

  const deleteConversation = useCallback(
    async (nodeId: number) => {
      if (!deviceId) return;
      const name = nodeName(nodeId, nodes, mqttNodes);
      const ok = window.confirm(`Delete conversation with ${name}?`);
      if (!ok) return;
      await fetch(`/api/devices/${deviceId}/messages/${nodeId}`, { method: "DELETE" });
      clearConversation(nodeId);
      setSelectedNodeId((current) => {
        if (current !== nodeId) return current;
        const remaining = conversations.filter((c) => c.nodeId !== nodeId);
        return remaining[0]?.nodeId ?? null;
      });
    },
    [conversations, deviceId, mqttNodes, nodes],
  );

  // Honour external navigation (e.g. "✉ Msg" from Nodes page)
  useEffect(() => {
    if (initialNodeId != null) {
      setSelectedNodeId(initialNodeId);
      onInitialNodeConsumed?.();
    }
  }, [initialNodeId, onInitialNodeConsumed]);

  // Auto-select first conversation when list first populates (only if nothing targeted)
  useEffect(() => {
    if (selectedNodeId == null && conversations.length > 0) {
      setSelectedNodeId(conversations[0].nodeId);
    }
  }, [conversations, selectedNodeId]);

  // Close picker on outside click
  useEffect(() => {
    if (!pickerOpen) return;
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [pickerOpen]);

  const openConversation = useCallback(
    (nodeId: number) => {
      setSelectedNodeId(nodeId);
      setPickerOpen(false);
      if (deviceId) loadConversation(deviceId, nodeId);
    },
    [deviceId],
  );

  // Mesh nodes sorted by most-recently-heard for the picker
  const meshNodesSorted = [...pickerNodes].sort((a, b) => {
    if (!a.lastHeard) return 1;
    if (!b.lastHeard) return -1;
    return new Date(b.lastHeard).getTime() - new Date(a.lastHeard).getTime();
  });

  return (
    <div className={styles.page}>
      {/* Left: conversation list */}
      <div className={styles.sidebar}>
        {/* Header row is outside the scrollable area so the picker dropdown can overflow freely */}
        <div className={styles.sidebarHeaderRow}>
          <span className={styles.sidebarHeader}>Conversations</span>
          {deviceId && (
            <div ref={pickerRef} className={styles.pickerAnchor}>
              <button
                className={newBtnClass(pickerOpen)}
                onClick={() => setPickerOpen((v) => !v)}
                title="Start a new conversation"
              >
                + New
              </button>
              {pickerOpen && (
                <div className={styles.picker}>
                  <div className={styles.pickerLabel}>Local mesh nodes</div>
                  {meshNodesSorted.length === 0 ? (
                    <div className={styles.pickerEmpty}>
                      {nodes.length > 0
                        ? "No mesh nodes in this time range."
                        : "No mesh nodes seen yet."}
                    </div>
                  ) : (
                    meshNodesSorted.map((n) => (
                      <button
                        key={n.nodeId}
                        className={pickerRowClass(n.nodeId === selectedNodeId)}
                        onClick={() => openConversation(n.nodeId)}
                      >
                        <span className={styles.pickerName}>
                          {resolveNodeName(n.nodeId, n, {
                            preference: ["shortName", "longName"],
                          })}
                        </span>
                        {n.longName && n.shortName && (
                          <span className={styles.pickerSub}>{n.longName}</span>
                        )}
                        <span className={styles.pickerHex}>{nodeHex(n.nodeId)}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        <div className={styles.sidebarList}>
          {conversations.length === 0 ? (
            <div className={styles.empty}>No conversations yet.</div>
          ) : (
            conversations.map(({ nodeId, lastMessage }) => {
              const name = nodeName(nodeId, nodes, mqttNodes);
              const active = nodeId === selectedNodeId;
              return (
                <button
                  key={nodeId}
                  className={convoRowClass(active)}
                  onClick={() => setSelectedNodeId(nodeId)}
                >
                  <div className={styles.convoName}>{name}</div>
                  <div className={styles.convoPreview}>{truncate(lastMessage.text, 40)}</div>
                  <div className={styles.convoTime}>{formatTime(lastMessage.rxTime)}</div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: thread */}
      <div className={styles.threadPane}>
        {selectedNodeId != null && deviceId != null ? (
          <ThreadView
            key={selectedNodeId}
            nodeId={selectedNodeId}
            nodes={nodes}
            mqttNodes={mqttNodes}
            deviceId={deviceId}
            onDeleteConversation={deleteConversation}
          />
        ) : (
          <div className={styles.placeholder}>
            {deviceId == null ? "No device connected." : "Select a conversation."}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Class names ─────────────────────────────────────────────────────────────

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

function newBtnClass(open: boolean): string {
  return cx(styles.newBtn, open && styles.newBtnOpen);
}

function pickerRowClass(active: boolean): string {
  return cx(styles.pickerRow, active && styles.pickerRowActive);
}

function convoRowClass(active: boolean): string {
  return cx(styles.convoRow, active && styles.convoRowActive);
}
