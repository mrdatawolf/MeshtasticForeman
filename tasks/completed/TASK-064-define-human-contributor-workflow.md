# TASK-064: Define the human contributor workflow in CONTRIBUTING.md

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

Human contributors (hackathon participants, outside PRs) know whether and
how the task/contract/ADR lifecycle applies to them.

## Context

`CLAUDE.md`, `AGENTS.md`, `docs/AI_DEVELOPMENT_SYSTEM.md`, and
`docs/workflow/*` describe a strict process written for AI agents
(implementation requires a task in `tasks/approved/`, only the human
approves, etc.). `.github/CONTRIBUTING.md` says only "fork, branch, PR" and
never mentions `tasks/`. A newcomer reading both will not know which applies.

## Scope

### Included

- Add a "How this repo is run" section to CONTRIBUTING.md stating the decided
  rule (see Risks), and where AI-agent rules live.
- Add a short (1–2 line) orientation note at the top of both `CLAUDE.md`
  and `AGENTS.md` pointing human contributors to CONTRIBUTING.md (approved by
  Patrick, 2026-12-16). Do not change any other CLAUDE.md content.
- Mention the `.github/PULL_REQUEST_TEMPLATE.md` and issue templates.

### Excluded

- Changing the agent lifecycle.

## Plan

Write the decided rule into CONTRIBUTING.md and add the orientation pointer.

## Acceptance criteria

- [ ] CONTRIBUTING.md states clearly whether humans need a task file.
- [ ] No contradiction between CONTRIBUTING.md and AGENTS.md.

## Validation requirements

Manual read of both files together.

## Risks and assumptions

- **Decided (Patrick, 2026-12-16):** for now, human contributors open
  issues and PRs; they do not need task files. The task/contract/ADR
  lifecycle governs AI-agent work and the maintainer may create task files
  for human PRs at their discretion. State "for now" so it can be revisited.
  c

## Blocker

None.

## Implementation handoff

Task: TASK-064
Implementer: Codex (implementer)
Date: 2026-12-16

### Changes made

- Added "How this repo is run" to `.github/CONTRIBUTING.md`, stating the decided human workflow, AI-agent lifecycle scope, maintainer discretion, and links to agent rules and contribution templates.
- Added a one-line human contributor orientation note near the top of `CLAUDE.md` and `AGENTS.md`. Preserved all existing CLAUDE.md content, including its first line.

### Validation performed

- Manually read CONTRIBUTING.md and AGENTS.md together: the human workflow and AI-agent requirements are consistent.
- Reviewed the documentation diff and verified LF line endings in all four edited files.
- Ran `npx prettier --check .github/CONTRIBUTING.md`: exited 1 because npm could not resolve registry.npmjs.org (`EAI_AGAIN`). The escalated retry was rejected with "approval request failed"; formatting validation remains unverified.

### Acceptance criteria evidence

- CONTRIBUTING.md explicitly says human contributors do not need task files for now.
- The lifecycle is explicitly scoped to AI-agent work, with human orientation links in both agent handbooks.

### Assumptions and deviations

- Applied the decided rule as written; no additional policy assumptions.
- Left this task in `tasks/in-progress/` and changed only this handoff section, as directly instructed. No Git write commands were run.

### Unresolved risks

- The requested Prettier check could not complete due to registry access failure and the rejected escalation. Independent review and human acceptance remain pending.

### Documentation updated

- `.github/CONTRIBUTING.md`, `CLAUDE.md`, `AGENTS.md`, and this implementation handoff.

## Review

Reviewer: Claude (Opus 5.5), 2026-12-16

- Diff is limited to the three in-scope files plus this handoff; CLAUDE.md
  content otherwise unchanged, first line preserved.
- CONTRIBUTING.md states the decided rule ("for now", no task files for
  humans, maintainer discretion) and links agent rules, PR and issue templates.
- No contradiction between CONTRIBUTING.md and AGENTS.md.
- Prettier gap in the handoff is not a blocker: CI's `format:check` does not
  cover Markdown files (root and package scripts only target configs and
  `src/**`).

Findings: none. Recommend acceptance.

