# TASK-058: Remove duplicated architecture and roadmap pages on the docs site

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (hackathon-readiness documentation review)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: None
Related ADRs: None
Dependencies: None

## Desired outcome

`docs/guide/architecture.md` and `docs/guide/roadmap.md` cannot drift from
`docs/ARCHITECTURE.md` and `docs/ROADMAP.md`.

## Context

- `docs/guide/architecture.md` is currently byte-identical to
  `docs/ARCHITECTURE.md` — two copies that will drift on the next edit.
- `docs/guide/roadmap.md` (35 lines) is a separate, shorter roadmap than
  `docs/ROADMAP.md` (251 lines, including the maintainability stages now
  fully completed as TASK-001–035).
- Same `@include` pattern as TASK-015 / TASK-056 applies.

## Scope

### Included

- Convert `docs/guide/architecture.md` to an `@include` of `docs/ARCHITECTURE.md`.
- Refresh the short public roadmap page (decided; see Risks).
- Light refresh of `docs/ARCHITECTURE.md`: mention the module split already
  done (`device/*` handlers, `mqtt/*` modules, `db/repositories`, health/ready
  endpoints, retention) so the diagram matches the current tree.

### Excluded

- Rewriting roadmap content or product priorities.

## Plan

1. Include-ify architecture page.
2. Refresh `docs/guide/roadmap.md` and add the canonical pointer.
3. Update ARCHITECTURE.md module list; `pnpm docs:build`.

## Acceptance criteria

- [ ] No architecture prose exists in two files.
- [ ] Public roadmap page is current and points to `docs/ROADMAP.md`.
- [ ] ARCHITECTURE.md names the current daemon modules.
- [ ] `pnpm docs:build` succeeds.

## Validation requirements

`pnpm docs:build`.

## Risks and assumptions

- **Decided (Patrick, 2026-12-16):** keep the short public page
  (`docs/guide/roadmap.md`). Refresh it against `docs/ROADMAP.md`'s "Working
  now" and "Product roadmap" sections, and add a line at its top saying
  `docs/ROADMAP.md` is the detailed/canonical roadmap.
    - c

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.
