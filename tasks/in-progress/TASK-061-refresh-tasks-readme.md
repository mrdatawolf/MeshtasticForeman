# TASK-061: Refresh tasks/README.md to reflect the current board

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

`tasks/README.md` explains the board and current state without stale
point-in-time narrative.

## Context

The README is a 2026-08-24 snapshot: it says TASK-001–035 are "all currently
in `tasks/proposed/`", lists CONTRACT-004–010 as "drafted, Proposed, awaiting
Patrick", and records branch-specific commit hashes and Codex sandbox notes.
TASK-001–053 are now in `completed/`; TASK-054/055 are proposed.

## Scope

### Included

- Keep: lifecycle diagram, pointers to `docs/workflow/lifecycle.md` and
  `docs/templates/task.md`, naming convention, "next free number" guidance.
- Replace the dated "Roadmap decomposition" and "Implementation progress"
  sections. Delete them outright; no archive (decided, see Risks).
- Update the contract table to current statuses (read each contract's
  `Status:` line), or drop it in favor of `docs/contracts/README.md`.

### Excluded

- Changing the lifecycle itself (see TASK-064 for human-contributor process).

## Plan

Read contract statuses; rewrite README.

## Acceptance criteria

- [ ] No statement in the README contradicts the current directory contents.
- [ ] A newcomer can tell how to propose a task and what number to use.

## Validation requirements

Manual read against `ls tasks/*`.

## Risks and assumptions

- **Decided (Patrick, 2026-12-16):** delete the historical narrative; git history preserves it.
  - delete it.  we have what we need in the code and tasks.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.

