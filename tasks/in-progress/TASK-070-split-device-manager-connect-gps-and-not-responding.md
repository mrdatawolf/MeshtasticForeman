# TASK-070: Split device-manager connect, GPS tracking and not-responding tracking

Owner role: Implementer
Assigned agent: Claude (main session)
Proposed by: Claude (large-file review)
Proposed date: 2026-12-17
Approved by: Patrick
Approved date: 2026-12-17
Related contracts: CONTRACT-010, CONTRACT-013 (behavior must not change)
Related ADRs: None
Dependencies: None

## Desired outcome

`device-manager.ts` reads as a coordinator. Connecting a radio is a short,
readable sequence of steps, and GPS tracking and not-responding tracking each
live in their own small, separately testable unit. Behavior is unchanged.

## Context

`packages/daemon/src/device/device-manager.ts` is 1,368 lines.
`_runConnect` (line ~309) alone is ~430 lines; about 280 of those subscribe
handlers to MeshDevice events (message, mesh packet, node info, position,
device status, FromRadio, queue status, traceroute, metadata, config, module
config, channel, my-node-info, telemetry).

The class also carries two self-contained concerns as loose private state:

- **GPS:** `gpsTimers`, `gpsFailed`, `gpsLastFix`, `gpsSettings`,
  `gpsAcquired`, `gpsDetails` and `_clearGps`, `_syncGps`, `isGpsFailed`,
  `hasGpsPosition`, `getGpsDetail`, `refreshGpsPosition`.
- **Not responding:** `respondingTimers`, `connectionStats`, the
  `notResponding` part of `reportedStatus`, and `_markConfigRequested`,
  `_stopRespondingTimer`, `_syncResponding`, `isNotResponding`,
  `getConnectionFacts`.

This code was recently changed by TASK-054, TASK-055 and TASK-067 and has
heavy test coverage (`device-manager.test.ts`, `device-manager-debug.test.ts`).

## Scope

### Included

- `device/mesh-events.ts`: a function that attaches all MeshDevice event
  handlers for one connection, given the dependencies it needs (db, emitter,
  device id, trackers). `_runConnect` calls it.
- `device/gps-tracker.ts`: a `GpsTracker` class owning all GPS state and logic
  above.
- `device/responding-tracker.ts`: a class owning not-responding state, timers
  and connection facts.
- `DeviceManager` keeps its public methods and events (they delegate to the
  new units) so routes, websocket, debug and tests keep working.
- Focused unit tests for `GpsTracker` and the responding tracker.

### Excluded

- Any change to timing, thresholds, events emitted, log messages, DB writes,
  reconnect/backoff or shutdown behavior.
- Changing `DeviceManager`'s public API or event names.
- The packet watchdog and reconnect logic (they may move later; not here).

## Plan

1. Extract `GpsTracker`; delegate; run tests.
2. Extract the responding tracker; delegate; run tests.
3. Move event subscriptions into `mesh-events.ts`; `_runConnect` keeps the
   ordering (open port → attach handlers → attach MQTT → configure → request
   position → heartbeat → config snapshot → watchdog).
4. Add unit tests for the two trackers; run full CI.
5. Validate on a real radio (connect, GPS fix, unplug/replug, stop during
   startup).

## Acceptance criteria

- [ ] `_runConnect` is under ~150 lines and reads as ordered steps.
- [ ] GPS and not-responding state each live in their own module; no GPS or
      responding maps remain on `DeviceManager`.
- [ ] All existing device-manager tests pass without changes to their
      assertions (test setup changes for new modules are allowed and listed
      in the handoff).
- [ ] New unit tests cover `GpsTracker` and the responding tracker.
- [ ] Real-radio check: connect, GPS no-fix alert, not-responding indicator,
      disconnect/reconnect and stop-during-startup behave as before.
- [ ] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

## Validation requirements

Full test suite; diff review confirming moved code is moved, not rewritten;
real-radio session notes in the handoff.

## Risks and assumptions

- Highest-risk refactor in this batch: connect/shutdown ordering and
  cancellation (`stopIfCancelled`, `attempt.opening`) are subtle. The event
  handlers must still be attached before `configure()`.
- Requires independent QA review before acceptance.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.
