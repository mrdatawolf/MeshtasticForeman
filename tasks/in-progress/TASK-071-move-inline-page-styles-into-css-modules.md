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

- [ ] None of the five pages defines a `styles: Record<string, React.CSSProperties>`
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

Not started.

## Review

Not reviewed.
