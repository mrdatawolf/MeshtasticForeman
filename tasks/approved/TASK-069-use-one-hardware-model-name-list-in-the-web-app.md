# TASK-069: Use one hardware-model name list in the web app

Owner role: Implementer
Assigned agent:
Proposed by: Claude (large-file review)
Proposed date: 2026-12-17
Approved by: Patrick
Approved date: 2026-12-17
Related contracts: None
Related ADRs: None
Dependencies: None. Do before TASK-071 and TASK-074 (all touch NodesPage /
NodeDetailPanel / MessagesPage) to avoid merge conflicts.

## Desired outcome

Every place in the web app that shows a radio's hardware model shows the same
name for it, from one shared lookup.

## Context

The hardware-model ID→name table is defined three times, and the copies differ:

| File | Table size | Fallback |
|---|---|---|
| `packages/web/src/pages/NodesPage.tsx` (`HW_MODEL`, `hwModel()`, `fetchHwModelsFromApi()`) | ~134 lines | `/api/hw-models` (daemon `hw-models.ts`, synced from upstream protobufs) |
| `packages/web/src/pages/NodeDetailPanel.tsx` (`HW_MODEL`) | ~30 lines | `#<id>` |
| `packages/web/src/components/map/NodePopups.tsx` (`HW_MODEL`) | ~16 lines | `#<id>` |

Result: the map popup and node detail panel show `#43`-style IDs for radios the
Nodes page names correctly.

## Scope

### Included

- New module `packages/web/src/lib/hwModels.ts` holding the table (NodesPage's
  version), the `/api/hw-models` fetch-once fallback, and a single name lookup.
- NodesPage, NodeDetailPanel and NodePopups use it; their local tables are
  removed.
- Unit tests for the lookup (known ID, ID only known to the API map, unknown ID,
  null).

### Excluded

- Changes to the daemon `/api/hw-models` endpoint or its sync.
- Any visual change other than names now resolving consistently.

## Plan

1. Move the NodesPage table, `formatHwModelName`, `fetchHwModelsFromApi` and
   `hwModel` into `lib/hwModels.ts`; export them.
2. Provide a small hook (e.g. `useHwModelNames()`) so components that don't
   already load the API map can get it.
3. Replace the three local tables; keep NodesPage's sort-by-model behavior.
4. Add tests; run CI commands.

## Acceptance criteria

- [ ] Only one hardware-model table exists in `packages/web/src`.
- [ ] Nodes page, node detail panel and map popups show the same name for the
      same model, including models only known through `/api/hw-models`.
- [ ] Unknown models still show a readable fallback.
- [ ] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

## Validation requirements

`grep -rn "HW_MODEL" packages/web/src` shows only the shared module. New
lookup tests pass. Manual check: a node with an uncommon model shows the same
name on the Nodes page, its detail panel and its map popup.

## Risks and assumptions

- Assumes NodesPage's table is the most complete and correct copy; the
  implementer should confirm the smaller copies have no entries it lacks.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.
