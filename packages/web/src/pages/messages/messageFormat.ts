// Name and time formatting shared by the messages page and its thread view.
import { resolveNodeName } from "@foreman/shared";

import { BROADCAST } from "../../store/messages.js";

import type { MqttNode, NodeInfo } from "@foreman/shared";

export function nodeName(nodeId: number, nodes: NodeInfo[], mqttNodes: MqttNode[]): string {
  if (nodeId === BROADCAST) return "Public Channel";
  const mesh = nodes.find((n) => n.nodeId === nodeId);
  const mqtt = mqttNodes.find((n) => n.nodeId === nodeId);
  return resolveNodeName(nodeId, [mesh ?? {}, mqtt ?? {}], {
    preference: ["shortName", "longName"],
  });
}

export function formatTime(iso: string) {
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
