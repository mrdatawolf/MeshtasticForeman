// One conversation: its messages (with inline replies on the public channel),
// delivery state, and the compose box. MessagesPage picks the conversation;
// the messages store loads it and holds optimistic sends.
import { formatNodeId as nodeHex } from "@foreman/shared";
import { useState, useRef, useEffect } from "react";

import {
  useConversation,
  loadConversation,
  addOptimisticMessage,
  BROADCAST,
} from "../../store/messages.js";
import { foremanClient } from "../../ws/client.js";

import { formatTime, nodeName } from "./messageFormat.js";
import styles from "./ThreadView.module.css";

import type { NodeInfo, MqttNode, Message } from "@foreman/shared";

interface ThreadProps {
  nodeId: number;
  nodes: NodeInfo[];
  mqttNodes: MqttNode[];
  deviceId: string;
  onDeleteConversation: (nodeId: number) => void;
}

export function ThreadView({
  nodeId,
  nodes,
  mqttNodes,
  deviceId,
  onDeleteConversation,
}: ThreadProps) {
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

function sendBtnClass(disabled: boolean): string {
  return cx(styles.sendBtn, disabled && styles.sendBtnDisabled);
}
