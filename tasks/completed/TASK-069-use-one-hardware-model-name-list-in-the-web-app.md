# TASK-069: Use one hardware-model name list in the web app

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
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

- [x] Only one hardware-model table exists in `packages/web/src`.
- [x] Nodes page, node detail panel and map popups show the same name for the
      same model, including models only known through `/api/hw-models`.
- [x] Unknown models still show a readable fallback.
- [x] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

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

Task: TASK-069 — Use one hardware-model name list in the web app
Implementer: openai-coder (Codex CLI)
Date: 2026-12-17

### Changes made

Moved all 130 NodesPage entries, formatting, lookup and cached API fetch to
`lib/hwModels.ts`. Added `useHwModelNames` and used it in NodesPage, NodeDetailPanel,
MeshPopup and MqttPopup. NodesPage still sorts and renders with the same lookup.

### Validation performed

Used Node 22.22.3 and pnpm 11.21.0. The sandbox blocked the default store write.
`pnpm install --frozen-lockfile --store-dir /tmp/069store --ignore-scripts --fetch-retries=0` succeeded.

- `pnpm --filter @foreman/web exec vitest run src/lib/hwModels.test.ts` passed all 4 tests.
- `grep -rn HW_MODEL packages/web/src` found only the definition and lookup in hwModels.ts.
- `pnpm format:check` failed only on NodeDetailPanel.tsx. Ran
  `pnpm exec prettier --write packages/web/src/pages/NodeDetailPanel.tsx` and the recheck passed.
- `pnpm lint` passed with 5 warnings and 0 errors.
- `pnpm build` passed with a Vite chunk size warning.
- `pnpm test` passed all 578 tests (31 shared, 159 web, 388 daemon).
- In packages/web, `pnpm exec vitest run smoke069.test.tsx` passed 1 temporary
  jsdom render test. Removed the temporary file after verification.
- A diff against the original NodesPage table matched all entries. `git diff --check` passed.

### Acceptance criteria evidence

All four rendered views showed “New Radio V2” for API-only ID 500 with one
mocked request to /api/hw-models. Unit tests covered local precedence, API
formatting, unknown ID #501, null and UNSET (both display —).

### Assumptions and deviations

NodesPage wins as requested. Neither smaller table contained any additional IDs.
The panel and popups now display formatted names. The task stays in approved/
as instructed. The render check used jsdom in place of a manual live-node check.

Every correction below applies to NodeDetailPanel.tsx. Entries marked “both”
also apply to NodePopups.tsx.

- 8: `T_ECHO` → `TLORA_V1_1P3` (both)
- 10: `RAK4631` → `HELTEC_V2_1` (both)
- 13: `LILYGO_TBEAM_S3_CORE` → `RAK11200` (both)
- 15: `NANO_G1` → `TLORA_V2_1_1P8`
- 64: `TRACKER_T1000_E` → `RADIOMASTER_900_BANDIT_NANO` (both)
- 66: `WIO_E5` → `HELTEC_VISION_MASTER_T190` (both)
- 69: `RAK11310` → `HELTEC_MESH_NODE_T114`
- 70: `RAKWIRELESS_RAK4631` → `SENSECAP_INDICATOR`
- 71: `STATION_G2` → `TRACKER_T1000_E`
- 89: `TLORA_C6` → `THINKNODE_M1`
- 93: `PICOMPUTER_S3` → `RESERVED_FRIED_CHICKEN`
- 94: `HELTEC_HT62` → `HELTEC_MESH_POCKET`
- 95: `HELTEC_WIRELESS_PAPER_V3` → `SEEED_SOLAR_NODE` (both)
- 100: `TLORA_T3S3` → `SEEED_WIO_TRACKER_L1_EINK`
- 101: `NANO_G2_ULTRA` → `MUZI_R1_NEO`
- 105: `HELTEC_V3_PLUS` → `WISMESH_TAG`
- 110: `TBEAM_S3_CORE_V2` → `HELTEC_V4`
### Unresolved risks

Live hardware and daemon responses were not exercised. A failed API request
still leaves the cached fallback map empty until reload.

### Documentation updated

Updated this task handoff and acceptance checklist in place.

**Orchestrator validation (Claude, main session, Node v26.14.0):** reviewed
the diff against the task scope; `pnpm format:check` pass; web lint 0 errors,
5 warnings (same as main); web build pass; web tests 151 passed, 8 failed, all
in `lastSeenFilter.test.ts` and failing identically on `main` under Node 26
(unrelated). Committed by the orchestrator, since Codex's sandbox cannot
write git metadata. Manual check across the Nodes page, detail panel and map
popups is still for the human.

## Review

Not reviewed.
