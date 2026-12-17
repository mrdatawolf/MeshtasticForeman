# Task Board

Task plan files move through the directories below. Their directory is the
authoritative status; do not add a redundant status field to task files.

See [Task Lifecycle](../docs/workflow/lifecycle.md) for transition authority and
[the task template](../docs/templates/task.md) for the task format.

```text
proposed -> approved -> in-progress -> review -> completed
```

Browse the lifecycle directories for the current board:

- [proposed/](proposed/): plans awaiting human approval.
- [approved/](approved/): approved tasks ready for assignment.
- [in-progress/](in-progress/): work assigned to an implementer.
- [review/](review/): implementation and handoff ready for review and acceptance.
- [completed/](completed/): work accepted by the human.

## Proposing a task

Copy the [task template](../docs/templates/task.md) into `tasks/proposed/` and
name it `TASK-NNN-short-description.md`. Describe the desired outcome, scope,
acceptance criteria, and validation requirements, and link any related contracts
or ADRs. A proposal does not authorize implementation; follow the lifecycle's
human approval and assignment steps before starting work.

For the next free number, inspect task filenames across **all lifecycle
directories**, take the highest numeric `TASK-NNN` identifier, and add 1.
Keep at least three digits with leading zeros. Existing letter-suffixed subtasks
share their numeric identifier. Recheck before creating the file to avoid
collisions with concurrent proposals. Keep the identifier and filename stable
when moving the task between directories.

## Related contracts

See [Behavioral Contracts](../docs/contracts/README.md) for contract conventions
and the [contracts directory](../docs/contracts/) for the contract files. Read
each contract's `Status:` line for its current approval state and consult the
task's related-contract references for applicable behavior.
