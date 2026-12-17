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

Not started.

## Review

Not reviewed.

