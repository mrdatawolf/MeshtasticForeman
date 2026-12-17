# TASK-059: Document the REST endpoints missing from API_PROMISES.md

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (hackathon-readiness documentation review)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: CONTRACT-007, CONTRACT-010
Related ADRs: None
Dependencies: None

## Desired outcome

Every REST route the daemon registers is documented in `API_PROMISES.md`
with method, params/query, and response shape, in the file's existing style.

## Context

Cross-checking registered routes in `packages/daemon/src/routes/**` against
`API_PROMISES.md` found these undocumented:

- `GET /api/health`, `GET /api/ready` (CONTRACT-010 defines semantics)
- `GET/POST… /api/proposals`, `/api/proposals/:id` (`routes/proposals.ts`)
- `GET /api/region-presets`
- `/api/elevation`, `/api/elevation-cache/export`, `/api/elevation-cache/import`
  (`routes/terrain-cache.ts`, `routes/coverage.ts`)
- `/api/coverage/viewshed`
- `/api/analytics/packet-log`, `/api/analytics/packet-log.csv`
- `/api/devices/:id/messages/:nodeId`

WebSocket commands checked: all documented. `docs/api/index.md` includes
`API_PROMISES.md`, so the docs site updates automatically.

## Scope

### Included

- Add a section per missing route, deriving shapes from the Zod schemas in
  `routes/schemas.ts` where present, otherwise from the handler.
- Re-run the route cross-check at the end and paste the result in the handoff.

### Excluded

- Changing any route behavior or adding schemas to routes that lack them.

## Plan

Read each handler; document; re-run the cross-check.

## Acceptance criteria

- [ ] Every route registered under `packages/daemon/src/routes` appears in `API_PROMISES.md`.
- [ ] Documented shapes match the handler/schema.
- [ ] `pnpm docs:build` succeeds.

## Validation requirements

Scripted route-vs-doc cross-check (grep registered paths, grep the doc) shows no gaps.

## Risks and assumptions

- Written before rebasing onto upstream TASK-047–055 (2026-12-16). Re-verify
  the findings above against current `main` before implementing.
- Upstream added a Debug page (CONTRACT-013, `routes/debug.ts`); include
  its routes in the cross-check. `API_PROMISES.md` now already mentions
  health/ready — the missing list may be shorter.

- If any route looks unfinished or internal-only (e.g. `proposals`), note it
  in the handoff instead of guessing its contract — discuss with the human.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.


