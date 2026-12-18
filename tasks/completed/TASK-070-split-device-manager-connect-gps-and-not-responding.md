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

- [x] `_runConnect` is under ~150 lines and reads as ordered steps.
- [x] GPS and not-responding state each live in their own module; no GPS or
      responding maps remain on `DeviceManager`.
- [x] All existing device-manager tests pass without changes to their
      assertions (test setup changes for new modules are allowed and listed
      in the handoff).
- [x] New unit tests cover `GpsTracker` and the responding tracker.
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

Task: TASK-070
Implementer: Claude (main session)
Date: 2026-12-17
Branch: `task-070-split-device-manager`

### Changes made

New files in `packages/daemon/src/device/`:

- `mesh-events.ts`: `attachMeshEvents(ctx, device, stats)` subscribes all 14
  MeshDevice handlers for one connection. Handler bodies are moved unchanged
  apart from reaching DeviceManager through a `MeshEventContext` object
  instead of `this`.
- `gps-tracker.ts`: `GpsTracker` owns the six former GPS fields and
  `_syncGps`/`_clearGps` (now `sync`/`clear`), plus `recordFix`,
  `setSettings`, `forget` and `stopAll`. `gpsStoppedArrivingLimitMs` moved here.
- `responding-tracker.ts`: `RespondingTracker` owns `connectionStats`,
  `respondingTimers`, `_markConfigRequested`, `_syncResponding` (timer part),
  `_stopRespondingTimer`, `getConnectionFacts` and `isNotResponding`.
  `ConnectionFacts` and `ConnectionStats` moved here.
- `gps-tracker.test.ts` (7 tests), `responding-tracker.test.ts` (9 tests).

`device-manager.ts` (1,368 → 1,005 lines; `_runConnect` ~430 → 136 lines):

- Builds the two trackers in its constructor and delegates to them. Public
  methods and events are unchanged. `ConnectionFacts` and
  `gpsStoppedArrivingLimitMs` are re-exported, so no importer changed.
- New small private helpers: `_connectionPhase` (the phase logic from
  `getConnectionFacts`), `_onRespondingCheck` (the status re-send half of
  `_syncResponding`), `_emitCurrentStatus` (the "re-send last status" code
  that appeared in the GPS and position paths) and `_meshEventContext`.
- `_runConnect` order unchanged: row → open port → device + stats → handlers
  → MQTT attach → configure → own position → heartbeat → connected status →
  config snapshot → watchdog.

`radio-state.ts` imports `ConnectionFacts` from `responding-tracker.ts`
instead of `device-manager.ts`.

### Test setup changes (assertions unchanged)

- `__tests__/gps-health.test.ts`: its `state` object now points `gpsSettings`,
  `gpsLastFix`, `_syncGps` and `_clearGps` at the tracker.
- `__tests__/device-manager-debug.test.ts`: `internals().respondingTimers`
  now reads the responding tracker's timer map.

### Validation performed

- `pnpm format:check`, `pnpm build`: pass.
- `pnpm lint`: no daemon findings; web unchanged from main (5 warnings).
- Daemon tests: 404/404 (388 existing + 16 new). Shared 31/31.
- Web: 8 failures in `lastSeenFilter.test.ts`, identical on `main`
  (`localStorage` undefined on Node v26.14.0). Unrelated to this task.

**Not done: real-radio check.** Needs Patrick with hardware: connect, GPS
no-fix alert and recovery, not-responding indicator, unplug/replug
reconnect, and stopping the daemon during startup.

### Acceptance criteria evidence

- `_runConnect` 136 lines; reads as the ordered steps above.
- `DeviceManager` has no GPS or responding maps or timers left.
- Real-radio and CI boxes left unchecked: hardware check outstanding, and
  `pnpm test` fails on the pre-existing web issue.

### Assumptions and deviations

- `reportedStatus` stays on `DeviceManager`: it is the last status event for
  every purpose (GPS, versions, responding), not only not-responding. The
  tracker reports each check and `DeviceManager` decides whether to re-send.
- New modules are co-located with their tests in `src/device/`, like
  `raw-packet-handler.test.ts`.

### Unresolved risks

- Real-radio check outstanding (above). Connect/shutdown ordering is the
  riskiest area; QA review recommended by the task.

### Documentation updated

- Header comments on the three new modules. No architecture doc names these
  internals.

## Review

Not reviewed.
