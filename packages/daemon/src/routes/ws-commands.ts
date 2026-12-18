// One handler per WebSocket command the browser can send (ClientCommand in
// @foreman/shared). websocket.ts parses and validates each message, then calls
// handleClientCommand, which looks the handler up by command type. Adding a
// command to the shared protocol fails type-checking here until it has a handler.
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { formatNodeId } from "@foreman/shared";
import { Types } from "@meshtastic/core";

import { createLogger } from "../logger.js";

import type { ConnectedDevice, DeviceManager } from "../device/device-manager.js";
import type { MqttGateway } from "../mqtt/gateway.js";
import type { PGlite } from "@electric-sql/pglite";
import type { ClientCommand, Message, ServerEvent } from "@foreman/shared";
import type { WebSocket } from "ws";

const log = createLogger("ws");

/** Everything a command handler may need, for the socket that sent the command. */
export interface WsCommandContext {
  socket: WebSocket;
  deviceManager: DeviceManager;
  /** Sockets that have opted in to raw packet streaming */
  packetSubscriptions: Set<WebSocket>;
  mqttGateway?: MqttGateway | null;
  db?: PGlite;
  broadcast?: (event: ServerEvent) => void;
}

type CommandType = ClientCommand["type"];
type CommandOf<T extends CommandType> = Extract<ClientCommand, { type: T }>;
type CommandHandler<T extends CommandType> = (
  ctx: WsCommandContext,
  command: CommandOf<T>,
) => Promise<void>;

/**
 * Updates a key=value pair in the root .env file.
 * If the key exists, its value is replaced in-place; if not, it is appended.
 */
function persistEnvVar(key: string, value: string): void {
  // The daemon runs from packages/daemon; the .env file is two levels up at the repo root.
  const envPath = resolve(process.cwd(), "../../.env");
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, "utf-8");
  const regex = new RegExp(`^${key}=.*$`, "m");
  const updated = regex.test(content)
    ? content.replace(regex, `${key}=${value}`)
    : `${content}\n${key}=${value}`;
  writeFileSync(envPath, updated, "utf-8");
}

function sendError(socket: WebSocket, code: string, message: string): void {
  socket.send(JSON.stringify({ type: "error", payload: { code, message } }));
}

/** The connected device, or undefined after telling the client it does not exist. */
function requireDevice(ctx: WsCommandContext, deviceId: string): ConnectedDevice | undefined {
  const device = ctx.deviceManager.getDevice(deviceId);
  if (!device) sendError(ctx.socket, "DEVICE_NOT_FOUND", `No device with id ${deviceId}`);
  return device;
}

const sendMessage: CommandHandler<"message:send"> = async (ctx, command) => {
  const { deviceId, text, toNodeId, channelIndex, wantAck } = command.payload;
  const device = requireDevice(ctx, deviceId);
  if (!device) return;
  let packetId: number;
  try {
    packetId = await device.meshDevice.sendText(
      text,
      toNodeId,
      wantAck,
      channelIndex as Types.ChannelNumber,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.warn({ deviceId, operation: "send-message", toNodeId, err }, "message send failed");
    ctx.socket.send(
      JSON.stringify({
        type: "message:send-failed",
        payload: {
          clientMsgId: command.payload.clientMsgId ?? null,
          deviceId,
          message,
        },
      } satisfies ServerEvent),
    );
    return;
  }
  const txTime = new Date().toISOString();
  const msgId = randomUUID();
  const myNodeId = ctx.deviceManager.getMyNodeId(deviceId) ?? 0;
  const ackStatus = wantAck ? "pending" : null;
  if (ctx.db) {
    await ctx.db.query(
      `INSERT INTO messages(id, packet_id, device_id, from_node_id, to_node_id, channel_index,
         text, rx_time, want_ack, role, ack_status, reply_to_packet_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'sent', $10, 0)`,
      [
        msgId,
        packetId,
        deviceId,
        myNodeId,
        toNodeId,
        channelIndex,
        text,
        txTime,
        wantAck,
        ackStatus,
      ],
    );
  }
  const sentMsg: Message = {
    id: msgId,
    packetId,
    fromNodeId: myNodeId,
    toNodeId,
    channelIndex,
    text,
    rxTime: txTime,
    rxSnr: null,
    rxRssi: null,
    hopLimit: null,
    wantAck,
    viaMqtt: false,
    role: "sent",
    ackStatus,
    ackAt: null,
    ackError: null,
    replyToPacketId: 0,
  };
  ctx.broadcast?.({ type: "message:sent", payload: sentMsg });
  log.info({ deviceId, packetId, operation: "send-message", toNodeId }, "message sent");
};

const subscribePackets: CommandHandler<"packets:subscribe"> = async (ctx, command) => {
  const { deviceId, enabled } = command.payload;
  if (!requireDevice(ctx, deviceId)) return;
  if (enabled) {
    ctx.packetSubscriptions.add(ctx.socket);
  } else {
    ctx.packetSubscriptions.delete(ctx.socket);
  }
  log.info({ deviceId, operation: "packet-subscription", enabled }, "packet subscription updated");
};

const listNodes: CommandHandler<"nodes:request-list"> = async (ctx, command) => {
  const { deviceId } = command.payload;
  if (!requireDevice(ctx, deviceId)) return;
  const nodes = await ctx.deviceManager.listNodes(deviceId);
  const event: ServerEvent = { type: "node:list", payload: nodes };
  ctx.socket.send(JSON.stringify(event));
  log.info({ deviceId, operation: "list-nodes", nodeCount: nodes.length }, "node list returned");
};

const listMqttNodes: CommandHandler<"mqtt_nodes:request-list"> = async (ctx) => {
  const nodes = ctx.mqttGateway ? await ctx.mqttGateway.listMqttNodes() : [];
  const event: ServerEvent = { type: "mqtt_node:list", payload: nodes };
  ctx.socket.send(JSON.stringify(event));
  log.info({ operation: "list-mqtt-nodes", nodeCount: nodes.length }, "MQTT node list returned");
};

const requestPosition: CommandHandler<"node:request-position"> = async (ctx, command) => {
  const { deviceId, nodeId } = command.payload;
  const device = requireDevice(ctx, deviceId);
  if (!device) return;
  // Re-emit cached GPS immediately so the frontend spinner clears with current data.
  // The requestPosition call below may or may not yield fresher data afterward.
  ctx.deviceManager.refreshGpsPosition(deviceId);
  // Fire-and-forget: ask the hardware for a fresh position in the background.
  device.meshDevice
    .requestPosition(nodeId)
    .then(() => {
      log.info(
        { deviceId, operation: "request-position", nodeId: formatNodeId(nodeId) },
        "node position requested",
      );
    })
    .catch((err: unknown) => {
      log.warn(
        { deviceId, operation: "request-position", nodeId: formatNodeId(nodeId), err },
        "node position request failed",
      );
    });
};

const traceroute: CommandHandler<"node:traceroute"> = async (ctx, command) => {
  const { deviceId, nodeId } = command.payload;
  const device = requireDevice(ctx, deviceId);
  if (!device) return;
  try {
    await device.meshDevice.traceRoute(nodeId);
    log.info(
      { deviceId, operation: "traceroute", nodeId: formatNodeId(nodeId) },
      "node traceroute requested",
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    log.warn(
      { deviceId, operation: "traceroute", nodeId: formatNodeId(nodeId), err },
      "node traceroute failed",
    );
    ctx.socket.send(
      JSON.stringify({
        type: "error",
        payload: { code: "NODE_UNREACHABLE", message: `Traceroute failed (${msg})`, nodeId },
      }),
    );
  }
};

const removeNode: CommandHandler<"node:remove"> = async (ctx, command) => {
  const { deviceId, nodeId } = command.payload;
  const device = requireDevice(ctx, deviceId);
  if (!device) return;
  try {
    // Tell the radio to wipe this node from its nodeDB via AdminMessage over serial
    await device.meshDevice.removeNodeByNum(nodeId);
    log.info(
      { deviceId, operation: "remove-node-device", nodeId: formatNodeId(nodeId) },
      "node removed from device database",
    );
  } catch (err: unknown) {
    log.warn(
      { deviceId, operation: "remove-node-device", nodeId: formatNodeId(nodeId), err },
      "serial node removal failed",
    );
    // Don't abort — still clear our local cache below so the UI refreshes
  }
  // Always clear from daemon's local DB so stale data doesn't linger
  if (ctx.db) {
    await ctx.db.query("DELETE FROM nodes WHERE device_id = $1 AND node_id = $2", [
      deviceId,
      nodeId,
    ]);
    log.info(
      { deviceId, operation: "remove-node-local", nodeId: formatNodeId(nodeId) },
      "node removed from local database",
    );
  }
  ctx.socket.send(
    JSON.stringify({ type: "node:removed", payload: { nodeId } } satisfies ServerEvent),
  );
};

const requestConfig: CommandHandler<"device:config-request"> = async (ctx, command) => {
  const { deviceId } = command.payload;
  const config = await ctx.deviceManager.getDeviceConfig(deviceId);
  if (!config) {
    sendError(ctx.socket, "DEVICE_NOT_FOUND", `No config for device ${deviceId}`);
    return;
  }
  ctx.socket.send(JSON.stringify({ type: "device:config", payload: config } satisfies ServerEvent));
  log.info({ deviceId, operation: "get-config" }, "device configuration returned");
};

const setConfig: CommandHandler<"device:set-config"> = async (ctx, command) => {
  const { deviceId, namespace, section, value } = command.payload;
  try {
    await ctx.deviceManager.applyConfigSection(
      deviceId,
      namespace,
      section,
      value as Record<string, unknown>,
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    ctx.socket.send(
      JSON.stringify({
        type: "error",
        payload: { code: "SET_CONFIG_FAILED", message: msg },
      } satisfies ServerEvent),
    );
  }
};

const toggleMqtt: CommandHandler<"mqtt:toggle"> = async (ctx, command) => {
  const { enabled } = command.payload;
  const { mqttGateway } = ctx;
  if (!mqttGateway) {
    ctx.socket.send(
      JSON.stringify({
        type: "error",
        payload: { code: "NO_MQTT", message: "MQTT gateway not configured" },
      } satisfies ServerEvent),
    );
    return;
  }
  if (enabled && !mqttGateway.isRunning) {
    mqttGateway.start();
    log.info({ operation: "toggle-mqtt", enabled: true }, "MQTT gateway started");
  } else if (!enabled && mqttGateway.isRunning) {
    mqttGateway.stop();
    log.info({ operation: "toggle-mqtt", enabled: false }, "MQTT gateway stopped");
  }
  // Persist the new state so the next restart honours the user's choice
  persistEnvVar("ENABLE_MQTT", enabled ? "true" : "false");
  // Broadcast new status to all clients
  ctx.broadcast?.({ type: "mqtt:status", payload: { enabled: mqttGateway.isRunning } });
};

const messageHistory: CommandHandler<"messages:request-history"> = async (ctx, command) => {
  const { deviceId, channelIndex, toNodeId, limit, before } = command.payload;
  if (!requireDevice(ctx, deviceId)) return;
  const messages = await ctx.deviceManager.getMessageHistory(deviceId, {
    channelIndex,
    toNodeId,
    limit,
    before,
  });
  const event: ServerEvent = { type: "message:history", payload: messages };
  ctx.socket.send(JSON.stringify(event));
  log.info(
    { deviceId, operation: "message-history", messageCount: messages.length },
    "message history returned",
  );
};

/** One entry per command type; TypeScript rejects a missing or extra entry. */
export const commandHandlers: { [T in CommandType]: CommandHandler<T> } = {
  "message:send": sendMessage,
  "packets:subscribe": subscribePackets,
  "nodes:request-list": listNodes,
  "mqtt_nodes:request-list": listMqttNodes,
  "node:request-position": requestPosition,
  "node:traceroute": traceroute,
  "node:remove": removeNode,
  "device:config-request": requestConfig,
  "device:set-config": setConfig,
  "mqtt:toggle": toggleMqtt,
  "messages:request-history": messageHistory,
};

/** Runs the handler for an already-validated command. */
export function handleClientCommand(command: ClientCommand, ctx: WsCommandContext): Promise<void> {
  const handler = commandHandlers[command.type] as CommandHandler<CommandType>;
  return handler(ctx, command);
}
