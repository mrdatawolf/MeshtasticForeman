# Hackathon candidates to discuss

These are inputs for the group to discuss and choose from, not assignments or an approved backlog. Snapshot: 2026-12-16. Existing proposals still require approval; discuss scope before implementing behavior changes.

Sizes are rough: **S** = focused correction or investigation, **M** = bounded change across collaborators, **L** = design plus broader integration. **Device needed** includes final hardware validation; “No” allows fixtures or local checks. Paths below are repository-relative and identify existing starting points, not an exhaustive change list.

## Developer experience

### Device-less sample data

Starting without a radio works, but message history and analytics remain empty. A disposable sample dataset or fake-device mode could let contributors exercise these screens without collecting live traffic.

- Likely files: `packages/daemon/src/db/migrations.ts`, `packages/daemon/src/index.ts`, `docs/SETUP.md`.
- Size: **M**. Device needed: **No**.
- Source: TASK-063 handoff and orchestrator-confirmed absence of fake-device/seed-data mode.

### Recheck Linux worker startup

Issue #46 reports a Node 20 failure loading pglite.thread.ts. Node 22.13+ is now required and completed TASK-046 removed a worker module-resolution failure, so this is likely already resolved or superseded; reproduce on a supported Linux runtime before proposing another fix.

- Likely files: `packages/daemon/src/db/pglite.thread.ts`, `packages/daemon/src/db/__tests__/open.test.ts`, `docs/SETUP.md`.
- Size: **S**. Device needed: **No**.
- Source: GitHub issue #46 (open as of 2026-12-16 per gh), completed TASK-046 and TASK-060 handoff.

## UI/UX

### Split a large page along existing responsibilities

MapPage.tsx has 1,383 lines, NodesPage.tsx 846, and MessagesPage.tsx 757 (wc -l, 2026-12-16). Choose one focused extraction that makes a behavior easier to test while preserving its UI; size alone is not a reason to rewrite all three.

- Likely files: `packages/web/src/pages/MapPage.tsx`, `packages/web/src/pages/NodesPage.tsx`, `packages/web/src/pages/MessagesPage.tsx`.
- Size: **M**. Device needed: **No**.
- Source: TASK-066 handoff and current wc -l measurements.

### Improve node-list organization

The product roadmap still identifies node-list organization and presentation as an improvement area. Discuss a concrete browsing problem first, then select a small interaction to improve and compare with the current sortable list.

- Likely files: `packages/web/src/pages/NodesPage.tsx`, `packages/web/src/pages/NodeDetailPanel.tsx`.
- Size: **M**. Device needed: **No**.
- Source: docs/ROADMAP.md Product roadmap; docs/guide/roadmap.md; TASK-066 handoff.

### Report GPS failures

The GPS proposal describes missing failure alerts and fix tracking that depends on MQTT. It needs real-radio evidence to distinguish real GPS fixes from manual or stale positions before choosing reliable timeout behavior.

- Likely files: `packages/daemon/src/device/device-manager.ts`, `packages/daemon/src/config.ts`, `packages/web/src/pages/DebugPage.tsx`.
- Size: **L**. Device needed: **Yes**.
- Source: Already proposed as TASK-055.

## Daemon/data

### Keep the API available during radio startup

The startup proposal describes radio connection delaying API availability and shutdown races during startup. Discuss the existing proposal and readiness contract before changing startup ordering.

- Likely files: `packages/daemon/src/index.ts`, `packages/daemon/src/device/device-manager.ts`.
- Size: **M**. Device needed: **Yes**.
- Source: Already proposed as TASK-054; TASK-063 follow-up.

### Survive an invalid serial port

TASK-063 observed an invalid port producing a fatal unopened-port close error. Handling that initial failure should leave the API available without weakening the existing response to failures on an established connection.

- Likely files: `packages/daemon/src/device/device-manager.ts`, `docs/SETUP.md`.
- Size: **M**. Device needed: **Yes**.
- Source: Already proposed as TASK-067; TASK-063 handoff (hardware needed for connected-device regression check).

### Remove request-supplied SQL execution

The elevation cache import endpoint executes SQL supplied in the HTTP body on the unauthenticated API. This security fix awaits approval: the human must choose removal or validated row import before implementation.

- Likely files: `packages/daemon/src/routes/terrain-cache.ts`, `API_PROMISES.md`.
- Size: **M**. Device needed: **No**.
- Source: Already proposed as TASK-068; TASK-059 handoff.

## MQTT

### Explore message delivery confirmation

The product roadmap proposes using MQTT as a back-channel for receipt confirmation. Start by agreeing what counts as received and how the UI should represent it, then scope a small end-to-end experiment.

- Likely files: `packages/daemon/src/mqtt/inbound-handling.ts`, `packages/daemon/src/mqtt/publishing.ts`, `packages/web/src/pages/MessagesPage.tsx`.
- Size: **L**. Device needed: **Yes**.
- Source: docs/ROADMAP.md Product roadmap; docs/guide/roadmap.md.

## Docs

### Reconcile the nonexistent device GET route

API_PROMISES.md documents GET /api/devices/:id, but the route inventory found no registration. Confirm the intended contract with the maintainer and correct the documentation or separately scope implementation.

- Likely files: `API_PROMISES.md`, `packages/daemon/src/routes/devices.ts`.
- Size: **S**. Device needed: **No**.
- Source: TASK-059 orchestrator-confirmed follow-up.

### Restore navigation and API links on the docs site

The root-level contributor guide does not match the /guide/ sidebar key, and included documents contain ../API_PROMISES.md links that are dead on the site. Choose a link/navigation approach that works in both repository Markdown and rendered pages, then check the built destinations because ignoreDeadLinks currently permits broken links.

- Likely files: `docs/.vitepress/config.mts`, `docs/CONTRIBUTOR_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/guide/architecture.md`, `docs/api/index.md`.
- Size: **M**. Device needed: **No**.
- Source: TASK-058 and TASK-062 handoffs; orchestrator-confirmed site follow-ups.

Source task records are under `tasks/review/` (TASK-056–064 and TASK-066), `tasks/proposed/` (TASK-054, TASK-055, TASK-067, TASK-068), and `tasks/completed/` (TASK-046). [Issue #46](https://github.com/mrdatawolf/MeshtasticForeman/issues/46) still needs supported-runtime verification; this list does not assert that it is closed.
