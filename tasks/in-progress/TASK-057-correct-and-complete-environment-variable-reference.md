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

- [ ] Every key in `daemonConfigSchema` plus `API_URI`, `FRONTEND_HOST`,
      `FRONTEND_PORT`, `VITE_MAP_STYLE` appears in the table.
- [ ] Every listed default matches the code.
- [ ] MQTT enable/configure semantics are described correctly.
- [ ] `.env.example` no longer mentions auto-detect.
- [ ] `.env.example`, docs, and `start-frontend.*` fallbacks use `3750` for
      `API_PORT`; no remaining `3172` references outside git history.
- [ ] CONTRACT-003 item 4 reflects the new decision.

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

Not started.

## Review

Not reviewed.

