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

- [x] No architecture prose exists in two files.
- [x] Public roadmap page is current and points to `docs/ROADMAP.md`.
- [x] ARCHITECTURE.md names the current daemon modules.
- [x] `pnpm docs:build` succeeds.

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

Task: TASK-058
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

- Replaced the byte-identical architecture guide with the canonical include.
- Added a light daemon module inventory and health/readiness and retention diagram entries.
- Refreshed the short public roadmap from canonical Working now and Product roadmap sections and added a canonical link.

### Validation performed

- `cmp` confirmed both architecture files were identical before editing.
- Inspected actual daemon source directories and health/retention wiring.
- Python assertions verified the exact architecture include, roadmap link target, and that every public roadmap checkbox line occurs in the canonical source.
- Scoped `git diff --check` passed after removing a trailing blank line.
- `pnpm docs:build` deliberately not run, per orchestrator instructions to avoid concurrent builds.

### Acceptance criteria evidence

- Architecture guide now contains only the include directive.
- Public roadmap includes first-run setup and canonical terrain, topology, and telemetry ideas.
- Architecture names existing device handlers, MQTT modules, database repositories, health routes, and retention.
- Docs build criterion remains unchecked pending orchestrator validation.

### Assumptions and deviations

- Kept the short roadmap as explicitly decided; no priorities were added.
- Left task in its assigned in-progress directory as instructed.

### Unresolved risks

- **Orchestrator (Claude):** `pnpm docs:build` succeeded; the built
  `guide/architecture.html` contains "Daemon modules" and `guide/roadmap.html`
  contains the canonical-roadmap pointer. The orchestrator's check found gaps in
  the module list (`debug/`, `radio-state.ts`, `raw-probe.ts`, several routes),
  which Codex fixed (see "Changes after orchestrator check"). The roadmap page's
  longer-term items were checked against `docs/ROADMAP.md` lines 208–240 and
  match it.
- Pre-existing (not a regression; the old guide copy had the same link): the architecture API contract link uses `../API_PROMISES.md`; its resolution from the included guide route should be checked during docs review.

### Documentation updated

- `docs/ARCHITECTURE.md`
- `docs/guide/architecture.md`
- `docs/guide/roadmap.md`
- This task's acceptance evidence and implementation handoff.

### Changes after orchestrator check

- Completed the daemon inventory with debug diagnostics, radio state/probing,
  route areas, hardware models, payload decoding, and terrain cache scripts.
- Clarified that the retention sweep lives in `db/repositories/retention.ts`.
- Verified the source tree with `ls` and read source headers/exports; scoped
  `git diff --check` passed. No docs build run, as instructed.
- Only architecture documentation and this handoff changed; no new deviations
  or risks. Rendered docs validation remains with the orchestrator.

## Review

Not reviewed.
