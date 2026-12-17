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

- [ ] Each recipe cites a real existing example file.
- [ ] Linked from README, CONTRIBUTING.md and the docs site.
- [ ] `pnpm docs:build` succeeds.

## Validation requirements

Reviewer follows one recipe mentally against the code and confirms paths exist.

## Risks and assumptions

Paths drift as code changes; keep recipes at file/module level, not line numbers.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.
