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

- [ ] `handleClientCommand` is under ~40 lines.
- [ ] Each command has its own handler function.
- [ ] TypeScript enforces that every `ClientCommand` type has a handler.
- [ ] New handler tests pass; existing tests pass unchanged.
- [ ] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

## Validation requirements

CI commands; manual check that sending a message, traceroute, node removal and
config apply still work from the UI.

## Risks and assumptions

- Some cases may share local variables or fall through; the implementer must
  check for those before splitting.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.
