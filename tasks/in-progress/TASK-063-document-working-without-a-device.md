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

Not started.

## Review

Not reviewed.


