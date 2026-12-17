# Architecture

## How it fits together

```
Serial device (e.g. COM7)
      │
      ▼
┌──────────────────────┐
│  daemon              │  Node.js + Fastify
│  - DeviceManager     │  Owns serial connections, auto-reconnect
│  - MqttGateway       │  Forwards mesh traffic to MQTT broker
│  - PGlite (DB)       │  Persists devices, nodes, messages, packets
│  - REST API          │  /api/devices, /api/nodes, /api/messages, …
│  - Health/readiness  │  /api/health, /api/ready
│  - Retention sweep   │  Prunes stored data
│  - WebSocket         │  /ws  (live event stream)
│  - Static file host  │  Serves the built frontend
└──────────────────────┘
         │                        │
         ▼                        ▼
  web frontend              mqtt.meshtastic.org
  (packages/web)            msh/US/CA/Humboldt/Eureka/2/e/...
```

## Packages

| Package | Description |
|---------|-------------|
| `packages/daemon` | Node.js backend — serial, MQTT, REST API, WebSocket, DB |
| `packages/web` | React frontend — Nodes, Map, Messages, Analytics, Config |
| `packages/shared` | Shared TypeScript types used by both |

## Daemon modules

Under `packages/daemon/src/`:

- `index.ts` coordinates startup and shutdown; `config.ts` loads configuration.
- `device/device-manager.ts` coordinates connections, with configuration,
  message, node-update, raw-packet, telemetry, and traceroute handlers in
  `device/`. `meshtastic-adapter.ts` normalizes protocol events;
  `radio-state.ts` classifies radio responsiveness and `raw-probe.ts` probes
  the serial protocol directly.
- `mqtt/gateway.ts` coordinates `transport.ts`, `codec.ts`, `topic-parsing.ts`,
  `inbound-handling.ts`, `publishing.ts`, and `node-persistence.ts`.
- `db/` contains the database client, worker connection, and migrations.
  `db/repositories/` contains devices, messages, nodes, MQTT nodes, packets,
  and retention modules; `db/repositories/retention.ts` runs the data-pruning sweep.
- `routes/` contains REST handlers, the `analytics/` modules, and
  `websocket.ts`. `health.ts` exposes `/api/health` and `/api/ready`.
  `devices.ts` handles device operations; `coverage.ts` handles elevation and
  viewsheds, `terrain-cache.ts` handles cache import/export, and `proposals.ts`
  manages coverage proposals. `schemas.ts` provides shared request validation.
- `debug/checks.ts` collects diagnostics behind the Debug page (CONTRACT-013);
  `routes/debug.ts` exposes checks and diagnostic tools.
- `hw-models.ts` syncs hardware model names from upstream protobufs;
  `decode-payload.ts` decodes known packet payloads into plain objects.
  `scripts/` contains terrain cache import/export utilities.
- `activity/` and `logger.ts` provide activity recording and logging.

## Data flow

1. The daemon opens a serial connection to the Meshtastic device and keeps it alive with auto-reconnect.
2. All incoming packets are decoded, stored in PGlite, and broadcast to connected WebSocket clients in real time.
3. The REST API exposes the stored data for analytics and configuration.
4. If `MQTT_BROKER` is set, the daemon also acts as a WiFi gateway — re-encrypting and publishing packets to the broker.

## MQTT gateway

The daemon acts as a WiFi gateway for nRF52-based Meshtastic devices that have no WiFi. When `MQTT_BROKER` is set in `.env` it:

- Subscribes to all mesh events via serial
- Re-encrypts decoded packets with the channel PSK (AES-128-CTR)
- Publishes `ServiceEnvelope` protobufs to `{root}/2/e/{channel}/{!gatewayId}`
- Publishes `MAP_REPORT_APP` to `{root}/2/map/`
- Re-announces the node (NODEINFO + POSITION + MAP_REPORT) every 15 minutes

## API

The daemon exposes a REST + WebSocket API on `API_PORT`. See [API_PROMISES.md](../API_PROMISES.md) for the full contract.
