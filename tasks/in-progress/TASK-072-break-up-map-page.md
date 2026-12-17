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
- [ ] Helpers, the two hooks and the panel live in their own files.
- [ ] `buildSegments` has unit tests.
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

Not started.

## Review

Not reviewed.
