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

- [ ] No section claims tooling or tests don't exist.
- [ ] Every command listed runs successfully on a clean checkout.
- [ ] The pre-PR checklist matches `ci.yml` steps.

## Validation requirements

Run every documented command once.

## Risks and assumptions

None significant.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.
