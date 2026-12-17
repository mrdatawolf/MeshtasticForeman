# TASK-068: Stop the elevation cache import endpoint from running arbitrary SQL

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (found while verifying TASK-059)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: CONTRACT-007
Related ADRs: None
Dependencies: None

## Desired outcome

No HTTP request can make the daemon run SQL that the request supplies.

## Context

`POST /api/elevation-cache/import` (`packages/daemon/src/routes/terrain-cache.ts`
lines 73–89) takes the request body as text and runs it:

```ts
await db.exec(`BEGIN;\n${sql}\nCOMMIT;`);
```

Nothing checks that the body contains only `elevation_cache` inserts. The API
has no authentication (`API_PROMISES.md`: "Auth: None"), and the daemon binds
`0.0.0.0` by default (`API_HOST`). Anyone who can reach the daemon's port can
therefore run any SQL against the database, for example `DROP TABLE messages`.
At a hackathon on shared Wi-Fi, every attendee can reach every other attendee's
daemon.

Who uses it today:

- The web app does not call it (no reference in `packages/web/src`).
- The `cache:import` script (`src/scripts/import-terrain-cache.ts`) writes to
  the database directly and does not use the endpoint.
- `GET /api/elevation-cache/export` produces the SQL this endpoint expects.

TASK-059 documented the endpoint as it behaves today, including this risk.

## Scope

### Included

One of the following, chosen by the human (see Risks):

- **A. Remove** `POST /api/elevation-cache/import` and its docs, and point
  readers to `pnpm --filter @foreman/daemon cache:import`.
- **B. Parse instead of execute:** accept the exported format (or a JSON row
  list), validate each row (`lat_key`, `lon_key`, numeric `elevation`,
  timestamp `cached_at`), and insert with parameterized queries. Reject
  anything else with `400`.
  - B

Either way: update `API_PROMISES.md` and add a test showing a body containing
a statement such as `DROP TABLE` is not executed.

### Excluded

- Adding authentication to the API in general.
- Changing the export endpoint's format (unless B needs a JSON variant).

## Plan

Decide A or B; implement; add the regression test; update docs.

## Acceptance criteria

- [x] A request to the import path whose body contains a non-insert statement
      leaves the database unchanged (test).
- [x] With option B, a body produced by the export endpoint still imports
      correctly (test).
- [x] `API_PROMISES.md` matches the new behavior.

## Validation requirements

`pnpm test`; manual `curl` of the import path with a malicious body against a
throwaway `PGLITE_DIR`.

## Risks and assumptions

- **Human decision needed:** A (remove) or B (parse). A is smaller and loses
  nothing the app uses today; B keeps a feature someone may use with `curl`.
- Worth doing before the hackathon because of the shared-network exposure.

## Blocker

None.

## Implementation handoff

Task: TASK-068
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Implemented a dedicated export-grammar parser in terrain-cache.ts. Entire input is
validated before database access; fixed parameterized upserts and counts run inside
one transaction. Added route integration coverage and updated API_PROMISES.md.

### Changes after orchestrator check

Removed the 100,000-row cap while retaining the 100 MiB body limit and updated
API_PROMISES.md. Tests now use runMigrations, including migration 013 REAL
elevations. Added a 1,001-row round trip through the real export and import
handlers, checking three INSERT batches and identical ordered rows after importing
into an empty cache. Fixtures include negative keys and varied fractional elevations.
All existing malicious-body cases remain.

### Validation performed

Passed targeted Vitest route tests (2 tests, real migrated in-memory PGlite), daemon tsc --noEmit,
targeted ESLint and Prettier checks. Used binaries directly; package-local
Prettier was unavailable, so used the root binary.

### Acceptance criteria evidence

Real export handler output imports into an empty database with identical rows.
DROP TABLE, SELECT after a valid dump, another table, SQL inside a key literal,
malformed key, nonfinite elevation, and invalid timestamp each return 400 with
unchanged rows. Reimport preserves row counts and merge behavior.

### Assumptions and deviations

Retained existing 100 MiB text parser override for export compatibility; Fastify's
installed default is 1 MiB, but this parser overrides it. No separate row-count cap applies. Keys follow coverage.ts four-decimal format. Comments
are accepted before batches; SQL expressions and alternate SQL syntax are rejected.
Task stays in-progress per orchestrator instruction.

### Unresolved risks

Import still does not invalidate coverage.ts in-memory values.
Out-of-scope local import-terrain-cache.ts still executes the supplied file as SQL.
Remaining orchestrator checks: full pnpm format:check, lint, build, test; manual
curl malicious import against throwaway PGLITE_DIR. No radio was opened; no
hardware check is needed for this route-only change.

### Documentation updated

API_PROMISES.md import section documents parsing, validation, limits, atomic merge,
and rejection behavior.

### Orchestrator validation and correction (Claude)

- `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` all exit 0
  (daemon 368 tests, including both new terrain-cache tests).
- Reviewed the parser: it matches only the exporter's grammar and inserts
  through parameterized queries in one transaction; no request text reaches
  SQL execution. The 100k row cap was removed at the orchestrator's request
  (a large mesh's export can plausibly exceed it).
- **Correction to this task's Context (orchestrator error):** a live `curl`
  against a real daemon returned the SPA `index.html` (200) for
  `POST /api/elevation-cache/import`. `registerTerrainCacheRoutes` has never
  been called. It was added in `5e487f8` and is not in `index.ts`, so neither
  `/api/elevation-cache/import` nor `/api/elevation-cache/export` has ever been
  served. The SQL execution was real in the code but **not reachable** in the
  running daemon. When proposing this task, Claude checked the route file but
  not whether it was registered. All other `register*Routes` functions are
  called; only this one is not.
- So this change is hardening for when or if the routes are wired in, not a
  fix to a live hole. The live-`curl` validation step can't apply until then.

### Human decision needed

1. Should `registerTerrainCacheRoutes` be registered in `index.ts`, making
   export and import live, now that import is safe? Or should it stay unregistered?
2. Either way, `API_PROMISES.md` (from TASK-059) currently documents both
   endpoints as if served. If they stay unregistered, those sections should say
   so or be removed. The orchestrator did not change them pending this
   decision.
3. `docs/HACKATHON.md` describes this as an exposed security issue on the
   unauthenticated API. That overstates it and should be corrected.

## Review

Not reviewed.
