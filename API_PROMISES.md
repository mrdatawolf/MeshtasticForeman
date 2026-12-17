# MeshtasticForeman API Promises

> **What is this document?**
> An API promise is a contract: given valid input, the server commits to a specific output.
> This document covers every REST endpoint and WebSocket command in the daemon.
> It is the authoritative reference for frontend developers and contributors.
> _Note_ - This is still alpha... these are not so much promises as intents at this point.

**Base URL (REST):** `http://localhost:<PORT>/api`  
**WebSocket:** `ws://localhost:<PORT>/ws`  
**Default Port:** `3750` (configurable via `.env`)  
**Auth:** None — all endpoints are currently public.

---

## Table of Contents

### REST — Device Management

- [GET /api/devices](#get-apidevices)
- [POST /api/devices/connect](#post-apidevicesconnect)
- [GET /api/devices/:id](#get-apidevicesid)
- [GET /api/devices/:id/nodes](#get-apidevicesidnodes)
- [GET /api/devices/:id/config](#get-apidevicesidconfig)
- [DELETE /api/devices/:id](#delete-apidevicesid)

### REST — Debug

- [GET /api/debug/checks](#get-apidebugchecks)
- [POST /api/debug/tools/:toolId](#post-apidebugtoolstoolid)

### REST — Node Overrides

- [GET /api/node-overrides](#get-apinode-overrides)
- [PUT /api/node-overrides/:nodeId](#put-apinode-overridesnodeid)
- [DELETE /api/node-overrides/:nodeId](#delete-apinode-overridesnodeid)

### REST — MQTT Nodes

- [GET /api/mqtt-nodes](#get-apimqtt-nodes)

### REST — Hardware Models

- [GET /api/hw-models](#get-apihw-models)

### REST — Traceroutes

- [GET /api/traceroutes](#get-apitraceroutes)

### REST — Analytics

- [GET /api/analytics/snr-history](#get-apianalyticssnr-history)
- [GET /api/analytics/message-volume](#get-apianalyticsmessage-volume)
- [GET /api/analytics/message-delivery](#get-apianalyticsmessage-delivery)
- [GET /api/analytics/busiest-nodes](#get-apianalyticsbusiest-nodes)
- [GET /api/analytics/portnum-breakdown](#get-apianalyticsportnum-breakdown)
- [GET /api/analytics/packet-timeline](#get-apianalyticspacket-timeline)
- [GET /api/analytics/hop-distribution](#get-apianalyticshop-distribution)
- [GET /api/analytics/hardware-breakdown](#get-apianalyticshardware-breakdown)
- [GET /api/analytics/channel-utilization](#get-apianalyticschannel-utilization)
- [GET /api/analytics/message-latency](#get-apianalyticsmessage-latency)
- [GET /api/analytics/telemetry-history](#get-apianalyticstelemetry-history)
- [GET /api/analytics/link-quality](#get-apianalyticslink-quality)
- [GET /api/analytics/node-activity](#get-apianalyticsnode-activity)
- [GET /api/analytics/neighbor-graph](#get-apianalyticsneighbor-graph)
- [GET /api/analytics/position-history](#get-apianalyticsposition-history)

### REST — Health

### GET /api/health

HTTP liveness probe; does not check dependencies.

**Parameters:** None

**Returns:** `200 OK` — `{ status: "ok" }`.

---

### GET /api/ready

Checks PGlite with a `SELECT 1` and a 2000 ms timeout, plus the current MQTT connection state.

**Parameters:** None

**Returns:** `200 OK` when healthy or degraded; `503` when PGlite fails or times out.

```ts
{
  status: "healthy" | "degraded" | "failed";
  checks: { pglite: "ok" | "failed"; mqtt?: "ok" | "disconnected" };
}
```

MQTT is omitted when absent or not running. Disconnected MQTT alone means degraded;
PGlite failure takes precedence and means failed.

---

## REST — Additional Device Operations

### DELETE /api/devices/:id/messages/:nodeId

Deletes stored messages for the device where either sender or recipient matches the node.

**Path Parameters:** `id`: UUID; `nodeId`: nonnegative integer.

**Returns:** `204 No Content`, including when no messages match. Invalid params return `400` validation errors.

---

### GET /api/region-presets

**Parameters:** None

**Returns:** `200 OK`, `application/json`: the region-presets file verbatim, without schema validation.
The current file has this shape:

```ts
interface RegionPreset {
  id: string;
  label: string;
  description?: string;
  settings: Record<string, Record<string, Record<string, unknown>>>;
  mqttDefaults?: { address: string; username: string; password: string };
  children?: RegionPreset[];
}
// Response
{ version: number; comment: string; regions: RegionPreset[] }
```

File read failures return `404` with `{ error: "region-presets.json not found at project root" }`.

---

## REST — Coverage Proposals

These endpoints persist proposed coverage locations. The response object used below is:

```ts
interface CoverageProposal {
  id: string; // UUID
  name: string;
  lat: number;
  lon: number;
  altitudeM: number;
  modemPreset: number;
  notes: string | null;
  visible: boolean;
  createdAt: string;
}
```

### GET /api/proposals

**Parameters:** None

**Returns:** `200 OK` — `CoverageProposal[]`, ordered by creation time ascending.

---

### POST /api/proposals

**Body:** JSON object:

```ts
{
  name: string; // Trimmed, nonempty
  lat: number; // -90..90
  lon: number; // -180..180
  altitudeM?: number; // Finite, default 2
  modemPreset?: number; // 0..8, default 0; not restricted to integers
  notes?: string | null; // Trimmed; empty becomes null; omitted defaults to null
  visible?: boolean; // Accepted but ignored on creation; database default is used
}
```

Numeric fields are coerced by Zod and must be finite.

**Returns:** `200 OK` — created `CoverageProposal`. Invalid bodies return `400` validation errors.

---

### PATCH /api/proposals/:id

**Path Parameters:** `id`: UUID.

**Body:** JSON object with any subset of the POST fields, using the same validation.
Omitted fields retain their current values; `visible` is applied here, and `notes: null` clears notes.

**Returns:** `200 OK` — updated `CoverageProposal`; `404` with `{ error: "proposal not found" }`
when absent; `400` validation errors for invalid params/body.

---

### DELETE /api/proposals/:id

**Path Parameters:** `id`: UUID.

**Returns:** `204 No Content`; `404` with `{ error: "proposal not found" }` when absent;
`400` validation errors for an invalid UUID.

---

## REST — Terrain and Coverage

### GET /api/elevation

**Query Parameters:** Required finite numeric `lat` (-90..90) and `lon` (-180..180).

**Returns:** `200 OK` — `{ elevationM: number }` (terrain elevation in metres).
Uses memory, database, then the configured elevation service. Invalid coordinates return `400`
validation errors; lookup failures propagate as server errors.

---

### GET /api/coverage/viewshed

**Query Parameters:**

| Param       | Type    | Required | Description                                  |
| ----------- | ------- | -------- | -------------------------------------------- |
| `lat`       | number  | Yes      | Latitude, -90..90                            |
| `lon`       | number  | Yes      | Longitude, -180..180                         |
| `altitudeM` | number  | No       | Antenna height above ground, >= 0; default 2 |
| `radiusKm`  | number  | No       | 0.5..50; default 10                          |
| `radials`   | integer | No       | 8..72; default 36                            |

All numeric inputs must be finite.

**Returns:** `200 OK` — GeoJSON feature:

```ts
{
  type: "Feature";
  properties: { lat: number; lon: number; radiusKm: number; antennaHeightM: number };
  geometry: { type: "Polygon"; coordinates: [number, number][][] }; // longitude, latitude
}
```

The closed polygon estimates radio line of sight using terrain and Earth curvature.
Cached polygons are keyed by coordinates rounded to two decimal places and radius, for 180 days;
antenna height and radial count are not part of the cache key, so cached properties can differ
from the request. Invalid queries return `400` validation errors. Elevation-fetch failures return
`502` with `{ error: "Elevation service unavailable — check ELEVATION_API_URL", detail: string }`.

---

### DELETE /api/coverage/viewshed

**Query Parameters:** Required finite `lat` (-90..90), `lon` (-180..180);
optional finite `radiusKm` (0.5..50, default **20**, unlike GET).

**Returns:** `204 No Content`, even if absent. Removes the polygon cache entry matching
coordinates rounded to two decimal places and radius; does not clear elevation caches.
Invalid queries return `400` validation errors.

---

### GET /api/elevation-cache/export

**Parameters:** None

**Returns:** `200 OK`, `text/plain; charset=utf-8`: SQL dump of all elevation-cache rows,
ordered by latitude/longitude keys, with upserts in batches of 500. Attachment filename:
`elevation_cache_<timestamp>.sql`. Includes `lat_key`, `lon_key`, `elevation`, `cached_at`.

---

### POST /api/elevation-cache/import

**Body:** Nonempty SQL string, `Content-Type: text/plain` (route body limit: 100 MiB).
Only the export format is accepted: leading comment lines followed by elevation-cache
INSERT batches with the exported conflict clause. The complete body is parsed before
writing; SQL from the body is never executed. Keys require four decimal places,
elevation must be finite, and cached_at must be parseable. No separate row-count limit applies.
Validated rows are merged with parameterized queries in one transaction.

**Returns:** `200 OK`:

```ts
{
  rowsBefore: number;
  rowsAfter: number;
  added: number;
}
```

Counts refer to elevation-cache rows; `added` is the difference, not the number updated.
Invalid/empty bodies and unsupported statements return `400` with `{ error: string }`
and nothing written. Bodies over 100 MiB return `413`. Database errors roll back the import. Import does not invalidate in-memory elevation values.

---

## REST — Packet Log

### GET /api/analytics/packet-log

**Query Parameters:**

| Param      | Type    | Required | Description                                                    |
| ---------- | ------- | -------- | -------------------------------------------------------------- |
| `since`    | string  | No       | Time window, default `24h`; invalid values mean no time filter |
| `deviceId` | UUID    | No       | Filter to one device                                           |
| `portnum`  | string  | No       | Exact PortNum name; empty means no filter                      |
| `limit`    | integer | No       | 1..5000, default 500                                           |
| `offset`   | integer | No       | 0..5000, default 0                                             |

**Returns:** `200 OK`, newest reception first:

```ts
{
  id: string;
  packetId: number;
  deviceId: string;
  fromNodeId: number;
  toNodeId: number;
  portnumName: string;
  rxTime: string; // ISO 8601
  rxSnr: number | null;
  rxRssi: number | null;
  hopLimit: number | null;
  hopStart: number | null;
  viaMqtt: boolean;
}
[];
```

Invalid query fields return `400` validation errors.

---

### GET /api/analytics/packet-log.csv

**Query Parameters:** `since`, `deviceId`, `portnum` as above. No pagination;
returns at most 50,000 matching packets, newest first.

**Returns:** `200 OK`, `text/csv`, attachment `packet-log-<since>.csv`.
Columns in order: `id,packetId,deviceId,fromNodeId,toNodeId,portnumName,rxTime,rxSnr,rxRssi,hopLimit,hopStart,viaMqtt`.
Timestamps are ISO 8601; nullable radio fields are empty cells; `viaMqtt` is `true` or `false`.
Invalid query fields return `400` validation errors.

---

## WebSocket

- [Connection & Lifecycle](#websocket-connection--lifecycle)
- [Client → Server Commands](#client--server-commands)
  - [message:send](#messagesend)
  - [messages:request-history](#messagesrequest-history)
  - [packets:subscribe](#packetssubscribe)
  - [nodes:request-list](#nodesrequest-list)
  - [mqtt_nodes:request-list](#mqtt_nodesrequest-list)
  - [node:request-position](#noderequest-position)
  - [node:traceroute](#nodetraceroute)
  - [node:remove](#noderemove)
  - [mqtt:toggle](#mqtttoggle)
  - [device:config-request](#deviceconfig-request)
  - [device:set-config](#deviceset-config)
- [Server → Client Events](#server--client-events)

### Reference

- [Shared Types](#shared-types)
- [The `since` Query Parameter](#the-since-query-parameter)
- [Error Responses](#error-responses)
- [HTTP Status Codes](#http-status-codes)

---

## REST — Device Management

### GET /api/devices

Returns all currently connected devices.

**Parameters:** None

**Returns:** `200 OK`

```ts
DeviceInfo[]
```

```json
[
  {
    "id": "uuid",
    "name": "My Node",
    "port": "/dev/ttyUSB0",
    "status": "connected"
  }
]
```

**Errors:** None expected.

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

### POST /api/devices/connect

Connect to a Meshtastic device on a serial port.

**Request Body:** `application/json` — Zod validated

```ts
{
  port: string; // Serial port path, e.g. "/dev/ttyUSB0" or "COM3"
  name: string; // Human-readable label for this device
}
```

**Returns:** `200 OK`

```ts
DeviceInfo;
```

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "Base Station",
  "port": "/dev/ttyUSB0",
  "status": "connected"
}
```

**Errors:**

| Status | Condition                                 |
| ------ | ----------------------------------------- |
| `400`  | Missing or invalid `port` / `name`        |
| `500`  | Port already in use or device unreachable |

Ordinary connection failures propagate to Fastify's default error handler, for example:

```json
{
  "statusCode": 500,
  "error": "Internal Server Error",
  "message": "Error: No such file or directory, cannot open /dev/ttyNOPE9"
}
```

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

### GET /api/devices/:id

Returns a single connected device by its UUID.

**Path Parameters:**

| Param | Type | Description                             |
| ----- | ---- | --------------------------------------- |
| `id`  | UUID | Device identifier returned from connect |

**Returns:** `200 OK`

```ts
DeviceInfo;
```

**Errors:**

| Status | Condition              |
| ------ | ---------------------- |
| `404`  | No device with that ID |

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

### GET /api/devices/:id/nodes

Returns all nodes seen by a specific device.

**Path Parameters:**

| Param | Type | Description       |
| ----- | ---- | ----------------- |
| `id`  | UUID | Device identifier |

**Returns:** `200 OK`

```ts
NodeInfo[]
```

```json
[
  {
    "nodeId": 123456789,
    "longName": "Alice",
    "shortName": "ALCE",
    "hwModel": 43,
    "snr": 8.25,
    "rssi": -82,
    "hopsAway": 1,
    "lastHeard": "2025-04-13T10:00:00Z",
    "latitude": 47.6062,
    "longitude": -122.3321,
    "altitude": 52
  }
]
```

**Errors:**

| Status | Condition              |
| ------ | ---------------------- |
| `404`  | No device with that ID |

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

### GET /api/devices/:id/config

Returns the full configuration snapshot for a device.

**Path Parameters:**

| Param | Type | Description       |
| ----- | ---- | ----------------- |
| `id`  | UUID | Device identifier |

**Returns:** `200 OK`

```ts
DeviceConfig;
```

```json
{
  "radio": { ... },
  "module": { ... }
}
```

**Errors:**

| Status | Condition              |
| ------ | ---------------------- |
| `404`  | No device with that ID |

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

### DELETE /api/devices/:id

Disconnect a device. The saved row stays.

When this returns, whatever state the device was in, the port is released, the reconnect timer and
packet watchdog are stopped, and any `connect()` in flight or raw probe in progress has been
stopped. The daemon does not reconnect by itself until it restarts.

**Path Parameters:**

| Param | Type | Description       |
| ----- | ---- | ----------------- |
| `id`  | UUID | Device identifier |

**Returns:** `204 No Content`

**Errors:**

| Status | Condition              |
| ------ | ---------------------- |
| `404`  | No device with that ID |

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

## REST — Debug

Defined by `docs/contracts/CONTRACT-013-debug-diagnostics-and-tools.md`. There is no
authentication, so anyone on the LAN can use these endpoints. Tools only run from the allowlist,
only use the saved port, and never change radio configuration.

### GET /api/debug/checks

Runs the read-only checks. This never opens a serial port, sends anything to a radio, or changes
state, and results never contain keys, PSKs, or MQTT credentials.

**Query Parameters:**

| Param      | Type | Required | Description                                                   |
| ---------- | ---- | -------- | ------------------------------------------------------------- |
| `deviceId` | UUID | No       | One saved device. Without it, the response covers all of them |

**Returns:** `200 OK`

```ts
type CheckStatus = "pass" | "warn" | "fail" | "skipped";

interface DebugChecksResponse {
  generatedAt: string;
  devices: {
    deviceId: string;
    port: string;
    portHeld: boolean;
    lastFrameAt: string | null;
    framesThisConnection: number;
    lastConfigRequestAt: string | null;
    configured: boolean; // DeviceConfigured reached for the latest request
    checks: DebugCheck[];
  }[];
  system: DebugCheck[]; // Checks not about one device, such as MQTT broker
}

interface DebugCheck {
  id: string;
  title: string;
  status: CheckStatus;
  summary: string;
  cause: string | null;
  fix: string | null;
  toolIds: string[];
}
```

Device check IDs: `serial-port-present`, `serial-port-permission`, `connection-held`,
`radio-responding`, `configuration-finished`, `node-id-known`, `config-freshness`, `gps`, and
`versions`. System check IDs: `mqtt-broker` and `saved-devices`.

`radio-responding` follows one rule, with a 25 second response window. A radio that is silent with
no unanswered request is never a failure.

| State                                              | Status    |
| -------------------------------------------------- | --------- |
| The daemon does not hold the port                  | `skipped` |
| A frame arrived after `lastConfigRequestAt`        | `pass`    |
| No frame since the request, under 25 seconds ago   | `warn`    |
| No frame since the request, 25 seconds or more ago | `fail`    |

Before the first request of a new connection, this check is `warn`.

**Errors:**

| Status | Condition                    |
| ------ | ---------------------------- |
| `400`  | `deviceId` is not a UUID     |
| `404`  | No saved device with that ID |

**Source:** [routes/debug.ts](packages/daemon/src/routes/debug.ts)

### POST /api/debug/tools/:toolId

Runs one allowlisted tool on one saved device. Only one tool runs per device at a time.

**Path Parameters:**

| Param    | Type   | Description                                              |
| -------- | ------ | -------------------------------------------------------- |
| `toolId` | string | `reconfigure`, `disconnect`, `reconnect`, or `raw-probe` |

**Body:**

```ts
{
  deviceId: string; // UUID. Any other key is rejected, including a port.
}
```

| Tool          | Requires      | Effect                            | Returns                         |
| ------------- | ------------- | --------------------------------- | ------------------------------- |
| `reconfigure` | Port held     | Sends a config request            | `202` at once                   |
| `disconnect`  | None          | Same as `DELETE /api/devices/:id` | `200` once the port is released |
| `reconnect`   | Port not held | Starts the connect path           | `202` at once                   |
| `raw-probe`   | None          | Runs the probe below              | `200` with `RawProbeResult`     |

`reconfigure`, `disconnect`, and `reconnect` return `{ toolId, status }`, where `status` is
`"accepted"` or `"released"`. Progress after a `202` shows in `device:status` events and in checks.
A `reconnect` that cannot open the port falls back to normal reconnect backoff.

`raw-probe` releases the port, then opens the saved port at 115200 baud without `@meshtastic/core`.
It sends the wake bytes and a `wantConfigId` with a fresh nonce straight away, and reads until
config completes or 25 seconds pass. It closes the port, then starts a reconnect if the device was
held or reconnecting beforehand, without waiting for it. It sends nothing else.

```ts
interface RawProbeResult {
  outcome: "healthy" | "partial" | "no-response" | "open-failed";
  bytesReceived: number;
  framesReceived: number;
  ownNodeId: number | null;
  durationMs: number;
  reconnecting: boolean;
}
```

| Outcome       | Meaning                                                          |
| ------------- | ---------------------------------------------------------------- |
| `healthy`     | Config completed and the nonce matched                           |
| `partial`     | Bytes arrived, but config did not complete with a matching nonce |
| `no-response` | 0 bytes after the request                                        |
| `open-failed` | The port could not be opened                                     |

**Errors:**

| Status | Condition                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------- |
| `400`  | Tool ID outside the allowlist, or an invalid body                                                             |
| `404`  | No saved device with that ID                                                                                  |
| `409`  | A tool is running on this device, a requirement is not met, or a disconnect or shutdown interrupted the probe |

**Source:** [routes/debug.ts](packages/daemon/src/routes/debug.ts)

---

## REST — Node Overrides

Node overrides are user-assigned metadata that supplement or override what a node broadcasts.

### GET /api/node-overrides

Returns all stored node overrides across all devices.

**Parameters:** None

**Returns:** `200 OK`

```ts
NodeOverride[]
```

```json
[
  {
    "nodeId": 123456789,
    "aliasName": "Hilltop Relay",
    "latitude": 47.6062,
    "longitude": -122.3321,
    "altitude": 120,
    "notes": "Installed 2025-03-10"
  }
]
```

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

### PUT /api/node-overrides/:nodeId

Create or update the override for a specific node. All body fields are optional — only supplied fields are updated (patch semantics).

**Path Parameters:**

| Param    | Type   | Description            |
| -------- | ------ | ---------------------- |
| `nodeId` | number | Meshtastic node number |

**Request Body:** `application/json` — all fields optional, Zod validated

```ts
{
  aliasName?: string   // Display name to show instead of broadcast name
  latitude?:  number   // Override GPS latitude (decimal degrees)
  longitude?: number   // Override GPS longitude (decimal degrees)
  altitude?:  number   // Override altitude (meters)
  notes?:     string   // Free-text notes about this node
}
```

**Returns:** `200 OK`

```ts
NodeOverride; // The full override record after update
```

**Errors:**

| Status | Condition          |
| ------ | ------------------ |
| `400`  | Invalid body shape |

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

### DELETE /api/node-overrides/:nodeId

Remove an override, reverting to broadcast values.

**Path Parameters:**

| Param    | Type   | Description            |
| -------- | ------ | ---------------------- |
| `nodeId` | number | Meshtastic node number |

**Returns:** `204 No Content`

**Errors:**

| Status | Condition                        |
| ------ | -------------------------------- |
| `404`  | No override exists for that node |

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

## REST — MQTT Nodes

### GET /api/mqtt-nodes

Returns nodes received via the MQTT gateway (rather than direct serial connection).

**Parameters:** None

**Returns:** `200 OK`

```ts
MqttNode[]
```

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

## REST — Hardware Models

### GET /api/hw-models

Returns the list of known Meshtastic hardware model numbers and their human-readable names.

**Parameters:** None

**Returns:** `200 OK`

```ts
{
  model_num: number;
  name: string;
}
[];
```

```json
[
  { "model_num": 43, "name": "TLORA_V2_1_1P6" },
  { "model_num": 6, "name": "TBEAM" }
]
```

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

## REST — Traceroutes

### GET /api/traceroutes

Returns recorded traceroute results, optionally filtered.

**Query Parameters:**

| Param      | Type   | Required | Description                                                           |
| ---------- | ------ | -------- | --------------------------------------------------------------------- |
| `since`    | string | No       | Time filter — see [The `since` parameter](#the-since-query-parameter) |
| `deviceId` | UUID   | No       | Filter to a single device                                             |

**Returns:** `200 OK`

```ts
{
  id:          string
  deviceId:    string
  fromNodeId:  number
  toNodeId:    number
  route:       number[]   // Node IDs in forward path
  routeBack:   number[]   // Node IDs in return path
  recordedAt:  string     // ISO 8601
}[]
```

**Source:** [routes/devices.ts](packages/daemon/src/routes/devices.ts)

---

## REST — Analytics

All analytics endpoints share these conventions:

- **Method:** `GET`
- **Auth:** None
- **`since` param:** Accepts shorthand (`1h`, `6h`, `24h`, `7d`, `30d`, `all`) or ISO 8601 — see [The `since` parameter](#the-since-query-parameter)
- **`deviceId` param:** UUID — filter to a single device; omit for all devices

**Source file:** [routes/analytics.ts](packages/daemon/src/routes/analytics.ts)

---

### GET /api/analytics/snr-history

Signal quality over time, bucketed into 5-minute averages per node.

**Query Parameters:**

| Param      | Type   | Required | Description          |
| ---------- | ------ | -------- | -------------------- |
| `since`    | string | No       | Time window          |
| `nodeId`   | number | No       | Filter to one node   |
| `deviceId` | UUID   | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  ts: string; // Bucket start (ISO 8601)
  nodeId: number;
  snr: number; // Average SNR (dB)
  rssi: number; // Average RSSI (dBm)
  count: number; // Packets in this bucket
}
[];
```

---

### GET /api/analytics/message-volume

Message counts grouped by time bucket and direction (received / sent / relayed).

**Query Parameters:**

| Param      | Type                | Required | Description                                 |
| ---------- | ------------------- | -------- | ------------------------------------------- |
| `since`    | string              | No       | Time window                                 |
| `bucket`   | `"hour"` \| `"day"` | No       | Aggregation granularity (default: `"hour"`) |
| `deviceId` | UUID                | No       | Filter to one device                        |

**Returns:** `200 OK`

```ts
{
  ts: string; // Bucket start (ISO 8601)
  received: number;
  sent: number;
  relayed: number;
  total: number;
}
[];
```

---

### GET /api/analytics/message-delivery

Delivery success breakdown for messages that requested an ACK.

**Query Parameters:**

| Param      | Type   | Required | Description          |
| ---------- | ------ | -------- | -------------------- |
| `since`    | string | No       | Time window          |
| `deviceId` | UUID   | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  acked:      number
  pending:    number
  error:      number
  total:      number
  errorTypes: { [errorCode: string]: number }
}
```

---

### GET /api/analytics/busiest-nodes

Top nodes by total message activity.

**Query Parameters:**

| Param      | Type   | Required | Description                               |
| ---------- | ------ | -------- | ----------------------------------------- |
| `since`    | string | No       | Time window                               |
| `limit`    | number | No       | Max nodes to return (1–100, default `20`) |
| `deviceId` | UUID   | No       | Filter to one device                      |

**Returns:** `200 OK`

```ts
{
  nodeId: number;
  received: number;
  sent: number;
  relayed: number;
  total: number;
}
[];
```

---

### GET /api/analytics/portnum-breakdown

Packet counts by Meshtastic application layer (PortNum).

**Query Parameters:**

| Param      | Type   | Required | Description          |
| ---------- | ------ | -------- | -------------------- |
| `since`    | string | No       | Time window          |
| `deviceId` | UUID   | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  portnumName: string; // e.g. "TEXT_MESSAGE_APP", "TELEMETRY_APP"
  count: number;
}
[];
```

---

### GET /api/analytics/packet-timeline

Stacked packet counts over time, broken down by PortNum.

**Query Parameters:**

| Param      | Type                   | Required | Description                       |
| ---------- | ---------------------- | -------- | --------------------------------- |
| `since`    | string                 | No       | Time window                       |
| `bucket`   | `"minute"` \| `"hour"` | No       | Granularity (default: `"minute"`) |
| `deviceId` | UUID                   | No       | Filter to one device              |

**Returns:** `200 OK`

```ts
{
  ts:     string                    // Bucket start (ISO 8601)
  counts: { [portnumName: string]: number }
  total:  number
}[]
```

---

### GET /api/analytics/hop-distribution

How many nodes are at each hop distance from the device.

**Query Parameters:**

| Param      | Type | Required | Description          |
| ---------- | ---- | -------- | -------------------- |
| `deviceId` | UUID | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  hopsAway: number;
  count: number;
}
[];
```

---

### GET /api/analytics/hardware-breakdown

Nodes grouped by hardware model.

**Query Parameters:**

| Param      | Type | Required | Description          |
| ---------- | ---- | -------- | -------------------- |
| `deviceId` | UUID | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  hwModel: number;
  hwModelName: string;
  count: number;
}
[];
```

---

### GET /api/analytics/channel-utilization

Message counts broken down by channel.

**Query Parameters:**

| Param      | Type   | Required | Description          |
| ---------- | ------ | -------- | -------------------- |
| `since`    | string | No       | Time window          |
| `deviceId` | UUID   | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  channelIndex: number; // 0–7
  channelName: string;
  received: number;
  sent: number;
  relayed: number;
  total: number;
}
[];
```

---

### GET /api/analytics/message-latency

ACK round-trip latency distribution for messages that requested acknowledgement.

**Query Parameters:**

| Param      | Type   | Required | Description          |
| ---------- | ------ | -------- | -------------------- |
| `since`    | string | No       | Time window          |
| `deviceId` | UUID   | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  buckets: {
    label: string; // e.g. "< 1s", "1–5s", "> 30s"
    maxMs: number;
    count: number;
  }
  [];
  medianMs: number;
  p95Ms: number;
  totalSamples: number;
}
```

---

### GET /api/analytics/telemetry-history

Device and environment telemetry, bucketed into 5-minute averages per node.

**Query Parameters:**

| Param      | Type   | Required | Description          |
| ---------- | ------ | -------- | -------------------- |
| `since`    | string | No       | Time window          |
| `nodeId`   | number | No       | Filter to one node   |
| `deviceId` | UUID   | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  ts: string; // Bucket start (ISO 8601)
  nodeId: number;
  variantCase: string; // "deviceMetrics" | "environmentMetrics"
  batteryLevel: number | null; // 0–100 %
  voltage: number | null; // Volts
  channelUtilization: number | null; // %
  airUtilTx: number | null; // %
  uptimeSeconds: number | null;
  temperature: number | null; // °C
  relativeHumidity: number | null; // %
  barometricPressure: number | null; // hPa
}
[];
```

---

### GET /api/analytics/link-quality

Per-pair SNR matrix — useful for rendering a link quality heatmap.

**Query Parameters:**

| Param      | Type   | Required | Description          |
| ---------- | ------ | -------- | -------------------- |
| `since`    | string | No       | Time window          |
| `deviceId` | UUID   | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  fromNodeId: number;
  toNodeId: number;
  avgSnr: number; // dB
  messageCount: number;
}
[];
```

---

### GET /api/analytics/node-activity

Per-node message counts over time — suitable for a Gantt-style activity chart.

**Query Parameters:**

| Param      | Type                | Required | Description          |
| ---------- | ------------------- | -------- | -------------------- |
| `since`    | string              | No       | Time window          |
| `bucket`   | `"hour"` \| `"day"` | No       | Granularity          |
| `deviceId` | UUID                | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  ts: string; // Bucket start (ISO 8601)
  nodeId: number;
  count: number;
}
[];
```

---

### GET /api/analytics/neighbor-graph

Most recent heard-neighbor relationships between nodes (for graph visualizations).

**Query Parameters:**

| Param      | Type   | Required | Description          |
| ---------- | ------ | -------- | -------------------- |
| `since`    | string | No       | Time window          |
| `deviceId` | UUID   | No       | Filter to one device |

**Returns:** `200 OK`

```ts
{
  fromNodeId: number;
  toNodeId: number;
  snr: number; // Most recent SNR (dB)
  lastSeen: string; // ISO 8601
}
[];
```

---

### GET /api/analytics/position-history

GPS position fixes, newest first.

**Query Parameters:**

| Param      | Type   | Required | Description                        |
| ---------- | ------ | -------- | ---------------------------------- |
| `since`    | string | No       | Time window                        |
| `nodeId`   | number | No       | Filter to one node                 |
| `deviceId` | UUID   | No       | Filter to one device               |
| `limit`    | number | No       | Max rows (1–10000, default `2000`) |

**Returns:** `200 OK`

```ts
{
  id: string;
  nodeId: number;
  latitude: number; // Decimal degrees
  longitude: number; // Decimal degrees
  altitude: number; // Meters
  speed: number | null; // km/h
  groundTrack: number | null; // Degrees
  satsInView: number | null;
  recordedAt: string; // ISO 8601
}
[];
```

---

## WebSocket

### WebSocket Connection & Lifecycle

**Endpoint:** `ws://localhost:<PORT>/ws`

**On connection, the server immediately pushes:**

1. `device:list` — all connected devices
2. `node:list` — nodes for each device
3. `device:config` — config snapshot for each device
4. `mqtt_node:list` — all MQTT-sourced nodes
5. `mqtt:status` — MQTT gateway enabled/disabled
6. `activity:snapshot` — recent activity log
7. `log:snapshot` — recent console log

**All messages use this envelope:**

```ts
// Outbound (server → client)
{
  type: string;
  payload: unknown;
}

// Inbound (client → server)
{
  type: string;
  payload: unknown;
}
```

Messages are JSON strings. Validation failures return an `error` event.

---

## Client → Server Commands

All commands are Zod-validated on the server. Invalid payloads return:

```json
{ "type": "error", "payload": { "code": "VALIDATION_ERROR", "message": "..." } }
```

**Source:** [shared/src/ws-protocol.ts](packages/shared/src/ws-protocol.ts)

---

### message:send

Send a text message from the device to the mesh.

**Payload:**

```ts
{
  deviceId:     string   // UUID of the connected device
  text:         string   // 1–228 characters (Meshtastic packet limit)
  toNodeId:     number   // Destination node ID (0xFFFFFFFF = broadcast)
  channelIndex: number   // 0–7
  wantAck?:     boolean  // Default: true
}
```

**Server responds with:**

- `message:sent` event when the packet is queued
- `message:ack` event when acknowledgement is received (if `wantAck: true`)

---

### messages:request-history

Fetch paginated message history for a channel or DM thread.

**Payload:**

```ts
{
  deviceId:      string    // UUID
  channelIndex?: number    // Filter to one channel
  toNodeId?:     number    // Filter to DMs with one node
  limit?:        number    // 1–500 (default: 100)
  before?:       string    // ISO 8601 — return messages older than this cursor
}
```

**Server responds with:** `message:history` event

---

### packets:subscribe

Toggle raw packet streaming for this WebSocket client. Only subscribed clients receive `packet:raw` events.

**Payload:**

```ts
{
  deviceId: string; // UUID
  enabled: boolean;
}
```

**No direct response** — `packet:raw` events begin or stop flowing.

---

### nodes:request-list

Request a fresh node list for a device.

**Payload:**

```ts
{
  deviceId: string; // UUID
}
```

**Server responds with:** `node:list` event

---

### mqtt_nodes:request-list

Request the current list of MQTT-sourced nodes.

**Payload:** `{}`

**Server responds with:** `mqtt_node:list` event

---

### node:request-position

Trigger a position request to a specific node over the mesh.

**Payload:**

```ts
{
  deviceId: string; // UUID
  nodeId: number; // Target node ID
}
```

**No direct response** — position update arrives as a `node:update` event when the node replies.

---

### node:traceroute

Initiate a traceroute to a specific node.

**Payload:**

```ts
{
  deviceId: string; // UUID
  nodeId: number; // Target node ID
}
```

**Server responds with:** `traceroute:result` event when the route is discovered

---

### node:remove

Remove a node from the device's node database.

**Payload:**

```ts
{
  deviceId: string; // UUID
  nodeId: number; // Node to remove
}
```

**Server responds with:** `node:removed` event broadcast to all clients

---

### mqtt:toggle

Enable or disable the MQTT gateway.

**Payload:**

```ts
{
  enabled: boolean;
}
```

**Server responds with:** `mqtt:status` event broadcast to all clients

---

### device:config-request

Request the current configuration snapshot for a device.

**Payload:**

```ts
{
  deviceId: string; // UUID
}
```

**Server responds with:** `device:config` event

---

### device:set-config

Apply a configuration change to a device section.

**Payload:**

```ts
{
  deviceId: string; // UUID
  namespace: "radio" | "module"; // Config namespace
  section: string; // Section key within namespace
  value: Record<string, unknown>; // Partial config values to apply
}
```

**No direct response** — changes are applied asynchronously. A `device:config` event is broadcast after the device confirms.

---

## Server → Client Events

The server pushes these events both in response to commands and proactively as the mesh state changes.

| Event Type          | Trigger                                   | Payload Type                                                 |
| ------------------- | ----------------------------------------- | ------------------------------------------------------------ |
| `device:list`       | On connect; device added/removed          | `DeviceInfo[]`                                               |
| `device:status`     | Device status or `notResponding` change   | `DeviceInfo`                                                 |
| `device:config`     | On connect; config requested or changed   | `DeviceConfig`                                               |
| `node:list`         | On connect; `nodes:request-list` received | `NodeInfo[]`                                                 |
| `node:update`       | Node heard / position received            | `NodeInfo`                                                   |
| `node:removed`      | `node:remove` command processed           | `{ nodeId: number }`                                         |
| `message:received`  | Incoming mesh message                     | `Message`                                                    |
| `message:sent`      | `message:send` command queued             | `Message`                                                    |
| `message:history`   | `messages:request-history` processed      | `Message[]`                                                  |
| `message:ack`       | ACK or error received for a sent message  | `{ messageId, packetId, status, ackAt, ackError }`           |
| `packet:raw`        | Any packet (subscribed clients only)      | `Packet`                                                     |
| `channel:list`      | On connect; channel update                | `Channel[]`                                                  |
| `waypoint:list`     | On connect; waypoint update               | `Waypoint[]`                                                 |
| `waypoint:update`   | Waypoint received or changed              | `Waypoint`                                                   |
| `mqtt_node:list`    | On connect; `mqtt_nodes:request-list`     | `MqttNode[]`                                                 |
| `mqtt_node:update`  | MQTT node update received                 | `MqttNode`                                                   |
| `mqtt:status`       | On connect; `mqtt:toggle` processed       | `{ enabled: boolean }`                                       |
| `traceroute:result` | Traceroute response received from mesh    | `{ deviceId, nodeId, route: number[], routeBack: number[] }` |
| `activity:snapshot` | On connect                                | `ActivityEntry[]`                                            |
| `activity:entry`    | Any loggable daemon event                 | `ActivityEntry`                                              |
| `log:snapshot`      | On connect                                | `LogEntry[]`                                                 |
| `log:entry`         | Console log line from daemon              | `LogEntry`                                                   |
| `error`             | Validation failure or command error       | `{ code: string, message: string }`                          |

---

## Reference

### Shared Types

All types are defined in [shared/src/types.ts](packages/shared/src/types.ts) and [shared/src/ws-protocol.ts](packages/shared/src/ws-protocol.ts).

**`DeviceInfo`**

```ts
{
  id: string; // UUID
  name: string;
  port: string;
  status: "connected" | "disconnected" | "error";
  notResponding: boolean; // WebSocket events only
}
```

`notResponding` is `true` while the radio fails the Radio responding check in CONTRACT-013: it sent
nothing for 25 seconds or more after a config request. It is separate from `status` and does not
change it, so a radio can be `connected` and `notResponding` at once. `device:list` and every
`device:status` event carry it, and a `device:status` event is sent when it changes in either
direction, as soon as the 25 seconds pass or a frame arrives. A quiet radio with no unanswered
request is never `notResponding`. The REST device routes do not return this field.

**`NodeInfo`**

```ts
{
  nodeId:    number
  longName:  string
  shortName: string
  hwModel:   number
  snr:       number
  rssi:      number
  hopsAway:  number
  lastHeard: string   // ISO 8601
  latitude?:  number
  longitude?: number
  altitude?:  number
}
```

**`NodeOverride`**

```ts
{
  nodeId:     number
  aliasName?: string
  latitude?:  number
  longitude?: number
  altitude?:  number
  notes?:     string
}
```

**`Message`**

```ts
{
  id:           string
  deviceId:     string
  fromNodeId:   number
  toNodeId:     number
  channelIndex: number
  text:         string
  rxSnr?:       number
  rxRssi?:      number
  hopLimit?:    number
  wantAck:      boolean
  ackStatus:    "pending" | "acked" | "error" | null
  ackError?:    string
  ackAt?:       string   // ISO 8601
  packetId?:    number
  receivedAt:   string   // ISO 8601
}
```

**`MqttNode`**

```ts
{
  nodeId: number;
  longName: string;
  shortName: string;
  hwModel: number;
  lastHeard: string; // ISO 8601
}
```

**`ActivityEntry`**

```ts
{
  id: string;
  level: "info" | "warn" | "error";
  message: string;
  timestamp: string; // ISO 8601
}
```

---

### The `since` Query Parameter

All analytics endpoints accept an optional `since` param that filters to records after a point in time.

| Value    | Meaning                                        |
| -------- | ---------------------------------------------- |
| `1h`     | Last 1 hour                                    |
| `6h`     | Last 6 hours                                   |
| `24h`    | Last 24 hours                                  |
| `7d`     | Last 7 days                                    |
| `30d`    | Last 30 days                                   |
| `all`    | No time filter — all records                   |
| ISO 8601 | Custom start time, e.g. `2025-04-01T00:00:00Z` |

Omitting `since` uses a sensible server-side default (varies per endpoint).

**Implementation:** `parseSince()` helper in [routes/analytics.ts](packages/daemon/src/routes/analytics.ts)

---

### Error Responses

**REST validation errors** (Zod)

```json
{
  "error": {
    "fieldErrors": { "port": ["Required"] },
    "formErrors": []
  }
}
```

This `400` response shape applies uniformly to REST query strings, path parameters, and JSON
bodies across all route modules. In particular:

- Device and proposal IDs in REST paths and `deviceId` query filters must be UUIDs.
- Bounded pagination and analytics inputs such as `limit` and `offset` are rejected when they
  are non-numeric or outside an endpoint's documented range; they are not silently clamped.
- Proposal create/update bodies must be JSON objects. Arrays, `null`, and primitive JSON values
  return this validation error instead of causing an internal server error.

The analytics `since` parsing behavior is unchanged: values that cannot be parsed still mean no
time filter. `/api/traceroutes` continues to reject an invalid `since` value with its existing
plain-string validation response.

**REST runtime errors**

```json
{
  "error": "Device not found"
}
```

**WebSocket errors**

```json
{
  "type": "error",
  "payload": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable description"
  }
}
```

---

### HTTP Status Codes

| Code  | Meaning                                                                                        |
| ----- | ---------------------------------------------------------------------------------------------- |
| `200` | Success with body                                                                              |
| `202` | Accepted — a debug tool started; watch `device:status`                                         |
| `204` | Success, no body (DELETE)                                                                      |
| `400` | Bad request — invalid parameters or body                                                       |
| `404` | Resource not found                                                                             |
| `409` | Conflict — a debug tool's requirement is not met or one is running, or a connect was cancelled |
| `500` | Internal server error — includes port already in use or device unreachable during connect |
| `503` | Service unavailable — DB not ready |

### GPS fix health

WebSocket `device:status` and `device:list` device entries include `gpsFailed`, a boolean beside `notResponding`. It is false while the radio is not responding. Enabled GPS fails after `GPS_FIX_TIMEOUT_MINUTES` (default 30) without a first fix, or three effective broadcast intervals without another fix (900 seconds per interval when configured as zero). Only own-node nonzero coordinates with INTERNAL/EXTERNAL location source count; deadlines use daemon receipt time. A new fix clears failure. Debug reports fail while GPS failure is active.
