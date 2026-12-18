// Subscribes one connection's handlers to every MeshDevice event: messages,
// packets, node info, positions (including the radio's own GPS fix), status,
// config, channels, telemetry and traceroutes. Each handler hands off to a
// sibling handler module and logs its own failures. DeviceManager calls this once
// per connection, before configure(), so nothing the radio sends is missed.
import { formatNodeId } from "@foreman/shared";
import { Types } from "@meshtastic/core";

import { createLogger } from "../logger.js";

import {
  handleChannelPacket,
  handleConfigPacket,
  handleModuleConfigPacket,
  type ConfigurationHandlerDeps,
} from "./configuration-handler.js";
import { adaptNodeInfo, adaptPosition, adaptTelemetry } from "./meshtastic-adapter.js";
import { handleMessage } from "./message-handler.js";
import { handleNodeInfo, handlePosition } from "./node-update-handler.js";
import { handleRawPacket } from "./raw-packet-handler.js";
import { handleTelemetry } from "./telemetry-handler.js";
import { handleTraceroutePacket } from "./traceroute-handler.js";

import type { ConnectedDevice } from "./device-manager.js";
import type { GpsTracker } from "./gps-tracker.js";
import type { ConnectionStats, RespondingTracker } from "./responding-tracker.js";
import type { PGlite } from "@electric-sql/pglite";
import type { ServerEvent } from "@foreman/shared";

const log = createLogger("devices");

/** What the event handlers need from DeviceManager. */
export interface MeshEventContext {
  db: PGlite;
  emit(event: ServerEvent): void;
  botEnabled: boolean;
  /** Correlates packetId → replyId for in-flight text packets between onMeshPacket and onMessagePacket */
  pendingReplyIds: Map<number, number>;
  getDevice(deviceId: string): ConnectedDevice | undefined;
  getMyNodeId(deviceId: string): number | undefined;
  setMyNodeId(deviceId: string, nodeNum: number): void;
  setLastPacketMs(deviceId: string, ms: number): void;
  getBatteryLevel(deviceId: string): number | undefined;
  setBatteryLevel(deviceId: string, level: number): void;
  isNotResponding(deviceId: string): boolean;
  isGpsFailed(deviceId: string): boolean;
  gps: GpsTracker;
  responding: RespondingTracker;
  /** Re-sends the device's last status with fresh details. */
  emitCurrentStatus(deviceId: string): void;
  /** Reacts to a status change from core, including a dropped connection. */
  handleDeviceStatus(device: ConnectedDevice, status: Types.DeviceStatusEnum): Promise<void>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handleMetadata(deviceId: string, metadata: any): Promise<void>;
  configurationDeps(): ConfigurationHandlerDeps;
}

/** Attaches every handler for `device`'s connection; `stats` is that connection's counters. */
export function attachMeshEvents(
  ctx: MeshEventContext,
  device: ConnectedDevice,
  stats: ConnectionStats,
): void {
  const { id, name, meshDevice } = device;
  const emit = (event: ServerEvent) => ctx.emit(event);

  meshDevice.events.onMessagePacket.subscribe((pkt: Types.PacketMetadata<string>) => {
    handleMessage(
      {
        db: ctx.db,
        emit,
        botEnabled: ctx.botEnabled,
        pendingReplyIds: ctx.pendingReplyIds,
        getMeshDevice: (deviceId) => ctx.getDevice(deviceId)?.meshDevice,
        getMyNodeId: (deviceId) => ctx.getMyNodeId(deviceId),
      },
      id,
      pkt,
    ).catch((err) =>
      log.error(
        { deviceId: id, packetId: pkt.id, operation: "handle-message", err },
        "message handling failed",
      ),
    );
  });

  // Protobuf types come from @meshtastic/protobufs which is bundled into core;
  // using `any` here since the package isn't separately resolvable by TypeScript.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onMeshPacket.subscribe((pkt: any) => {
    handleRawPacket(
      {
        db: ctx.db,
        emit,
        pendingReplyIds: ctx.pendingReplyIds,
        getMyNodeId: (deviceId) => ctx.getMyNodeId(deviceId),
        setLastPacketMs: (deviceId, value) => ctx.setLastPacketMs(deviceId, value),
      },
      id,
      pkt,
    ).catch((err) =>
      log.error(
        { deviceId: id, packetId: pkt.id, operation: "handle-raw-packet", err },
        "raw packet handling failed",
      ),
    );
  });

  meshDevice.events.onNodeInfoPacket.subscribe((rawNodeInfo: unknown) => {
    const nodeInfo = adaptNodeInfo(rawNodeInfo);
    if (nodeInfo === null) {
      log.warn(
        { deviceId: id, operation: "validate-node-info" },
        "rejected malformed nodeInfo packet",
      );
      return;
    }
    handleNodeInfo({ db: ctx.db, emit }, id, nodeInfo).catch((err) =>
      log.error({ deviceId: id, operation: "handle-node-info", err }, "node info handling failed"),
    );
  });

  meshDevice.events.onPositionPacket.subscribe((rawPacket: unknown) => {
    const raw = rawPacket as { from?: number; data?: Record<string, number> };
    if (ctx.getDevice(id) !== device) return;
    if (raw.from === ctx.getMyNodeId(id) && raw.data) {
      const pos = raw.data;
      if (pos.latitudeI && pos.longitudeI && [2, 3].includes(pos.locationSource)) {
        const wasFailed = ctx.gps.recordFix(id, {
          latitude: pos.latitudeI / 1e7,
          longitude: pos.longitudeI / 1e7,
          altitude: pos.altitude ?? null,
          satsInView: pos.satsInView || null,
          fixType: pos.fixType || null,
          fixQuality: pos.fixQuality || null,
          pdop: pos.PDOP || null,
          hdop: pos.HDOP || null,
          locationSource: pos.locationSource,
          gpsTimestamp: new Date().toISOString(),
        });
        // A recovery already re-sent the status; otherwise send the new fix.
        if (!wasFailed) ctx.emitCurrentStatus(id);
      }
      if (pos.latitudeI == null && pos.longitudeI == null) return;
    }
    const pkt = adaptPosition(rawPacket);
    if (pkt === null) {
      log.warn(
        { deviceId: id, operation: "validate-position" },
        "rejected malformed position packet",
      );
      return;
    }
    handlePosition({ db: ctx.db, emit }, id, pkt).catch((err) =>
      log.error({ deviceId: id, operation: "handle-position", err }, "position handling failed"),
    );
  });

  meshDevice.events.onDeviceStatus.subscribe((status: Types.DeviceStatusEnum) => {
    log.info(
      {
        deviceId: id,
        operation: "device-status",
        status: Types.DeviceStatusEnum[status] ?? status,
      },
      "device status changed",
    );
    // core also re-requests config by itself when the radio reports a reboot,
    // and this event is the only sign of that request.
    if (status === Types.DeviceStatusEnum.DeviceConfiguring) {
      ctx.responding.markConfigRequested(id, stats);
    }
    if (status === Types.DeviceStatusEnum.DeviceConfigured) stats.configured = true;
    void ctx
      .handleDeviceStatus(device, status)
      .catch((err) =>
        log.warn(
          { deviceId: id, operation: "disconnect-cleanup", err },
          "disconnect cleanup failed",
        ),
      );
  });

  // Diagnostic: log every FromRadio frame so we know if the stream is alive
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onFromRadio.subscribe((msg: any) => {
    ctx.responding.recordFrame(id, stats);
    const variant = msg?.payloadVariant?.case ?? "unknown";
    if (variant === "packet") return; // already handled by onMeshPacket
    if (variant === "fileInfo") {
      // Device is advertising a file on its local filesystem (map tiles,
      // ringtones, UI assets, etc.).  Informational only — log and move on.
      const f = msg.payloadVariant.value;
      log.info(
        { deviceId: id, operation: "file-info", fileName: f?.fileName, sizeBytes: f?.sizeBytes },
        "device file advertised",
      );
      return;
    }
    log.info({ deviceId: id, operation: "from-radio", variant }, "radio frame received");
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onQueueStatus.subscribe((status: any) => {
    log.info(
      {
        deviceId: id,
        packetId: status.meshPacketId,
        operation: "queue-status",
        result: status.res,
        free: status.free,
        maxLength: status.maxlen,
      },
      "queue status received",
    );
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onTraceRoutePacket.subscribe((pkt: any) => {
    handleTraceroutePacket(
      { db: ctx.db, emit, getMyNodeId: (deviceId) => ctx.getMyNodeId(deviceId) },
      id,
      pkt,
    ).catch((err) =>
      log.error(
        { deviceId: id, packetId: pkt.id, operation: "save-traceroute", err },
        "traceroute save failed",
      ),
    );
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onDeviceMetadataPacket.subscribe(({ data }: any) => {
    ctx
      .handleMetadata(id, data)
      .catch((err) =>
        log.error({ deviceId: id, operation: "handle-metadata", err }, "metadata handling failed"),
      );
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onConfigPacket.subscribe((pkt: any) => {
    if (pkt?.payloadVariant?.case === "position" && ctx.getDevice(id) === device) {
      ctx.gps.setSettings(id, pkt.payloadVariant.value);
    }
    handleConfigPacket(ctx.configurationDeps(), id, name, pkt).catch((err) =>
      log.error(
        { deviceId: id, operation: "handle-config-packet", err },
        "config packet handling failed",
      ),
    );
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onModuleConfigPacket.subscribe((pkt: any) => {
    handleModuleConfigPacket(ctx.configurationDeps(), id, name, pkt).catch((err) =>
      log.error(
        { deviceId: id, operation: "handle-module-config-packet", err },
        "module config packet handling failed",
      ),
    );
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onChannelPacket.subscribe((pkt: any) => {
    handleChannelPacket(ctx.configurationDeps(), id, name, pkt).catch((err) =>
      log.error(
        { deviceId: id, operation: "handle-channel-packet", err },
        "channel packet handling failed",
      ),
    );
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meshDevice.events.onMyNodeInfo.subscribe((info: any) => {
    const nodeNum: number = info?.myNodeNum ?? 0;
    if (nodeNum !== 0) {
      ctx.setMyNodeId(id, nodeNum);
      log.info(
        { deviceId: id, operation: "own-node-info", nodeId: formatNodeId(nodeNum) },
        "own node info received",
      );
    }
  });

  meshDevice.events.onTelemetryPacket.subscribe((rawPacket: unknown) => {
    const pkt = adaptTelemetry(rawPacket);
    if (pkt === null) {
      log.warn(
        { deviceId: id, operation: "validate-telemetry" },
        "rejected malformed telemetry packet",
      );
      return;
    }
    handleTelemetry(
      {
        db: ctx.db,
        emit,
        getDevice: (deviceId) => ctx.getDevice(deviceId),
        getMyNodeId: (deviceId) => ctx.getMyNodeId(deviceId),
        getBatteryLevel: (deviceId) => ctx.getBatteryLevel(deviceId),
        setBatteryLevel: (deviceId, level) => ctx.setBatteryLevel(deviceId, level),
        hasGpsPosition: (deviceId) => ctx.gps.hasPosition(deviceId),
        getGpsDetail: (deviceId) => ctx.gps.getDetail(deviceId),
        isNotResponding: (deviceId) => ctx.isNotResponding(deviceId),
        isGpsFailed: (deviceId) => ctx.isGpsFailed(deviceId),
      },
      id,
      name,
      pkt,
    ).catch((err) =>
      log.error({ deviceId: id, operation: "handle-telemetry", err }, "telemetry handling failed"),
    );
  });
}
