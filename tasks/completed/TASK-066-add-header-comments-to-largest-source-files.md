# TASK-066: Add responsibility header comments to the largest source files

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (hackathon-readiness documentation review)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: None
Related ADRs: None
Dependencies: TASK-062 (shares terminology)

## Desired outcome

Opening any large file, a reader learns in a few lines what it owns, what it
deliberately does not, and where related logic lives.

## Context

The codebase has no TODO/FIXME markers and almost no file-level comments.
Largest files by line count with their comment situation:

| File | Lines | Comment lines |
|---|---|---|
| `packages/web/src/pages/MapPage.tsx` | 1346 | 104 |
| `packages/web/src/pages/NodesPage.tsx` | 861 | 52 |
| `packages/daemon/src/device/device-manager.ts` | 804 | 85 |
| `packages/web/src/pages/MessagesPage.tsx` | 742 | 12 |
| `packages/daemon/src/routes/websocket.ts` | 585 | 31 |
| `packages/daemon/src/mqtt/gateway.ts` | 462 | 15 |
| `packages/web/src/pages/NodeDetailPanel.tsx` | 450 | 3 |
| `packages/daemon/src/routes/coverage.ts` | 417 | 105 |
| `packages/web/src/pages/NodeOverridesPage.tsx` | 402 | 1 |
| `packages/daemon/src/db/migrations.ts` | 360 | 19 |
| `packages/web/src/components/shell/AppShell.tsx` | 345 | 0 |
| `packages/daemon/src/mqtt/inbound-handling.ts` | 319 | 0 |
| `packages/web/src/components/shell/DeviceMenu.tsx` | 307 | 0 |
| `packages/daemon/src/mqtt/publishing.ts` | 267 | 1 |

## Scope

### Included

- A 3–8 line header comment on each file above: purpose, key collaborators,
  non-obvious invariants (e.g. migration ordering rules, WS event fan-out,
  re-encryption in `publishing.ts`).
- `device-manager.ts`: a short packet-lifecycle comment (serial → handlers →
  DB → WS/MQTT).
- `migrations.ts`: how to add a migration safely.

### Excluded

- Any code change, renames, or refactors; inline comments beyond the header
  unless needed to explain a genuinely non-obvious block.
- Comments restating what code obviously does.

## Plan

Read each file; write header; run `pnpm format:check` and `pnpm lint`.

## Acceptance criteria

- [x] Every listed file has an accurate header comment.
- [x] No functional diff (comments only).
- [x] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

## Validation requirements

`git diff` shows only comment lines; CI commands pass.

## Risks and assumptions

- Written before rebasing onto upstream TASK-047–055 (2026-12-16). Re-verify
  the findings above against current `main` before implementing.
- `AppShell.tsx`, `DeviceMenu.tsx`, `device-manager.ts`, and
  `websocket.ts` changed upstream; recompute the size table first.

Inaccurate comments are worse than none — reviewer must spot-check claims
against the code.

## Blocker

None.

## Implementation handoff

Task: TASK-066
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Added 3–5 line responsibility headers to all 14 listed files, preserving all
pre-existing bytes, including the existing gateway comment.

- `packages/web/src/pages/MapPage.tsx`: Coordinates map markers, coverage overlays, traceroutes and proposal editing.
- `packages/web/src/pages/NodesPage.tsx`: Presents the sortable mesh/MQTT node list and its expandable details.
- `packages/daemon/src/device/device-manager.ts`: Coordinates serial connections, reconnects, radio state and device commands.
- `packages/web/src/pages/MessagesPage.tsx`: Owns conversation selection, thread rendering and message composition.
- `packages/daemon/src/routes/websocket.ts`: Owns /ws connections, initial snapshots and client-command dispatch.
- `packages/daemon/src/mqtt/gateway.ts`: Coordinates MQTT transport, attached-device state and self announcements.
- `packages/web/src/pages/NodeDetailPanel.tsx`: Renders node details and the embedded conversation for NodesPage.
- `packages/daemon/src/routes/coverage.ts`: Serves elevation and viewshed routes with memory and database terrain caches.
- `packages/web/src/pages/NodeOverridesPage.tsx`: Edits display-only node aliases, coordinates and notes through node-overrides REST.
- `packages/daemon/src/db/migrations.ts`: Owns the ordered PGlite schema migrations used by runMigrations.
- `packages/web/src/components/shell/AppShell.tsx`: Composes pages and shell menus from AppState and owns navigation/filter state.
- `packages/daemon/src/mqtt/inbound-handling.ts`: Decodes inbound MQTT protobuf/JSON traffic and updates observed node data.
- `packages/web/src/components/shell/DeviceMenu.tsx`: Renders device status, connect/disconnect actions and tab-specific filters.
- `packages/daemon/src/mqtt/publishing.ts`: Builds outbound MQTT envelopes and self announcements for MqttGateway.

### Validation performed

- Recomputed the following pre-edit sizes with `wc -l`:

| File | Lines |
| --- | ---: |
| `packages/web/src/pages/MapPage.tsx` | 1380 |
| `packages/web/src/pages/NodesPage.tsx` | 843 |
| `packages/daemon/src/device/device-manager.ts` | 1269 |
| `packages/web/src/pages/MessagesPage.tsx` | 753 |
| `packages/daemon/src/routes/websocket.ts` | 586 |
| `packages/daemon/src/mqtt/gateway.ts` | 462 |
| `packages/web/src/pages/NodeDetailPanel.tsx` | 450 |
| `packages/daemon/src/routes/coverage.ts` | 417 |
| `packages/web/src/pages/NodeOverridesPage.tsx` | 407 |
| `packages/daemon/src/db/migrations.ts` | 360 |
| `packages/web/src/components/shell/AppShell.tsx` | 434 |
| `packages/daemon/src/mqtt/inbound-handling.ts` | 319 |
| `packages/web/src/components/shell/DeviceMenu.tsx` | 320 |
| `packages/daemon/src/mqtt/publishing.ts` | 267 |

- Verified byte-for-byte that each source file consists solely of its added
  comment followed by the unchanged original contents.
- Read source implementations and checked header collaborators against imports
  and callers.
- `pnpm format:check` and `pnpm lint` both failed before execution with
  ERR_PNPM_STORE_DIR_OPEN_OPERATION_LOCK (read-only package-manager store).
- Build and tests not run; orchestrator must run all four CI commands.

**Orchestrator validation (Claude, outside the sandbox):** `git diff -U0 --
packages` has 0 removed lines and every added line is a comment line.
`pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` all exit 0 (shared 31,
web 149, daemon 364 passed). Spot-checked claims against code: migration version =
index + 1 inside one `db.transaction` (`migrations.ts`); `packet:raw` only to
subscribed sockets (`websocket.ts`); `viaMqtt` skipped and encrypted payloads kept
(`publishing.ts`); DeviceMenu `fetch`es `/api/devices/*`; coverage batching, 429
back-off and 4/3 effective Earth radius; `buildMergedNodes`/`formatRelativeTime`
(NodesPage); messages-store imports (NodeDetailPanel); `foremanClient` `mqtt:toggle`
(AppShell). All accurate.

### Acceptance criteria evidence

- All listed files have 3–5 line headers describing ownership and collaborators.
- Source changes contain only added comment lines; no code or formatting changed.
- CI-pass criterion remains unchecked because validation could not execute.

### Assumptions and deviations

- Kept the task in in-progress as explicitly instructed; no git write commands.
- Used current branch contents, where TASK-062 is in review, rather than switching
  to main. Reused its “Follow a packet” terminology.
- All listed files exist. The size ranking is no longer comprehensive:
  analytics/messages.tsx (447), DebugPage.tsx (446), and debug/checks.ts (428)
  outrank smaller listed files. Tests also rank higher, including
  device-manager.test.ts (1423) and device-manager-debug.test.ts (923).
  No files were substituted or added to scope.

### Unresolved risks

- Formatting, lint, build and tests require orchestrator validation because pnpm
  cannot acquire its store lock in this sandbox.
- Independent reviewer should spot-check header accuracy before acceptance.

### Documentation updated

- Responsibility headers in the 14 source files listed above.
- This implementation handoff; no architecture or behavior changes.


## Review

Not reviewed.