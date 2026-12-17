# TASK-057: Correct and complete the environment variable reference

Owner role: Implementer
Assigned agent: openai-coder (Codex CLI)
Proposed by: Claude (hackathon-readiness documentation review)
Proposed date: 2026-12-16
Approved by: Patrick
Approved date: 2026-12-16
Related contracts: CONTRACT-003
Related ADRs: None
Dependencies: TASK-056 (edits land in the canonical setup file)

## Desired outcome

The environment variable table in the canonical setup doc lists every
variable the daemon and frontend read, with defaults that match the code,
and `.env.example` comments describe actual behavior.

## Context

`packages/daemon/src/config.ts` is the source of truth for daemon variables;
`packages/web/vite.config.ts` reads the frontend ones. Compared with
`docs/SETUP.md`:

- **Defaults wrong:** docs say `API_PORT` = `3172`, `FRONTEND_PORT` = `3173`.
  Code fallbacks are `3750` (daemon and Vite proxy) and `5173` (Vite).
  `3172`/`3173` are the values `.env.example` supplies. CONTRACT-003 §"open
  questions" item 4 explicitly says this is intentional and `.env.example`
  must not be "fixed" to 3750 — so the docs need to describe both.
- **MQTT behavior wrong:** docs say the gateway is "disabled if
  `MQTT_BROKER` unset". Actual (`index.ts` ~L194–215): `MQTT_BROKER` set →
  gateway is *configured*; it only *auto-starts* when `ENABLE_MQTT=true`;
  otherwise it can be toggled at runtime via the `mqtt:toggle` WS command.
- `MQTT_ROOT` documented with no default; code defaults to `msh/US`.
  `MQTT_USER`/`MQTT_PASS` default to the public `meshdev`/`large4cats`.
- **Missing from docs:** `ENABLE_MQTT`, `BOT_ENABLED`, `RETENTION_ENABLED`,
  `RETENTION_SWEEP_INTERVAL_HOURS`, `RETENTION_PACKETS_MAX_ROWS_PER_DEVICE`,
  `RETENTION_TELEMETRY_WINDOW_DAYS`, `RETENTION_CACHE_WINDOW_DAYS`,
  `ELEVATION_API_URL`, `WEB_DIST`.
- **`.env.example`:** says "leave blank for auto-detect" for
  `MESHTASTIC_PORT`, but there is no auto-detection. With it blank the daemon
  only reconnects devices saved in the DB (`index.ts` ~L220–229).
  It is also pre-filled with `COM7`, which `start-api.sh` then warns about on Linux.

## Scope

### Included

- Rewrite the env table: variable, default-in-code, value in `.env.example`
  (where different), description. Group by area (device, API/frontend, MQTT,
  bot, retention, coverage, storage).
- Update `.env.example` `API_PORT` from `3172` to `3750` to match
  CONTRACT-003 (decided; see Risks).
- Update the `start-frontend.sh` fallback `API_PORT="${API_PORT:-3172}"` to
  `3750` so the health-wait polls the port the daemon actually uses when
  `.env` omits `API_PORT` (check `start-frontend.ps1` for the same).
- Amend CONTRACT-003 "open questions" item 4, which currently says
  `.env.example` must *not* be changed to 3750 — record the 2026-12-16
  decision instead.
- Update any doc/README text that names port 3172.
- Remove the "leave blank for auto-detect" comment for `MESHTASTIC_PORT` in
  `.env.example`; keep the `COM7` example value.
- Add a short note near the table pointing to `config.ts` as the source of truth.

### Excluded

- Changing any default in code.
- Changing `FRONTEND_PORT` (CONTRACT-003 covers the daemon only; keep `3173`
  in `.env.example` and document the Vite fallback `5173`).

## Plan

Walk `daemonConfigSchema` and `vite.config.ts` line by line; regenerate the table.

## Acceptance criteria

- [x] Every key in `daemonConfigSchema` plus `API_URI`, `FRONTEND_HOST`,
      `FRONTEND_PORT`, `VITE_MAP_STYLE` appears in the table.
- [x] Every listed default matches the code.
- [x] MQTT enable/configure semantics are described correctly.
- [x] `.env.example` no longer mentions auto-detect.
- [x] `.env.example`, docs, and `start-frontend.*` fallbacks use `3750` for
      `API_PORT`; no remaining `3172` references outside git history.
- [x] CONTRACT-003 item 4 reflects the new decision.

## Validation requirements

Diff the table's variable list against `daemonConfigSchema` keys.

## Risks and assumptions

- **Decided (Patrick, 2026-12-16):** docs and `.env.example` follow
  CONTRACT-003 — `API_PORT` is `3750` everywhere. Existing users' `.env`
  files are untouched and keep working on whatever port they set; the Vite
  proxy reads the same `.env`, so frontend and daemon stay in agreement.
  `electron-app/config.js` already uses 3750.
- **Decided (Patrick, 2026-12-16):** no auto-detection exists, so remove the
  auto-detect comment and keep `MESHTASTIC_PORT=COM7` as the example value.

## Blocker

None.

## Implementation handoff

Task: TASK-057
Implementer: Codex (openai-coder)
Date: 2026-12-16

### Changes made

Rebuilt the canonical SETUP environment reference in seven groups, with code defaults and differing active example values. Corrected the serial-port comment, example API port, shell launcher fallback, and CONTRACT-003 open question 4. PowerShell launches Vite directly and has no API port fallback.

### Validation performed

Read config.ts, index.ts, vite.config.ts and both map style consumers. Checked each table default against these sources and active example assignments. `bash -n start-frontend.sh` passed. Static extraction and set diff produced:

```text
daemonConfigSchema keys:
API_HOST
API_PORT
BOT_ENABLED
ELEVATION_API_URL
ENABLE_MQTT
MESHTASTIC_NAME
MESHTASTIC_PORT
MQTT_BROKER
MQTT_PASS
MQTT_PORT
MQTT_ROOT
MQTT_USER
PGLITE_DIR
RETENTION_CACHE_WINDOW_DAYS
RETENTION_ENABLED
RETENTION_PACKETS_MAX_ROWS_PER_DEVICE
RETENTION_SWEEP_INTERVAL_HOURS
RETENTION_TELEMETRY_WINDOW_DAYS
WEB_DIST

Schema minus table: []
Table minus schema: ['API_URI', 'FRONTEND_HOST', 'FRONTEND_PORT', 'VITE_MAP_STYLE']
Required union minus table: []
```

Whole-repository text search used Python because rg is unavailable, excluding node_modules, .git, build outputs (dist, build, coverage, out, release, dist-daemon, dist-electron, including docs/.vitepress/dist) and tasks/completed. Remaining matches: `.claude/settings.local.json` (local agent settings), `packages/web/src/pages/NodesPage.tsx` (RAK3172 hardware model), and this task's historical context/instructions and handoff. These are deliberately preserved. Changed port references were in SETUP, .env.example, start-frontend.sh, and CONTRACT-003. No other doc/README port references were found.

**Orchestrator check (Claude):** re-read `config.ts` (schema lines 67–79) and
`vite.config.ts` (lines 26–29); every default in the new table matches.
`index.ts` lines 195–212 confirm broker = configured, `ENABLE_MQTT=true` =
auto-start. A repo-wide `3172` search (excluding `node_modules`, `.git`, `dist`,
`tasks/completed`) finds only `RAK3172` in `NodesPage.tsx` (a hardware model, not a
port) and this task file's own description of the change, so the port criterion is
met in intent and ticked. TASK-056, which this task depends on, is in review, not
completed; its canonical `docs/SETUP.md` is already on this branch.

### Acceptance criteria evidence

All 19 schema keys and four frontend extras appear exactly once. Defaults were manually checked against source; MQTT broker presence configures, ENABLE_MQTT auto-starts, matching the no-device example. The example comment no longer claims auto-detect. CONTRACT-003 records Patrick's decision. The port criterion remains unchecked because its literal zero-match requirement has the documented non-port and task-history exceptions; all in-scope port references were corrected.

### Assumptions and deviations

Current code confirms the task's listed defaults and startup semantics. VITE_MAP_STYLE is read in map components, not vite.config.ts. MESHTASTIC_NAME is unset in the schema and falls back to the port at startup. No daemon defaults, FRONTEND_PORT values, root .env, lifecycle location, or git metadata were changed. No application tests were run for documentation and a shell fallback literal; validation was static and shell syntax checking.

### Unresolved risks

Literal removal of every matching digit sequence would alter unrelated hardware metadata and local settings. These are outside scope. The existing no-device section mentions a serial crash, while index.ts now installs a transport error handler; that unrelated claim was not runtime-verified or changed.

### Documentation updated

`docs/SETUP.md`, `.env.example` comments, CONTRACT-003 item 4, and this handoff. The getting-started include remains canonical through SETUP.


## Review

Not reviewed.

