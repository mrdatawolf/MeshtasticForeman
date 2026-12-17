# TASK-062: Add a contributor "where to change things" guide

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (hackathon-readiness documentation review)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: None
Related ADRs: None
Dependencies: TASK-060

## Desired outcome

A new contributor can find, in one page, the files to touch for the most
common kinds of change, without reading the whole codebase first.

## Context

The repo has good architecture/contract docs but nothing task-oriented.
Hackathon participants will mostly want to add UI, an endpoint, or a WS
event. The code has the shape for this (repositories, Zod schemas,
`packages/shared` WS types, per-tab analytics modules), but it is undocumented.

## Scope

### Included

New `docs/CONTRIBUTOR_GUIDE.md` (linked from README, CONTRIBUTING, docs
site sidebar) with:

- Repo map: one line per directory under `packages/*/src`.
- Packet flow: serial → `DeviceManager` → `device/*-handler.ts` → DB
  repositories → WS broadcast (`routes/websocket.ts`) / `mqtt/publishing.ts`.
- Recipes (files to touch, in order, plus which test to add):
  - Add a REST/analytics endpoint (`routes/analytics/*`, `routes/schemas.ts`,
    `API_PROMISES.md`, test under `__tests__/routes`).
  - Add a WebSocket command or server event (`packages/shared` types,
    `routes/websocket.ts`, web `ws/` + store).
  - Add a frontend page or analytics tab (`pages/`, shell nav, CSS module).
  - Add a config/env variable (`config.ts`, `.env.example`, setup doc table).
  - Add a DB column/table (`db/migrations.ts`, repository, migration test).
- Each recipe verified against an existing real example in the code.

### Excluded

- Code changes.

## Plan

For each recipe, find the most recent real instance in git history and
document the files it touched.

## Acceptance criteria

- [x] Each recipe cites a real existing example file.
- [x] Linked from README, CONTRIBUTING.md and the docs site.
- [x] `pnpm docs:build` succeeds.

## Validation requirements

Reviewer follows one recipe mentally against the code and confirms paths exist.

## Risks and assumptions

Paths drift as code changes; keep recipes at file/module level, not line numbers.

## Blocker

None.

## Implementation handoff

Task: TASK-062
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Added the contributor guide with a source-directory map, packet flow and five
ordered recipes with existing files, test locations and commit examples. Added
one link each in README, CONTRIBUTING and the Guide sidebar.

### Validation performed

- Verified named source paths with `ls`, including the route test directory.
- Used read-only path-specific git history and commit stats to verify examples.
- Checked handler persistence and the separate MQTT subscription against source.
- `git diff --check` passed.
- `pnpm docs:build` could not run: ERR_PNPM_STORE_DIR_OPEN_OPERATION_LOCK
  (read-only filesystem). The required escalation attempt was rejected with
  "approval request failed"; the orchestrator must run the build.

**Orchestrator check (Claude):** a script extracted every backticked path in
the guide and confirmed each exists (package-relative ones under
`packages/{daemon,web,shared}/src`); all six cited commits exist, and
`git show --stat` confirms they touched the files the guide says. The WebSocket
recipe was followed against `6acbb0a` (shared `ws-protocol.ts` → daemon
`routes/websocket.ts` → web `appState.ts` / `store/messages.ts`, with the cited
tests) and matches. Route registration in `index.ts` (lines 234–237) matches
recipe 1. `pnpm docs:build` succeeded and produced `CONTRIBUTOR_GUIDE.html`.

Minor, left for the human: the page is at the docs root (`/CONTRIBUTOR_GUIDE`),
so the VitePress Guide sidebar (keyed on `/guide/`) is not shown while reading
it. Moving it under `docs/guide/` would need its relative links rewritten.

### Acceptance criteria evidence

- All five recipes cite existing example files and verified commits.
- README and CONTRIBUTING link to the new document; the Guide sidebar uses
  `/CONTRIBUTOR_GUIDE`.
- Build criterion remains unchecked pending orchestrator validation.

### Assumptions and deviations

The map covers immediate source subdirectories; shared source has none.
The latest migration example adds indexes rather than a column/table; the guide
states that distinction. Packet persistence includes direct handler SQL, and
MQTT forwards via a separate subscription, which the guide makes explicit.
Task remains in-progress as instructed; no git writes were performed.

### Unresolved risks

Docs build remains unverified due to the pnpm store lock. Independent review
and human acceptance remain pending. Existing VitePress configuration ignores
dead links; build success alone would not validate source-file links.

### Documentation updated

- docs/CONTRIBUTOR_GUIDE.md
- README.md
- .github/CONTRIBUTING.md
- docs/.vitepress/config.mts
- This implementation handoff.

## Review

Not reviewed.
