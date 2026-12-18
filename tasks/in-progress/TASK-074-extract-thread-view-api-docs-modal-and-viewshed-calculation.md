# TASK-074: Extract ThreadView, ApiDocsModal and the viewshed calculation

Owner role: Implementer
Assigned agent: Claude (main session)
Proposed by: Claude (large-file review)
Proposed date: 2026-12-17
Approved by: Patrick
Approved date: 2026-12-17
Related contracts: None
Related ADRs: None
Dependencies: Coordinate with TASK-071 (both touch `MessagesPage.tsx`); do
TASK-071's MessagesPage step first or last, not at the same time.

## Desired outcome

Three self-contained pieces that are currently embedded in larger files each
live in their own file. Behavior is unchanged.

## Context

- `packages/web/src/pages/MessagesPage.tsx`: `ThreadView` (line ~62, ~215
  lines) is a full component inside the page file.
- `packages/web/src/components/shell/AppShell.tsx`: `ApiDocsModal` (line ~385,
  ~55 lines) is defined at the bottom of the shell.
- `packages/daemon/src/routes/coverage.ts`: the `GET /api/coverage/viewshed`
  handler (line ~254, ~140 lines) contains the whole viewshed calculation
  inside the route.

## Scope

### Included

- `pages/messages/ThreadView.tsx` (or `components/messages/`), imported by
  MessagesPage.
- `components/shell/ApiDocsModal.tsx`, imported by AppShell.
- `coverage/viewshed.ts` in the daemon holding the calculation as a function;
  the route only parses input, calls it and replies. Unit tests for the
  calculation with mocked elevations.

### Excluded

- Changes to message threading, the API docs content, or viewshed math,
  caching and rate-limit back-off.

## Plan

Three independent commits, one per extraction; run tests after each.

## Acceptance criteria

- [ ] `ThreadView` and `ApiDocsModal` are in their own files.
- [ ] The viewshed route handler is under ~40 lines; the calculation has unit
      tests.
- [ ] Manual check: message threads, replies, delete conversation, the API
      docs modal and terrain coverage on the map work as before.
- [ ] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

## Validation requirements

CI commands; manual checks recorded in the handoff.

## Risks and assumptions

- The viewshed handler uses module-level caches in `coverage.ts`; the new
  module must share them, not duplicate them.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.
