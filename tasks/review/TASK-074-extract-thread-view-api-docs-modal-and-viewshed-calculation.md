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

- [x] `ThreadView` and `ApiDocsModal` are in their own files.
- [x] The viewshed route handler is under ~40 lines; the calculation has unit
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

Task: TASK-074
Implementer: Claude (main session)
Date: 2026-12-17
Branch: `task-074-extract-pieces` (two commits: web, then daemon)

### Changes made

Web:

- `pages/messages/ThreadView.tsx` (255 lines) and `ThreadView.module.css`: the
  conversation view, its `bubbleWrapClass`/`bubbleClass`/`sendBtnClass`
  functions and the CSS rules only it uses, in their original order (bubble
  modifiers still follow their base). `.empty` is used by both views, so it
  is in both stylesheets.
- `pages/messages/messageFormat.ts`: `nodeName` and `formatTime`, used by both.
- `MessagesPage.tsx`: 480 → 224 lines.
- `components/shell/ApiDocsModal.tsx` (65 lines) and `ApiDocsModal.module.css`:
  the modal, its markdown element map and its 26 `modal*`/`md*` classes.
  `AppShell.tsx`: 440 → 381 lines; `AppShell.module.css` keeps its 3 classes.
- `styles/textContrast.test.ts`: three file paths updated to where the
  reviewed rules moved (relayed bubble 0.75, reply connector 0.4, `.mdA`
  surface). No values changed.

Daemon:

- `coverage/viewshed.ts` (148 lines): `destinationPoint` and
  `computeViewshed(params, getElevations)`. The lookup is passed in, so the
  module does no I/O and the memory/DB elevation caches stay in
  `routes/coverage.ts`, shared with `/api/elevation` (the task's stated risk).
- `routes/coverage.ts`: the viewshed GET handler goes from ~120 to 25 lines.
  Cache read/write became `readCachedViewshed`/`saveViewshed`, sharing
  `viewshedKey` with the DELETE route. 502 on elevation failure unchanged.
- `coverage/viewshed.test.ts` (7 tests): north displacement, sample layout,
  closed ring and echoed properties, radio horizon on flat ground (2 m →
  6 km sample; 20 m → 18 km sample, matching √(2·8,500 km·h)), a ridge beyond
  the horizon, and lookup failure.

### Validation performed

- Prettier check, type checks, both builds: pass. Lint: 0 errors (web's 4
  warnings are pre-existing and elsewhere).
- Daemon tests 419/419 (412 existing unchanged, incl. `coverage.test.ts`,
  + 7 new). Web 165 passed, 8 failed, all in `lastSeenFilter.test.ts`,
  which fails identically on `main` under Node v26.14.0.

**Not done: manual check** of threads, replies, delete conversation, the API
docs modal and terrain coverage. No browser in this session.

### Assumptions and deviations

- `messageFormat.ts` is new: both views need `nodeName`/`formatTime`, so they
  could not stay private to either file.
- ThreadView's and ApiDocsModal's CSS moved with them rather than being
  imported from the parent's stylesheet.

### Unresolved risks

- Manual check outstanding (above).

### Documentation updated

- Header comments on the four new source files.

## Review

Not reviewed.
