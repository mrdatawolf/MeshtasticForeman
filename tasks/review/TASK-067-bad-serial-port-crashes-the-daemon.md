# TASK-067: A serial port that cannot be opened crashes the daemon

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (found while doing TASK-063)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: CONTRACT-008
Related ADRs: None
Dependencies: None (interacts with proposed TASK-054)

## Desired outcome

If `MESHTASTIC_PORT` (or a `POST /api/devices/connect` port) cannot be
opened, the daemon logs the failed connect and keeps running, instead of
crashing and entering a crash/restart loop under `start-api.sh`.

## Context

Reproduced 2026-12-16 with `MESHTASTIC_PORT=/dev/ttyFAKE0`, a temporary
`PGLITE_DIR`, and MQTT disabled:

1. `auto-connecting to device` → `failed to connect to device`
   (`Error: No such file or directory, cannot open /dev/ttyFAKE0`). The
   `.catch` in `main()` (`packages/daemon/src/index.ts`) handles this correctly.
2. The serial transport's own error handler then calls `close()` on the port
   that never opened (`@meshtastic/transport-node-serial` `SerialPort.onError`
   → `@serialport/stream` `SerialPort.close`), which throws
   `Error: Port is not open`. Nothing catches it.
3. `process.on("uncaughtException")` → `fatalError("uncaught exception")`:
   prints FATAL, waits for a keypress (TTY) or 5 s, exits 1. Startup carries
   on during that pause and the server even begins listening.
4. `start-api.sh` treats exit 1 as a crash and restarts → same crash again.

Full log was captured during TASK-063 (not committed).

Blank `MESHTASTIC_PORT` does not trigger this; nor did MQTT-only mode.

## Scope

### Included

- Make a failed serial open (missing device, wrong path, permission denied,
  port busy) a handled connect failure: no uncaught exception, daemon keeps
  serving, device shows as failed/disconnected.
- Applies to both auto-connect from `.env` and `POST /api/devices/connect`.
- Regression test with a transport/serial mock that errors on open.

### Excluded

- Auto-detection of serial ports.
- Retry/backoff policy changes for devices that were connected and dropped.

## Plan

Find where the transport is created in `DeviceManager.connect()`; attach or
guard the error path so a close-on-unopened-port is swallowed or avoided;
confirm `transport:error` (which calls `fatalError`) is not emitted for an
open failure. Decide with the human whether a fix belongs in a wrapper here
or upstream in `@meshtastic/transport-node-serial`.

## Acceptance criteria

- [x] `MESHTASTIC_PORT=/dev/does-not-exist` → daemon stays up, `/api/health` 200.
- [x] `POST /api/devices/connect` with a bad port returns an error response and the daemon stays up.
- [ ] A real transport failure on a connected device still behaves as today.
- [x] Regression test added; `pnpm test` passes.

## Validation requirements

Re-run the TASK-063 bad-port scenario; run with a real radio once to confirm
no regression.

## Risks and assumptions

- `transport:error` → `fatalError` is intentional for real transport
  failures (restart recovers a wedged port). The fix must distinguish
  "never opened" from "failed while connected".
- Proposed TASK-054 reorders startup (listen before radio connect); whichever
  lands second must re-check this path.
- Once fixed, update the warning in `docs/SETUP.md` "No device? Start here".

## Blocker

None. (Radio freed by Patrick 2026-12-16; 500 decided for the docs.)

## Implementation handoff

Task: TASK-067
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Added a local serial factory using explicit open with a callback, constructing the
upstream transport only on success. DeviceManager uses it for all connects.
No node_modules edits or global error suppression. Connected transport handling,
including `transport:error`, is unchanged.

Dependency trace: `@meshtastic/transport-node-serial/dist/mod.js`, static
`create()`, installs a once-error listener that calls `port.close()` before
rejecting. `@serialport/stream/dist/index.js:232-235` calls `_asyncError` when
close finds an unopened port. The resulting asynchronous error has no remaining
factory listener. Avoiding that factory prevents the second error entirely.

### Validation performed

Targeted `vitest run src/device/open-serial-transport.test.ts`: 2 tests passed.
Tests cover failed open with a close mock that throws `Port is not open` and
successful construction of the unchanged transport. Prettier applied to changed
TypeScript files. Daemon `tsc --noEmit` blocked by syntax errors in
`src/routes/terrain-cache.ts` (outside scope, concurrent work).

### Acceptance criteria evidence

Factory failure rejects without calling close or constructing a transport.
DeviceManager's existing catch emits error status and rethrows. Acceptance
checkboxes remain unchecked pending integrated verification.

### Assumptions and deviations

Route inspection: POST /api/devices/connect rethrows ordinary open failures to
Fastify, yielding its default HTTP 500 response (statusCode, error, message).
This response behavior is unchanged; it was inspected, not exercised live.
Task remains in-progress as explicitly instructed.

### Unresolved risks

Remaining checks: integrated DeviceManager failed-status/no-fatal regression,
HTTP bad-port response and subsequent health 200, startup with
MESHTASTIC_PORT=/dev/does-not-exist and temporary database/MQTT disabled,
connected-device fatal transport regression, full format/lint/build/test checks,
and real-radio connect/disconnect validation by orchestrator. No radio opened.
Existing factory mocks have now been adapted to the local factory boundary. An upstream report remains worthwhile.

### Documentation updated

Updated docs/SETUP.md bad-port warning to describe handled failure.
API response semantics unchanged; API_PROMISES.md unchanged.

### Changes after orchestrator check

Updated device-manager.test.ts and device-manager-debug.test.ts to mock
openSerialTransport, including rejection overrides and call-count assertions.
The seam moved because the upstream static create implementation itself causes
the unsafe close; retaining its invocation would reintroduce the defect.
No production mock detection or global factory patching was introduced. Existing
assertions and the serialport constructor guard remain intact.

Validation: full daemon `./node_modules/.bin/vitest run` passed: 24 files,
367 tests. Daemon `./node_modules/.bin/tsc --noEmit` passed. Root direct ESLint
and Prettier --check passed on both changed test files, device-manager.ts,
open-serial-transport.ts and open-serial-transport.test.ts. Package-local Prettier
was absent, so the root binary was used. A redundant two-worker suite was also
started while the first run had not yet reported results.

Acceptance evidence: factory regressions and all existing DeviceManager tests
pass. Checkboxes remain unchecked because live acceptance and workspace-wide
pnpm test have not been verified here.

Remaining orchestrator checks: workspace pnpm format:check, lint, build and test;
startup with MESHTASTIC_PORT=/dev/does-not-exist, temporary database and MQTT
disabled followed by health 200; bad-port POST error followed by health 200;
real-radio connect/disconnect and connected-device transport-failure behavior.
No radio opened, root .env changed, task moved, or git writes performed.
Prettier passed on this handoff and docs/SETUP.md after formatting the latter.
Documentation updated: this handoff; existing docs/SETUP.md change retained.

### Orchestrator validation (Claude)

- `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` all exit 0 with
  TASK-067 and TASK-068 combined (shared 31, web 149, daemon 368).
- Code check: `open-serial-transport.ts` matches upstream
  `TransportNodeSerial.create()` (`@meshtastic/transport-node-serial` 0.0.2
  `dist/mod.js` lines 20–37: same `SerialPort` options and constructor) except
  that a failed open no longer calls `close()` on the unopened port.
  `serialport` is a declared daemon dependency.
- Real daemon, `MESHTASTIC_PORT=/dev/ttyFAKE0`, temporary `PGLITE_DIR`, MQTT off,
  `API_PORT=3791`: alive after 25 s, `/api/health` 200 `{"status":"ok"}`, log shows
  `failed to connect to device … cannot open /dev/ttyFAKE0` and no `FATAL`;
  SIGTERM → `shutdown complete`, exit 0. (Before this task: exit 1 at ~9 s.)
- `POST /api/devices/connect {"port":"/dev/ttyNOPE9"}` → `500`
  `{"message":"Error: No such file or directory, cannot open /dev/ttyNOPE9"}`;
  daemon still alive 8 s later. Note: `API_PROMISES.md` lists `503` for
  "port in use or device unreachable", so the doc and the code disagree.
  Not changed here; for Patrick to decide which is right.
- Busy port (bonus): with `/dev/ttyACM0` held by the running service, the
  daemon logged `Cannot lock port` and kept serving. That is the "port busy"
  case from the Included scope.

### Changes after human decision

Patrick decided on 2026-12-16 that the docs should show 500. Updated the
POST /api/devices/connect errors row in API_PROMISES.md and added the full
Fastify error-body example (statusCode, error, message) using the reported
/dev/ttyNOPE9 failure. Corrected the general HTTP status-code table's
device-unreachable claim as well; readiness's 503 remains unchanged. This
resolves the documentation discrepancy noted above.

Validation: inspected packages/daemon/src/routes/devices.ts: the handler
handles ConnectCancelledError as 409 and rethrows ordinary connection errors
to Fastify. Searched all API_PROMISES.md occurrences of 503; no remaining
connect-route 503 claim. No runtime tests were needed for this documentation
follow-up. No deviations; existing real-radio validation risks remain.

### Real-radio validation (Claude, 2026-12-16)

- Real daemon on `/dev/ttyACM0` through the new `openSerialTransport`:
  connected and configured (`hw_model` 99, firmware `2.7.26.54e0d8d`),
  SIGTERM → exit 0. Repeated in four more runs during TASK-054/055 checks,
  all connected normally.
- **Not done: the "real transport failure on a connected device" criterion
  (left unticked).** It needs the USB cable pulled during a live connection,
  which the orchestrator can't do. Evidence instead: after a successful
  open, the code path is unchanged (`new TransportNodeSerial(port)`, same as
  upstream `create()`), and the existing test "surfaces an unexpected serial
  read rejection as a transport:error event" passes. Patrick: unplug
  during a live connection at acceptance if you want hardware proof.

## Review

Not reviewed.
