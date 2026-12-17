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

- [x] Every route registered under `packages/daemon/src/routes` appears in `API_PROMISES.md`.
- [x] Documented shapes match the handler/schema.
- [x] `pnpm docs:build` succeeds.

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

Task: TASK-059
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Added 15 endpoint sections and table-of-contents links to API_PROMISES.md, covering health/readiness, conversation deletion, region presets, proposal CRUD, terrain/coverage and packet-log JSON/CSV. Documented observable proposal behavior, including ignored create-time visibility, without inventing additional operations.

### Validation performed

Recursively script-extracted literal `app.get/post/put/patch/delete` registrations and checked `app.route({...})` forms (none present), including debug.ts and analytics subdirectories. Compared exact method/path pairs with level-three endpoint headings. `/ws` is counted separately as WebSocket. Python was used because `rg` is unavailable. Script: `/tmp/task059-check.py` (session-local).

Before:

```text
Registered: 44; REST: 43; WebSocket: 1 (/ws); route-object forms: 0
Missing REST method/path headings: 15
DELETE /api/coverage/viewshed
DELETE /api/devices/:id/messages/:nodeId
DELETE /api/proposals/:id
GET /api/analytics/packet-log
GET /api/analytics/packet-log.csv
GET /api/coverage/viewshed
GET /api/elevation
GET /api/elevation-cache/export
GET /api/health
GET /api/proposals
GET /api/ready
GET /api/region-presets
PATCH /api/proposals/:id
POST /api/elevation-cache/import
POST /api/proposals
```

After:

```text
Registered: 44; REST: 43; WebSocket: 1 (/ws); route-object forms: 0
Missing REST method/path headings: 0
```

Manually checked new shapes against route-local Zod schemas, routes/schemas.ts, packet row mapping, deleteConversation implementation, region-presets.json, and health handler. Read CONTRACT-007 and CONTRACT-010. No runtime code changed.

**Orchestrator check (Claude):** an independent extraction (grep of
`app.get|post|put|patch|delete("…")` under `packages/daemon/src/routes`) found 44
registrations; every REST one has a heading in `API_PROMISES.md`, and only
`GET /ws` (the WebSocket, documented in its own section) is unmatched. The
`packet-log` section was spot-checked against `routes/analytics/packets.ts`
(limit 1..5000 default 500, offset ≤5000, `portnum` filter, CSV columns) and
matches. `pnpm docs:build` succeeded.

Follow-ups from Codex's notes, confirmed by the orchestrator:

- `POST /api/elevation-cache/import` executes the request body as SQL with no
  validation on an unauthenticated API bound to `0.0.0.0`. Proposed as
  **TASK-068**.
- `API_PROMISES.md` documents `GET /api/devices/:id`, but no such route is
  registered (only `DELETE /api/devices/:id`); the section has been there since
  the initial scaffold. Not removed here (outside this task's "missing routes"
  scope); a small doc-correction follow-up for the human to decide on.

### Acceptance criteria evidence

- All 43 registered REST method/path pairs now have endpoint headings; debug routes included.
- Added request and response shapes derived from schemas and handlers, including defaults, bounds, nullability and explicit error responses.
- `pnpm docs:build` deliberately not run: orchestrator explicitly reserved it to avoid concurrent build collisions. Its checkbox remains unchecked.

### Assumptions and deviations

Task already assigned in-progress; left lifecycle location unchanged as instructed. Proposal handlers are sufficiently clear to document observed CRUD behavior. Current extraction found health/readiness headings missing despite the earlier task note. No GET proposal-by-ID or GET conversation route was invented.

### Unresolved risks

Docs build remains for orchestrator validation. Existing viewshed cache ignores antenna height/radial count; SQL import executes supplied statements and does not invalidate memory cache. These behaviors are documented, not changed. Existing documentation for routes already covered was outside this missing-endpoints task (for example, the document lists GET /api/devices/:id although no corresponding registration was extracted).

### Documentation updated

API_PROMISES.md and this task's implementation handoff only. docs/api/index.md includes the API reference automatically.


## Review

Not reviewed.


