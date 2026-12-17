# TASK-060: Bring DEVELOPMENT.md up to date with current tooling

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (hackathon-readiness documentation review)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: None
Related ADRs: None
Dependencies: None

## Desired outcome

`docs/DEVELOPMENT.md` accurately describes how to lint, format, type-check,
and test today, so contributors run the same checks CI runs.

## Context

DEVELOPMENT.md still says "Coding conventions: Not yet formalized … Stage 1
… is where these conventions are meant to become explicit" and "Testing
philosophy: No enforced test suite yet." Both are stale: TASK-001/002
(ESLint, Prettier, shared tsconfig) and TASK-005–011 (Vitest suites for
daemon and web) are complete, and `.github/workflows/ci.yml` runs
`format:check`, `lint`, `build`, `test` on PRs.

## Scope

### Included

- Rewrite "Coding conventions": ESLint flat config (`eslint.config.mjs`),
  Prettier, `tsconfig.base.json`, import ordering rules, `.js` extension
  convention for ESM imports in the daemon (cf. commit 5d098b4 regression).
- Rewrite "Testing philosophy": where tests live (`packages/daemon/src/__tests__`,
  co-located `*.test.ts`, web tests), how to run one package/one file
  (`pnpm --filter @foreman/daemon test`, `vitest run path`), what is mocked
  (device/serial), behavior-over-snapshot preference.
- Add `pnpm format:check` to the command table and a "before opening a PR,
  run …" line matching CI.
- Note that `pnpm build` for the daemon is type-check only (`tsc --noEmit`).

### Excluded

- Adding new tests or lint rules.

## Plan

Read configs and test setup; rewrite the two sections; verify each command runs.

## Acceptance criteria

- [x] No section claims tooling or tests don't exist.
- [x] Every command listed runs successfully on a clean checkout.
- [x] The pre-PR checklist matches `ci.yml` steps.

## Validation requirements

Run every documented command once.

## Risks and assumptions

None significant.

## Blocker

None.

## Implementation handoff

Task: TASK-060
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Updated DEVELOPMENT.md conventions, test guidance, format-check command, build
semantics, and the pre-PR commands in CI order.

### Validation performed

Inspected ESLint, Prettier, TypeScript, package scripts, Vitest configs, CI,
test locations, and commit 5d098b4. Attempted `pnpm format:check`, `pnpm lint`,
and `pnpm test`; all failed before execution with
`ERR_PNPM_STORE_DIR_OPEN_OPERATION_LOCK` (read-only filesystem).

**Orchestrator validation (Claude, outside the sandbox):** in a fresh
`git worktree` of `30d72a5` with this `DEVELOPMENT.md`, all exited 0:
`pnpm install --frozen-lockfile`, `pnpm format:check`, `pnpm lint`,
`pnpm build`, `pnpm test` (shared 31, web 149, daemon 364 passed),
`pnpm --filter @foreman/daemon test`, `pnpm --filter @foreman/web test`, and
`pnpm --filter @foreman/daemon exec vitest run src/db/__tests__/open.test.ts`
(1 file, 9 tests). The pre-PR block matches `ci.yml` lines 24–36 in order.
Not run: `pnpm dev` (long-running), `pnpm format` (rewrites files; `format:check`
passing shows it is a no-op), and `pnpm build:installer` (Electron packaging).
All three were in the table before this task and are unchanged.

### Acceptance criteria evidence

- Stale claims about absent tooling and tests removed by inspection.
- Pre-PR commands match every CI shell step in order, including frozen install.
- Successful clean-checkout command execution remains unverified.

### Assumptions and deviations

Kept the task in-progress as instructed. Did not run setup, formatting writes,
servers, installers, or dependency review commands under the read-only validation
restriction. Deferred `pnpm build` because it includes the prohibited concurrent
docs build.

### Unresolved risks

Orchestrator must run `pnpm format:check`, `pnpm lint`, `pnpm build`, `pnpm test`,
`pnpm --filter @foreman/daemon test`, `pnpm --filter @foreman/web test`, and
`pnpm --filter @foreman/daemon exec vitest run src/db/__tests__/open.test.ts`.
The focused test commands were not attempted after the common pnpm lock failure.
Clean-checkout install and existing setup/dev/format/installer/outdated commands
were not executed under this task's restrictions.

### Documentation updated

`docs/DEVELOPMENT.md` and this handoff only.

## Review

Not reviewed.
