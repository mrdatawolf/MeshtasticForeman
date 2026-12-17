# TASK-065: Create a hackathon starter task list

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (hackathon-readiness documentation review)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: None
Related ADRs: None
Dependencies: TASK-056 through TASK-064, TASK-066 (harvest their handoffs)

## Desired outcome

The hackathon starts with a shared, evidence-based list of candidate
improvement areas, so the group can decide together what to work on rather
than being handed assignments.

## Context

Decided (Patrick, 2026-12-16): part of the hackathon is deciding what to
improve, so this is *input to that discussion*, not a pre-picked backlog.
Sources: `docs/ROADMAP.md` "Product roadmap", problem points uncovered while
doing TASK-056–057 (e.g. no device-less dev mode, very large page
components, undocumented routes), and anything raised in implementation
handoffs.

## Scope

### Included

- A markdown page (e.g. `docs/HACKATHON.md`, linked from README and
  CONTRIBUTING) listing 8–15 candidate areas, each with: a 2–3 sentence
  problem statement, files likely involved, rough size (S/M/L), and whether
  a device is needed.
- Grouped by theme (developer experience, UI/UX, daemon/data, MQTT, docs)
  and explicitly framed as "candidates to discuss".

### Excluded

- Creating GitHub issues or task files for the items (the group decides).
- Implementing any item.

## Plan

Do this task last, after the other documentation tasks, harvesting their
handoffs for problem points. Review the draft with the human.

## Acceptance criteria

- [ ] Page exists, framed as candidates for discussion.
- [ ] Each item states size and whether hardware is required.
- [ ] Linked from README and CONTRIBUTING.md.
- [ ] Human has reviewed the list.

## Validation requirements

Human review.

## Risks and assumptions

None beyond keeping items factual and traceable to code or docs.

## Blocker

None.

## Implementation handoff

Not started.

## Review

Not reviewed.

