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

- [x] No statement in the README contradicts the current directory contents.
- [x] A newcomer can tell how to propose a task and what number to use.

## Validation requirements

Manual read against `ls tasks/*`.

## Risks and assumptions

- **Decided (Patrick, 2026-12-16):** delete the historical narrative; git history preserves it.
  - delete it.  we have what we need in the code and tasks.

## Blocker

None.

## Implementation handoff

Task: TASK-061
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Replaced the dated roadmap, implementation, and session narratives with lifecycle
directory links and proposal instructions. Removed the duplicated contract table
in favor of the current contracts README and individual contract status lines.
Numbering guidance uses the highest numeric identifier across all lifecycle
directories plus one, including the numeric portion of letter-suffixed subtasks.

### Validation performed

- Manually compared the README with `ls tasks/*` and `ls docs/contracts`.
- Read every contract's `Status:` line: all 12 existing contracts are Accepted.
- Verified the contracts README remains applicable and all README links resolve.
- Scanned all lifecycle task filenames: highest number was TASK-067.
- Scoped `git diff --check` passed.
- Docs build intentionally left to the orchestrator, per assignment.

### Acceptance criteria evidence

- The README describes existing lifecycle directories without dated task counts,
  locations, or approval claims that contradict their contents.
- Proposal instructions identify the template, destination, filename format,
  numbering rule, and required human approval before implementation.

### Assumptions and deviations

No scope deviations. Kept the task in `in-progress/` as explicitly instructed;
the orchestrator handles lifecycle movement. Deleted historical narrative without
an archive, following Patrick's decision.

### Unresolved risks

None identified within scope. **Orchestrator (Claude):** `pnpm docs:build` succeeded with this
README in the tree; the README was read against `ls tasks/*` and `docs/contracts/`.
Independent review and human acceptance remain pending.

### Documentation updated

- `tasks/README.md`
- This task's acceptance evidence and implementation handoff.

## Review

Not reviewed.

