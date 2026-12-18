// Owns /ws connections, initial snapshots and client-command dispatch.
// DeviceManager, MqttGateway and activity/console logs feed event fan-out.
// Raw packet events go only to subscribed sockets; other events go to all clients.
// Each client command is handled in ws-commands.ts.
import { clientCommandSchema } from "@foreman/shared";

import { consoleLog } from "../activity/console-log.js";
import { activityLog } from "../activity/log.js";
import { createLogger } from "../logger.js";

import { handleClientCommand } from "./ws-commands.js";

import type { DeviceManager } from "../device/device-manager.js";
import type { MqttGateway } from "../mqtt/gateway.js";
import type { PGlite } from "@electric-sql/pglite";
import type {
  ServerEvent,
  ClientCommand,
  MqttNode,
  ActivityEntry,
  LogEntry,
} from "@foreman/shared";
import type { FastifyInstance } from "fastify";
import type { WebSocket, RawData } from "ws";

const log = createLogger("ws");

export interface WsRouteHandle {
  /** Closes every currently-connected WebSocket client. */
  closeAll(code: number, reason: string): void;
}

/**
 * Single WebSocket endpoint at /ws
 * - On connect: sends current device list and node snapshot
 * - Forwards all DeviceManager events to connected clients
 * - Receives ClientCommands from the frontend
 */
export async function registerWsRoute(
  app: FastifyInstance,
  deviceManager: DeviceManager,
  mqttGateway?: MqttGateway | null,
  db?: PGlite,
): Promise<WsRouteHandle> {
  const clients = new Set<WebSocket>();
  /** Sockets that have opted in to raw packet streaming */
  const packetSubscriptions = new Set<WebSocket>();

  const broadcast = (event: ServerEvent) => {
    // packet:raw only goes to subscribed clients
    const targets = event.type === "packet:raw" ? packetSubscriptions : clients;
    const json = JSON.stringify(event);
    for (const client of targets) {
      if (client.readyState === 1 /* OPEN */) {
        client.send(json);
      }
    }
  };

  deviceManager.on("event", broadcast);

  // Forward mqtt_node:update events from the gateway to all WS clients
  mqttGateway?.on("mqtt_node:update", (node: MqttNode) => {
    const event: ServerEvent = { type: "mqtt_node:update", payload: node };
    broadcast(event);
  });

  // Stream new activity entries to all clients as they arrive
  activityLog.on("entry", (entry: ActivityEntry) => {
    const event: ServerEvent = { type: "activity:entry", payload: entry };
    broadcast(event);
  });

  // Stream console log lines to all clients
  consoleLog.on("entry", (entry: LogEntry) => {
    const event: ServerEvent = { type: "log:entry", payload: entry };
    broadcast(event);
  });

  app.get("/ws", { websocket: true }, (socket) => {
    clients.add(socket);
    log.info({ operation: "client-connect", clientCount: clients.size }, "client connected");

    // Send current state snapshot on connect
    deviceManager.listDevices().then(async (devices) => {
      const deviceListEvent: ServerEvent = {
        type: "device:list",
        payload: devices.map((d) => {
          const live = deviceManager.getDevice(d.id);
          return {
            id: d.id,
            name: d.name,
            port: d.port,
            status: deviceManager.getDeviceStatus(d.id),
            gpsFailed: deviceManager.isGpsFailed(d.id),
            notResponding: deviceManager.isNotResponding(d.id),
            connectedAt: live?.connectedAt ?? null,
            lastSeenAt: live?.connectedAt ?? d.last_seen ?? null,
            hardwareModel: d.hw_model ?? null,
            firmwareVersion: d.firmware ?? null,
            batteryLevel: deviceManager.getBatteryLevel(d.id),
            hasGpsPosition: deviceManager.hasGpsPosition(d.id),
            gpsDetail: deviceManager.getGpsDetail(d.id),
            ownNodeId: deviceManager.getMyNodeId(d.id) ?? null,
          };
        }),
      };
      socket.send(JSON.stringify(deviceListEvent));

      // Send all known nodes and config for each device
      for (const d of devices) {
        const nodes = await deviceManager.listNodes(d.id);
        if (nodes.length > 0) {
          socket.send(JSON.stringify({ type: "node:list", payload: nodes } satisfies ServerEvent));
        }
        const config = await deviceManager.getDeviceConfig(d.id);
        if (config) {
          socket.send(
            JSON.stringify({ type: "device:config", payload: config } satisfies ServerEvent),
          );
        }
      }

      // Send known MQTT-sourced nodes
      if (mqttGateway) {
        const mqttNodes = await mqttGateway.listMqttNodes();
        if (mqttNodes.length > 0) {
          const mqttListEvent: ServerEvent = { type: "mqtt_node:list", payload: mqttNodes };
          socket.send(JSON.stringify(mqttListEvent));
        }
      }

      // Send recent activity log snapshot
      const snapshot = activityLog.snapshot();
      if (snapshot.length > 0) {
        socket.send(
          JSON.stringify({ type: "activity:snapshot", payload: snapshot } satisfies ServerEvent),
        );
      }

      // Send console log snapshot
      const logSnapshot = consoleLog.snapshot();
      if (logSnapshot.length > 0) {
        socket.send(
          JSON.stringify({ type: "log:snapshot", payload: logSnapshot } satisfies ServerEvent),
        );
      }

      // Send current MQTT status
      socket.send(
        JSON.stringify({
          type: "mqtt:status",
          payload: { enabled: mqttGateway?.isRunning ?? false },
        } satisfies ServerEvent),
      );
    });

    socket.on("message", (raw: RawData) => {
      let parsed: ClientCommand;
      try {
        parsed = clientCommandSchema.parse(JSON.parse(raw.toString()));
      } catch {
        socket.send(
          JSON.stringify({
            type: "error",
            payload: { code: "INVALID_COMMAND", message: "Unrecognized command" },
          }),
        );
        return;
      }

      handleClientCommand(parsed, {
        socket,
        deviceManager,
        packetSubscriptions,
        mqttGateway,
        db,
        broadcast,
      }).catch((err) => {
        log.error(
          { operation: "handle-command", command: parsed.type, err },
          "command handling failed",
        );
        socket.send(
          JSON.stringify({
            type: "error",
            payload: { code: "COMMAND_ERROR", message: String(err.message) },
          }),
        );
      });
    });

    socket.on("close", () => {
      clients.delete(socket);
      packetSubscriptions.delete(socket);
      log.info(
        { operation: "client-disconnect", clientCount: clients.size },
        "client disconnected",
      );
    });
  });

  return {
    closeAll(code: number, reason: string): void {
      for (const client of Array.from(clients)) {
        if (client.readyState === 1 /* OPEN */) client.close(code, reason);
      }
    },
  };
}
