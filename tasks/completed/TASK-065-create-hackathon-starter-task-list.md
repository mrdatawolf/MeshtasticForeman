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

- [x] Page exists, framed as candidates for discussion.
- [x] Each item states size and whether hardware is required.
- [x] Linked from README and CONTRIBUTING.md.
- [ ] Human has reviewed the list.

## Validation requirements

Human review.

## Risks and assumptions

None beyond keeping items factual and traceable to code or docs.

## Blocker

None.

## Implementation handoff

Task: TASK-065
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Created docs/HACKATHON.md with 11 discussion candidates across all five themes; added one README table row and one CONTRIBUTING link. Existing proposals are identified without creating new tasks or issues.

### Changes after orchestrator check

Corrected the Issue #46 URL to mrdatawolf/MeshtasticForeman and recorded that it is open as of 2026-12-16 per the orchestrator's gh check.

### Validation performed

Read source handoffs, proposals, roadmaps, completed TASK-046 and the worker source. Measured page sizes with wc -l. Python verified every candidate's likely file exists. Manually checked all items have two or three problem sentences, size, hardware requirement and source. Verified both inbound link targets exist. No application behavior changed; application tests and docs build were not run.

**Orchestrator check (Claude):** read the page in full; 11 items, each with
size, device-needed and a source that exists in `tasks/` or the code. Line counts
re-measured (MapPage 1383, NodesPage 846, MessagesPage 757) and match. Issue #46
link corrected to `mrdatawolf/MeshtasticForeman` after `gh issue view 46`.
`pnpm docs:build` succeeded. **Waiting on Patrick:** the "Human has reviewed the
list" criterion and the plan's "review the draft with the human" step.

### Acceptance criteria evidence

Page exists and explicitly invites group choice. All 11 candidates include size and device requirement. README and CONTRIBUTING link to the page. Human review remains unchecked.

### Assumptions and deviations

Left lifecycle location unchanged as instructed. Sizes are discussion estimates; device requirements include final regression validation. Optional sidebar entry omitted. No Git writes or root .env changes.

### Unresolved risks

Human review by Patrick remains required. Live retrieval of GitHub issue #46 failed; its supplied title, supported runtime requirement and completed worker fix support a qualified likely-resolved assessment, not confirmed resolution. Docs build/render validation remains for the orchestrator. Existing site navigation and dead links are candidates, not fixed here.

### Documentation updated

- docs/HACKATHON.md
- README.md
- .github/CONTRIBUTING.md
- This task handoff.

## Review

Not reviewed.

