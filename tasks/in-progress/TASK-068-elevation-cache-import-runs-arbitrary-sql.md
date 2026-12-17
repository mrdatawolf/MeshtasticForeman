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

- [ ] A request to the import path whose body contains a non-insert statement
      leaves the database unchanged (test).
- [ ] With option B, a body produced by the export endpoint still imports
      correctly (test).
- [ ] `API_PROMISES.md` matches the new behavior.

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

Not started.

## Review

Not reviewed.
