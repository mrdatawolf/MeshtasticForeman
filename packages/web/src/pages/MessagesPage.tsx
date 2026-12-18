// Owns conversation selection, thread rendering and message composition.
// The messages store supplies conversation loading and optimistic messages;
// foremanClient sends commands over the shared WebSocket connection.
// Unfiltered nodes resolve names while pickerNodes limits conversation choices.
import { formatNodeId as nodeHex, resolveNodeName } from "@foreman/shared";
import { useState, useRef, useEffect, useCallback } from "react";

import {
  useConversationList,
  useConversation,
  loadConversation,
  addOptimisticMessage,
  clearConversation,
  BROADCAST,
} from "../store/messages.js";
import { foremanClient } from "../ws/client.js";

import styles from "./MessagesPage.module.css";

import type { DeviceInfo, NodeInfo, MqttNode, Message } from "@foreman/shared";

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

function nodeName(nodeId: number, nodes: NodeInfo[], mqttNodes: MqttNode[]): string {
  if (nodeId === BROADCAST) return "Public Channel";
  const mesh = nodes.find((n) => n.nodeId === nodeId);
  const mqtt = mqttNodes.find((n) => n.nodeId === nodeId);
  return resolveNodeName(nodeId, [mesh ?? {}, mqtt ?? {}], {
    preference: ["shortName", "longName"],
  });
}

function formatTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (diffDays < 7)
    return (
      d.toLocaleDateString([], { weekday: "short" }) +
      " " +
      d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function truncate(text: string | null, max: number): string {
  if (!text) return "(encrypted)";
  if (text.length <= max) return text;
  return text.slice(0, max) + "…";
}

// ─── Thread view ─────────────────────────────────────────────────────────────

interface ThreadProps {
  nodeId: number;
  nodes: NodeInfo[];
  mqttNodes: MqttNode[];
  deviceId: string;
  onDeleteConversation: (nodeId: number) => void;
}

function ThreadView({ nodeId, nodes, mqttNodes, deviceId, onDeleteConversation }: ThreadProps) {
  const messages = useConversation(nodeId);
  const [msgText, setMsgText] = useState("");
  const [channel, setChannel] = useState(0);
  const [sending, setSending] = useState(false);
  const msgEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadConversation(deviceId, nodeId);
  }, [deviceId, nodeId]);

  useEffect(() => {
    msgEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function sendMessage() {
    if (!msgText.trim() || sending) return;
    setSending(true);
    const clientMsgId = `local-${Date.now()}-${crypto.randomUUID()}`;
    foremanClient.send({
      type: "message:send",
      payload: {
        deviceId,
        toNodeId: nodeId,
        text: msgText.trim(),
        channelIndex: channel,
        wantAck: true,
        clientMsgId,
      },
    });
    const optimistic: Message = {
      id: clientMsgId,
      packetId: 0,
      fromNodeId: 0,
      toNodeId: nodeId,
      channelIndex: channel,
      text: msgText.trim(),
      rxTime: new Date().toISOString(),
      rxSnr: null,
      rxRssi: null,
      hopLimit: null,
      wantAck: true,
      viaMqtt: false,
      role: "sent",
      ackStatus: "pending",
      ackAt: null,
      ackError: null,
      replyToPacketId: 0,
    };
    addOptimisticMessage(optimistic);
    setMsgText("");
    setTimeout(() => setSending(false), 5000);
  }

  const name = nodeName(nodeId, nodes, mqttNodes);
  const isBroadcast = nodeId === BROADCAST;

  // Build a packetId → message index for reply lookups (broadcast only).
  const byPacketId = isBroadcast
    ? new Map(messages.filter((m) => m.packetId !== 0).map((m) => [m.packetId, m]))
    : null;

  // Split into top-level messages and replies.
  // A reply is any message with replyToPacketId !== 0 whose parent is in the
  // current window. Orphaned replies (parent pruned) are shown as top-level.
  const replyChildren = isBroadcast
    ? (() => {
        const map = new Map<string, Message[]>();
        for (const m of messages) {
          if (m.replyToPacketId !== 0 && byPacketId?.has(m.replyToPacketId)) {
            const parent = byPacketId.get(m.replyToPacketId)!;
            const bucket = map.get(parent.id) ?? [];
            bucket.push(m);
            map.set(parent.id, bucket);
          }
        }
        return map;
      })()
    : null;

  const isInlineReply = (m: Message) =>
    isBroadcast && m.replyToPacketId !== 0 && byPacketId?.has(m.replyToPacketId);

  function renderBubble(m: Message, indent = false) {
    const outgoing = m.role === "sent";
    return (
      <div key={m.id} className={bubbleWrapClass(outgoing, indent)}>
        {indent && <div className={styles.replyConnector} />}
        <div className={bubbleClass(outgoing, m.role === "relayed", indent)}>
          {m.role === "relayed" && <div className={styles.relayedLabel}>relayed</div>}
          {isBroadcast && !outgoing && (
            <div className={styles.senderLabel}>{nodeName(m.fromNodeId, nodes, mqttNodes)}</div>
          )}
          {indent && (
            <div className={styles.replyingToLabel}>
              ↩ replying to{" "}
              {nodeName(
                byPacketId?.get(m.replyToPacketId)?.fromNodeId ?? m.replyToPacketId,
                nodes,
                mqttNodes,
              )}
            </div>
          )}
          <div className={cx(styles.msgText, m.role === "relayed" && styles.msgTextRelayed)}>
            {m.text ?? <em className={styles.encrypted}>encrypted</em>}
          </div>
          <div className={styles.msgMeta}>
            {formatTime(m.rxTime)}
            {m.rxSnr != null && ` · SNR ${m.rxSnr.toFixed(1)}`}
            {m.viaMqtt && " · MQTT"}
            {outgoing && m.ackStatus === "pending" && (
              <span className={styles.ackPending} title="Waiting for ACK">
                ⏳
              </span>
            )}
            {outgoing && m.ackStatus === "acked" && (
              <span className={styles.ackOk} title="Delivered">
                ✓
              </span>
            )}
            {outgoing && m.ackStatus === "error" && (
              <span className={styles.ackErr} title={m.ackError ?? "Delivery failed"}>
                ✗
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.thread}>
      <div className={styles.threadHeader}>
        <div className={styles.threadTitle}>
          <span className={styles.threadName}>{name}</span>
          {nodeId !== BROADCAST && <span className={styles.threadHex}>{nodeHex(nodeId)}</span>}
        </div>
        <button
          className={styles.deleteBtn}
          onClick={() => onDeleteConversation(nodeId)}
          title="Delete this conversation"
        >
          Delete All
        </button>
      </div>

      <div className={styles.messageList}>
        {messages.length === 0 ? (
          <div className={styles.empty}>No messages yet.</div>
        ) : (
          messages
            .filter((m) => !isInlineReply(m))
            .map((m) => (
              <div key={m.id}>
                {renderBubble(m, false)}
                {replyChildren?.get(m.id)?.map((r) => renderBubble(r, true))}
              </div>
            ))
        )}
        <div ref={msgEndRef} />
      </div>

      <div className={styles.compose}>
        <select
          className={styles.channelSelect}
          value={channel}
          onChange={(e) => setChannel(Number(e.target.value))}
          title="Channel"
        >
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <option key={i} value={i}>
              Ch {i}
            </option>
          ))}
        </select>
        <input
          className={styles.msgInput}
          placeholder="Send a message…"
          value={msgText}
          onChange={(e) => setMsgText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          maxLength={228}
        />
        <button
          className={sendBtnClass(sending || !msgText.trim())}
          disabled={sending || !msgText.trim()}
          onClick={sendMessage}
        >
          {sending ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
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

function bubbleWrapClass(outgoing: boolean, indent: boolean): string {
  return cx(
    styles.bubbleWrap,
    outgoing && styles.bubbleWrapOutgoing,
    indent && styles.bubbleWrapIndent,
  );
}

/** Relayed wins over reply, which wins over outgoing (see the CSS rule order). */
function bubbleClass(outgoing: boolean, relayed: boolean, reply = false): string {
  return cx(
    styles.bubble,
    outgoing && styles.bubbleOutgoing,
    reply && styles.bubbleReply,
    relayed && styles.bubbleRelayed,
  );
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

function sendBtnClass(disabled: boolean): string {
  return cx(styles.sendBtn, disabled && styles.sendBtnDisabled);
}
