# TASK-071: Move inline page styles into CSS modules

Owner role: Implementer
Assigned agent: Claude (main session)
Proposed by: Claude (large-file review)
Proposed date: 2026-12-17
Approved by: Patrick
Approved date: 2026-12-17
Related contracts: None
Related ADRs: None
Dependencies: After TASK-069 (shares NodesPage). Coordinate with TASK-074
(shares MessagesPage).

## Desired outcome

Every page styles itself the same way, with a `.module.css` file, so styling is
in CSS and the component files contain only behavior and markup. The app looks
exactly the same.

## Context

Most of the web app uses CSS modules (`MapPage.module.css`,
`DebugPage.module.css`, `components/*/*.module.css`). Five pages instead keep a
`const styles: Record<string, React.CSSProperties>` object at the bottom of the
file:

| File | Inline style lines | Other inline styles |
|---|---|---|
| `pages/MessagesPage.tsx` | 233 | 6 style functions (`bubbleStyle`, `bubbleWrapStyle`, `newBtnStyle`, `pickerRowStyle`, `convoRowStyle`, `sendBtnStyle`) |
| `pages/IntroModal.tsx` | 121 | |
| `pages/NodesPage.tsx` | 96 | 19 `style={{…}}` uses |
| `pages/ActivityPage.tsx` | 94 | |
| `pages/LogsPage.tsx` | 29 | |

## Scope

### Included

- A `.module.css` for each of the five pages, replacing its `styles` object.
- Style functions become class names toggled by state (e.g. `outgoing`,
  `active`, `disabled`).
- Static `style={{…}}` uses move to classes; values that are truly dynamic
  (computed colors, sizes) may stay inline.

### Excluded

- Any visual change, redesign or theme change.
- Pages already on CSS modules.

## Plan

One page per commit, smallest first (LogsPage → ActivityPage → NodesPage →
IntroModal → MessagesPage). Compare before/after screenshots of each page,
including hover, selected, disabled and dark-theme states.

## Acceptance criteria

- [x] None of the five pages defines a `styles: Record<string, React.CSSProperties>`
      object or style functions.
- [ ] Each page looks the same before and after, in all its states.
- [ ] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

## Validation requirements

Before/after screenshots per page in the handoff. Existing page tests pass.

## Risks and assumptions

- CSS specificity can differ from inline styles (inline always wins). Watch
  for rules that were silently overriding shared CSS.

## Blocker

None.

## Implementation handoff

Task: TASK-071
Implementer: Claude (main session)
Date: 2026-12-17
Branch: `task-071-css-modules`

### Changes made

New CSS modules next to each page; the `styles` objects are gone.

| Page | Lines before → after | Still inline (computed per row) |
|---|---|---|
| `LogsPage.tsx` | 144 → 112 | tag colour, level colour |
| `ActivityPage.tsx` | 294 → 193 | stat title colour, bar width/colour, source colour |
| `NodesPage.tsx` | 665 → 502 | section header colour |
| `IntroModal.tsx` | 286 → 122 | none |
| `MessagesPage.tsx` | 757 → 480 | none |

- Style objects were converted to CSS by a script (camelCase → kebab-case,
  bare numbers → `px` except unitless properties), so values are unchanged.
- Static `style={{…}}` uses became named classes. Where a page spread a base
  style and overrode parts of it, the override is now a modifier class placed
  after its base in the CSS file, so it still wins.
- MessagesPage: the six style functions now return class names
  (`bubbleClass`, `sendBtnClass`, …). Bubble modifiers are ordered outgoing →
  reply → relayed, matching the old priority (relayed colours win, then
  reply's border, then outgoing).
- IntroModal's `stepStyles`/`cardStyles` became `step*`/`card*` classes.

`textContrast.test.ts` (two changes, both forced by colours moving files):

- `REVIEWED_OPACITY`: four already-reviewed entries now name the
  `.module.css` file instead of the `.tsx` (same values: 0.75, 0.4, 0.7, 0.15).
- The TS/TSX audit's "found enough colours" floor drops from 80 to 15; only
  23 colours remain in TS/TSX. The CSS audit, which now sees the moved
  colours, still passes and still requires more than 200.

### Validation performed

- Checked for global CSS that could beat the new classes where inline styles
  used to win: only a `*` reset (index.html) and one recharts class exist, so
  none can.
- `prettier --check`: pass. Web lint: 0 errors, 4 warnings (pre-existing, not
  in these files). Type check and web build: pass.
- Web tests: 165 passed, 8 failed, all in `lastSeenFilter.test.ts`, which
  fails the same on `main` under Node v26.14.0 (unrelated). `NodesPage.test.tsx`
  and the contrast audit pass.

**Not done: before/after screenshots.** No browser in this session. Needs a
visual check of all five pages, including hover-free states: selected node
row, sort arrows, collapsed sections, MQTT sub-row, sent/received/relayed/reply
bubbles, disabled Send, open "+ New" picker, active conversation, paused
activity/logs, and the intro modal.

### Assumptions and deviations

- Style functions kept their role but return class names, rather than being
  inlined at call sites; this keeps the state → look mapping in one place.

### Unresolved risks

- Visual check outstanding (above).

### Documentation updated

- None needed; no docs describe these pages' styling.

## Review

Not reviewed.
