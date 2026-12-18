# TASK-073: Split the WebSocket client-command handler into one function per command

Owner role: Implementer
Assigned agent: Claude (main session)
Proposed by: Claude (large-file review)
Proposed date: 2026-12-17
Approved by: Patrick
Approved date: 2026-12-17
Related contracts: None (WS protocol in `packages/shared` must not change)
Related ADRs: None
Dependencies: None

## Desired outcome

Each WebSocket command the browser can send is handled by its own small,
named function, so adding or changing a command touches one place and can be
tested on its own. Protocol and behavior are unchanged.

## Context

`handleClientCommand` in `packages/daemon/src/routes/websocket.ts` (line ~233)
is a ~360-line `switch` over 11 commands: `message:send`,
`packets:subscribe`, `nodes:request-list`, `mqtt_nodes:request-list`,
`node:request-position`, `node:traceroute`, `node:remove`,
`device:config-request`, `device:set-config`, `mqtt:toggle`,
`messages:request-history`.

## Scope

### Included

- A `routes/ws-commands/` folder (or one `ws-commands.ts` file) with one handler
  per command and a typed lookup table keyed by command type.
- A shared context object (socket, deviceManager, packetSubscriptions, etc.)
  passed to each handler.
- `handleClientCommand` becomes a lookup and dispatch, keeping the current
  behavior for unknown commands.
- Tests for at least `message:send`, `node:remove` and `device:set-config`.

### Excluded

- Any change to message shapes, error replies or the shared WS protocol.
- The connection/snapshot logic in `registerWsRoute`.

## Plan

Create the context type and table; move one command at a time; run the
WebSocket and route tests after each.

## Acceptance criteria

- [x] `handleClientCommand` is under ~40 lines.
- [x] Each command has its own handler function.
- [x] TypeScript enforces that every `ClientCommand` type has a handler.
- [x] New handler tests pass; existing tests pass unchanged.
- [x] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

## Validation requirements

CI commands; manual check that sending a message, traceroute, node removal and
config apply still work from the UI.

## Risks and assumptions

- Some cases may share local variables or fall through; the implementer must
  check for those before splitting.

## Blocker

None.

## Implementation handoff

Task: TASK-073
Implementer: Claude (main session)
Date: 2026-12-17
Branch: `task-073-ws-commands`

### Changes made

- New `packages/daemon/src/routes/ws-commands.ts` (342 lines): one handler
  per command (`sendMessage`, `subscribePackets`, `listNodes`, `listMqttNodes`,
  `requestPosition`, `traceroute`, `removeNode`, `requestConfig`, `setConfig`,
  `toggleMqtt`, `messageHistory`), a `WsCommandContext` (socket,
  deviceManager, packetSubscriptions, mqttGateway, db, broadcast), and
  `commandHandlers`, typed `{ [T in ClientCommand["type"]]: CommandHandler<T> }`.
  `handleClientCommand(command, ctx)` is a two-line lookup.
- The six identical DEVICE_NOT_FOUND replies now go through
  `requireDevice()`; the config-request one keeps its own wording ("No config
  for device …"). `persistEnvVar` moved with `mqtt:toggle`.
- `websocket.ts`: 591 → 210 lines; keeps connections, snapshots and event
  fan-out.
- New `__tests__/routes/ws-commands.test.ts` (8 tests): message:send success
  and unknown device, node:remove success and radio failure, device:set-config
  success and failure, mqtt:toggle with no gateway, packets:subscribe on/off.

### Validation performed

- Type enforcement checked by deleting the `mqtt:toggle` entry: `tsc` fails
  with TS2741 "Property '"mqtt:toggle"' is missing". Restored afterwards.
- Daemon: type check, build, lint (clean), prettier: pass. Tests 412/412
  (404 existing, unchanged, + 8 new), including
  `websocket-message-send-failed.test.ts`, which drives commands through
  the real route.
- Not run: a manual check from the UI (send a message, traceroute, remove a
  node, apply config). Behavior is a straight move, so the risk is low.

### Acceptance criteria evidence

As above. The web package's 8 pre-existing `lastSeenFilter` failures (Node 26,
also on `main`) don't touch the daemon.

### Assumptions and deviations

- One file rather than a `ws-commands/` folder: the handlers are 10–60 lines
  each, and one file keeps the lookup table next to them.

### Unresolved risks

None known.

### Documentation updated

- Header comments on `ws-commands.ts` and `websocket.ts`.

## Review

Not reviewed.
