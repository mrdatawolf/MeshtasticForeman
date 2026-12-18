# TASK-072: Break up MapPage into helpers, hooks and a traceroute panel

Owner role: Implementer
Assigned agent: Claude (main session)
Proposed by: Claude (large-file review)
Proposed date: 2026-12-17
Approved by: Patrick
Approved date: 2026-12-17
Related contracts: None
Related ADRs: None
Dependencies: None

## Desired outcome

`MapPage.tsx` mostly composes the map from named pieces, so a contributor can
find and change traceroutes, terrain coverage or helpers without reading 1,400
lines. The map behaves the same.

## Context

`packages/web/src/pages/MapPage.tsx` is 1,383 lines. It mixes:

- Pure helpers: `nodeHue`, `nodeColor`, `buildSegments`, `mkFeatureCollection`
  and the `AGE_OPTIONS` constant.
- Traceroute state: `fetchTraceroutes`, the `traceroute:result` WebSocket
  listener and the pending-action state.
- A ~75-line terrain/viewshed fetching effect (line ~448) with its own cache
  eviction.
- An inline traceroute panel in the JSX, next to `MapControls` and
  `ProposalControls`, which are already their own components.

## Scope

### Included

- `components/map/mapGeometry.ts` (or similar) for the pure helpers, with unit
  tests for `buildSegments`.
- `useTraceroutes` hook: fetching, live updates and pending-action state.
- `useViewsheds` hook: the terrain viewshed fetching, status and cache.
- `TraceroutePanel` component for the inline traceroute controls.

### Excluded

- Changing map behavior, layers, styling or the proposal/coverage features.
- Splitting the marker rendering inside `MapCanvas` (possible follow-up).

## Plan

Extract helpers → hooks → panel, running tests and checking the map in the
browser after each step.

## Acceptance criteria

- [ ] `MapPage.tsx` is roughly 700–800 lines.
- [x] Helpers, the two hooks and the panel live in their own files.
- [x] `buildSegments` has unit tests.
- [ ] Manual check: markers, traceroute draw/age filter, ping/traceroute
      actions, coverage with and without terrain mode, single-node focus and
      proposals all work as before.
- [ ] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

## Validation requirements

CI commands; manual map walkthrough recorded in the handoff.

## Risks and assumptions

- Hook dependency arrays must be preserved exactly; the viewshed effect
  depends on values computed earlier in the component.

## Blocker

None.

## Implementation handoff

Task: TASK-072
Implementer: Claude (main session)
Date: 2026-12-17
Branch: `task-072-break-up-map-page`

### Changes made

New files in `packages/web/src/components/map/`:

- `mapGeometry.ts` (247 lines): `nodeHue`, `nodeColor`, `mkFeatureCollection`,
  `buildPositionMap`, `buildSegments`, `buildTracerouteGeoJson`,
  `buildProposalCoverageGeoJson`, `buildNodeCoverageGeoJson`, and the
  `StoredTraceroute`/`Coord`/`Segment` types. The two near-identical mesh and
  MQTT coverage loops are now one loop over `{ node, preset }` pairs (mesh
  first, then MQTT, as before).
- `mapGeometry.test.ts` (14 tests): `buildSegments` (solid, dashed gap, leading
  gap, too few positions), traceroute layers, position map, node coverage
  (per-preset radius, MQTT excluded, preset filter + user radius, focus, terrain
  mode with and without a polygon, union) and proposal coverage.
- `useTraceroutes.ts`: traceroute list, age filter, `traceroute:result`
  listener, pending ping/traceroute state, and `requestPosition` /
  `requestTraceroute` (same commands and 15 s / 30 s timeouts as before).
- `useViewsheds.ts`: viewshed cache, status, the 3-at-a-time fetch effect
  (same dependency list: showCoverage, terrainMode, focused node, mappableMesh,
  mappableMqtt) and the popup's per-node terrain refresh.
- `TraceroutePanel.tsx`: the traceroute on/off, age and route-count controls.
  Its expand/collapse state moved into the panel since nothing else used it.

Also: `.routeCountText` moved from `MapPage.module.css` to
`mapStyles.module.css` (the panel's stylesheet). `MapPage.tsx`: 1,383 → 954
lines.

### Validation performed

- `pnpm format:check`: pass. `pnpm build`: pass.
- `pnpm lint`: 0 errors, 4 warnings, all on code this task did not change
  (main has 5; one fewer here).
- `pnpm test`: shared 31/31, daemon 388/388, web 161/169. The 8 failures are
  all in `src/lib/lastSeenFilter.test.ts` and fail identically on `main`:
  `localStorage` is undefined in the test environment on Node v26.14.0. Not
  related to this task.
- Reviewed the MapPage diff: only wiring changes; memo and effect dependency
  arrays are unchanged apart from moving into the hooks.

**Not done: the manual map walkthrough.** This session has no browser. Needs
a human check of markers, traceroute lines and age filter, ping/traceroute
from a popup, coverage in circle and terrain mode, terrain refresh, single-node
focus, and proposals.

### Acceptance criteria evidence

- Line count: **not met.** 954 lines against a target of roughly 700–800. The
  four extractions in scope removed ~430 lines; the original estimate was too
  optimistic. What remains is mostly marker rendering (excluded by this task)
  and proposal handling (create on map click, drag, edit, delete and the
  proposal viewshed effect, ~150 lines), which is not in this task's scope.
  A follow-up `useProposals` hook would reach the target.
- CI: unchecked because of the pre-existing `lastSeenFilter` failures above.

### Assumptions and deviations

- Hooks live in `components/map/` beside the other map modules rather than in
  the generic `src/hooks/`.
- Node and proposal coverage builders were moved into `mapGeometry.ts` as pure
  helpers; the task named only traceroute/segment helpers, but these are the
  same kind of pure function and are where most of the line savings came from.
- The ping/traceroute send logic moved into `useTraceroutes` with the pending
  state it sets.

### Unresolved risks

- Manual walkthrough outstanding (above).

### Documentation updated

- Header comments on each new file. No architecture docs reference these
  internals.

## Review

Not reviewed.
