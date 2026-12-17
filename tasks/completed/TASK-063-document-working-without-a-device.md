# TASK-063: Document working without a Meshtastic device

Owner role: Implementer
Assigned agent: Claude (Opus 5.5)
Proposed by: Claude (hackathon-readiness documentation review)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: None
Related ADRs: None
Dependencies: None

## Desired outcome

Contributors without a radio know exactly what they can run, test, and
develop, and how to start the app in that mode.

## Context

Many hackathon participants will not bring hardware. Today nothing states
what happens without a device. From the code: with `MESHTASTIC_PORT` unset
the daemon starts and only reconnects DB-saved devices (`index.ts`
~L220–229); `transport:error` triggers `fatalError` — unclear whether a bad
port kills the daemon (and `start-api.sh` restarts it in a loop). Tests
mock the device (`__tests__/device-manager.test.ts`).

## Scope

### Included

- Investigate and record: daemon behavior with no port / wrong port; what the
  UI shows with no device; whether MQTT-only mode (broker set, no radio)
  populates nodes/map via `mqtt/inbound-handling.ts`; that `pnpm test` needs
  no hardware.
- Add a "No device? Start here" section to the canonical setup doc (or
  contributor guide) with the recommended `.env` for device-less dev.

### Excluded

- Building a mock/simulated device or seed data (possible follow-up task).

## Plan

Run the daemon with `MESHTASTIC_PORT` blank and with a bogus value; observe;
document.

## Acceptance criteria

- [ ] Documented, verified behavior for: no port, bad port, MQTT-only.
- [ ] A copy-pasteable `.env` for device-less development.

## Validation requirements

Actually run each scenario; paste observed log lines in the handoff.

## Risks and assumptions

- Written before rebasing onto upstream TASK-047–055 (2026-12-16). Re-verify
  the findings above against current `main` before implementing.
- Upstream TASK-052 (completed) changed `start-api` restart behavior, and
  TASK-054 (proposed: "stop cleanly during startup and listen before radio
  connect") directly affects device-less startup. Read both first; if
  TASK-054 lands first, document the post-054 behavior.

- **Discussion point:** if a bad port puts the daemon into a crash/restart
  loop, that's a real usability bug for the hackathon — raise it as a
  separate bug task rather than fixing it here.
- **Discussion point:** a seed-data / fake-device mode may be worth its own
  task if device-less dev turns out to be a dead end.

## Blocker

None.

## Implementation handoff

Task: TASK-063
Implementer: Claude (Opus 5.5)
Date: 2026-12-16

### Changes made

- `docs/SETUP.md`: new "No device? Start here" section with a device-less
  `.env`, what works and what needs a radio, the blank-port behavior, the
  bad-port crash warning, and the clean-`PGLITE_DIR` tip.
- `tasks/proposed/TASK-067-bad-serial-port-crashes-the-daemon.md`: new bug
  task for the bad-port crash, as this task's Risks section asked.

### Validation performed

Ran `packages/daemon` directly (`node --env-file=../../.env --import tsx/esm
src/index.ts`) with overrides `API_PORT=3790`, a fresh temporary
`PGLITE_DIR` per run, `BOT_ENABLED=false`, `RETENTION_ENABLED=false`. The
real `.env` and `pglite-data` were not modified.

| Scenario | Env | Result |
|---|---|---|
| No port | `MESHTASTIC_PORT=` `ENABLE_MQTT=false` | Up after 8 s; `/api/health` 200 `{"status":"ok"}`; `/api/ready` 200 `healthy`; `/api/devices` `[]`; SIGTERM exit 0 |
| Bad port | `MESHTASTIC_PORT=/dev/ttyFAKE0` `ENABLE_MQTT=false` | Crashed at ~9 s, exit 1. Log: `failed to connect to device … cannot open /dev/ttyFAKE0`, then `FATAL — uncaught exception` / `Error: Port is not open` from `@serialport/stream` `close()` |
| MQTT only | `MESHTASTIC_PORT=` `ENABLE_MQTT=true` (broker/root from `.env`) | Up for 60 s; `/api/ready` reports `mqtt: ok`; `/api/mqtt-nodes` returned nodes; SIGTERM exit 0 |

- Code check: with no devices registered, `MqttGateway.start()` only
  subscribes (`_publishSelf` loops over `this.devices`), so MQTT-only mode
  publishes nothing.
- Code check: only `device/raw-packet-handler.ts`, `device/message-handler.ts`
  and `routes/websocket.ts` write `packets`/`messages`, so analytics and
  message history stay empty without a radio.
- `pnpm test` (no hardware): shared 31, web 149, daemon 364 — all passed.

### Acceptance criteria evidence

- Verified behavior for no port, bad port, and MQTT-only: table above.
- Copy-pasteable device-less `.env`: in `docs/SETUP.md`.

### Assumptions and deviations

- The UI was not opened in a browser. The doc only claims what was verified
  through the API and code (MQTT nodes feed `AppShell`'s MQTT node state).
- The bad-port restart loop is inferred from `start-api.sh` (restarts on any
  exit other than 0 or a requested stop, per TASK-052) plus the observed
  exit 1; the loop itself was not run.
- The section went into `docs/SETUP.md` because TASK-056 makes it the
  canonical setup file.

### Unresolved risks

- TASK-067 (bad port crash) is open; `docs/SETUP.md` warns about it and must
  be updated when it is fixed.
- Proposed TASK-054 (listen before radio connect) will change startup
  timing; re-check this section if it lands.

### Documentation updated

`docs/SETUP.md`.

## Review

Not reviewed.


