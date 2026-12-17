# TASK-054: Stop cleanly during startup and listen before radio connect

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude, at Patrick Moon's request
Proposed date: 2026-11-06
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: CONTRACT-008, CONTRACT-010
Related ADRs: None
Dependencies: None

## Desired outcome

Stopping the daemon while it starts up is an ordinary clean stop, and the API is
available while a slow radio is still connecting.

## Context

On 2026-11-06 the service was stopped about 10 seconds after it started. Shutdown finished
with exit 0, but the log also showed `FATAL — startup failure` from
`throwIfAlreadyStarted`.

`main()` in `packages/daemon/src/index.ts` connects the radio before it registers routes.
A stop during that wait closes the server, then startup carries on and registers routes on
it. Shutdown won that race, but `fatalError()` could win a different one and exit before
shutdown finishes.

The same order means nothing listens until the radio connection finishes. In a real radio
run on 2026-11-06, the API took about 60 seconds to come up.

## Scope

### Included

- `main()` stops its remaining startup steps once a shutdown has begun.
- A stop during startup logs no `FATAL` line and completes the shutdown.
- Routes are registered and the server listens before the radio connection finishes.
- A real startup failure still reports through `fatalError()`.

### Excluded

- Changing the shutdown order, the timeout, or the second-signal behavior.
- Changing what a radio connection does.
- `start-api.sh` and the service units.

## Plan

1. Record that a shutdown has begun where `main()` can check it.
2. Move the radio connection after `app.listen`, without awaiting it for startup.
3. Check that health and readiness still follow CONTRACT-010 during the connection.
4. Test a stop at each startup stage.

## Acceptance criteria

- [ ] A stop during the radio connection logs `shutdown complete` and no `FATAL` line.
- [x] A stop before the server listens does the same.
- [ ] The API answers while the radio is still connecting.
- [ ] The WebSocket client gets correct device status during and after the connection.
- [x] A real startup failure, such as a bad `API_PORT`, still exits 1 through `fatalError()`.
- [x] A failed radio connection does not stop the API from running.

## Validation requirements

`pnpm lint`, `pnpm build`, and `pnpm test`, plus a run on a real radio that stops the
service during startup and checks the journal. Run heavy commands under a memory cap.

## Risks and assumptions

- Requests can now arrive before a device is connected, so routes must handle that.
- CONTRACT-010 may define readiness in a way that depends on the old order, and it may
  need an amendment. That decision is Patrick's.

## Blocker

**Blocked on hardware access (needs Patrick).** Three criteria need a real radio
that takes a while to connect: a stop *during* the radio connection, the API
answering while the radio is still connecting, and WebSocket device status
during and after the connection. `/dev/ttyACM0` is held by Patrick's running
`meshtasticforeman-api.service` (same blocker as TASK-067). A fake port fails
instantly, so it can't stand in for a slow connect.

**Human decision needed:** see Codex's CONTRACT-010 question below (whether to
reword the "`app.listen` is the last startup step" statement).

## Implementation handoff

Task: TASK-054
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Reviewed and retained startup shutdown guards at every awaited startup boundary,
listen-before-connect ordering, and handled background radio failures. WebSocket
snapshots use DeviceManager's reported status. Formatted the resumed tests.

### Validation performed

Daemon tsc --noEmit passed. Root direct ESLint and Prettier --check passed on
index.ts, device/device-manager.ts, routes/websocket.ts,
__tests__/routes/websocket.test.ts and __tests__/startup.test.ts.
Full daemon Vitest was attempted with a 4096 MiB Node heap cap, then with two
workers; both remained at the startup banner without results. An escalation
attempt failed with “approval request failed”. No passing suite is claimed.

### Acceptance criteria evidence

Startup tests cover each awaited boundary, pending radio connection after listen,
and rejected radio connection. WebSocket snapshot assertions cover connecting
and connected status. Tests have not completed; acceptance boxes remain unchecked.
TASK-067 serial path rechecked: failed open rejects through the handled connect
promise; cancellation of a successful late open releases its transport inside
attempt.opening. No serial factory changes were needed.

### Assumptions and deviations

CONTRACT-010 Scope/Excluded explicitly excludes serial/device connectivity from
health checks. Readiness logic remains unchanged. Shutdown order, deadline and
second-signal behavior are unchanged. No radio opened, root .env edited, git
writes performed, or lifecycle files moved.

### Blocker / human decision needed

Patrick: should CONTRACT-010's Failure behavior statement that app.listen is the
last startup step be updated to explicitly describe listening while radio connect
is pending? Its readiness checks exclude serial connectivity, so no readiness
semantic change has been made. Contract text was not amended.

### Unresolved risks

Validation is incomplete. Orchestrator must run the full daemon suite and workspace
pnpm format:check, lint, build and test. Signal-driven log/exit behavior and
WebSocket transition after the initial snapshot still need explicit verification.
Manual steps: with the radio available, launch using temporary PGLITE_DIR and an
unused API_PORT; poll /api/health and /api/ready while connecting and attach /ws,
checking connecting then connected status. Repeat startup and send SIGTERM during
migration and during radio connection; require exit 0, shutdown complete and no
FATAL. Repeat with SIGINT. Start with invalid API_PORT and with an occupied API
port; require fatal startup reporting and exit 1. Start with a nonexistent serial
port; require an error device status and continuing health 200. Do not edit root
.env for these runs. Real-radio validation belongs to the orchestrator.

### Documentation updated

This implementation handoff. Implementation remains unaccepted and in-progress.

### Orchestrator validation (Claude)

- `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` all exit 0
  (shared 31, web 149, daemon 382, so +14 new tests). This covers Codex's
  "validation incomplete" note.
- Real daemon runs (temporary `PGLITE_DIR`, MQTT off, no radio):
  - SIGTERM at 3 s, after migrations and before `daemon listening`: exit 0,
    `shutdown complete`, no `FATAL`. At 3.5 s (just after listening): same.
  - SIGTERM at 1.5–2.5 s: exit 143 with no log output at all. The signal
    arrives while tsx is still loading the module, before the SIGTERM handler
    is installed. This is outside `main()` and not in this task's scope;
    recorded for Patrick.
  - `API_PORT` already in use: `FATAL — startup failure` /
    `EADDRINUSE`, exit 1. `API_PORT=abc`: `FATAL` config error, exit 1.
  - `MESHTASTIC_PORT=/dev/ttyFAKE0`: log order is `daemon listening` →
    `auto-connecting` → `failed to connect`; `/api/ready` 200 `healthy`
    afterwards.
- Code review: radio connect moved after `app.listen` and is not awaited;
  a stop check follows each startup step; the catch on `main()` skips
  `fatalError` while shutting down; the WebSocket snapshot now reports
  `DeviceManager.getDeviceStatus()` instead of a connected/disconnected
  boolean.

## Review

Not reviewed.

