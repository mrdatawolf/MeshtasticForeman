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

- [ ] Every listed file has an accurate header comment.
- [ ] No functional diff (comments only).
- [ ] `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test` pass.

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

Not started.

## Review

Not reviewed.