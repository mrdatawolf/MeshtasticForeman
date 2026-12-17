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

- [ ] `MESHTASTIC_PORT=/dev/does-not-exist` → daemon stays up, `/api/health` 200.
- [ ] `POST /api/devices/connect` with a bad port returns an error response and the daemon stays up.
- [ ] A real transport failure on a connected device still behaves as today.
- [ ] Regression test added; `pnpm test` passes.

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

None.

## Implementation handoff

Not started.

## Review

Not reviewed.
