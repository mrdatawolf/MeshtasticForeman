# Development Guide

## Technology stack

* TypeScript throughout, managed as a pnpm workspace (`pnpm-workspace.yaml`).
* `packages/daemon` — Node.js + Fastify backend (serial, MQTT, REST, WebSocket,
  PGlite persistence).
* `packages/web` — React frontend (Vite).
* `packages/shared` — TypeScript types shared between daemon and web.
* `electron-app/` — Electron shell used to package installers via
  `electron-builder`.
* `docs/` — VitePress documentation site (`@foreman/docs`).
* Node.js >= 22.13 (required by the pinned `pnpm@11.21.0`, which uses
  `node:sqlite`), pnpm pinned to `11.21.0` via `packageManager`.

### Version metadata

The root `package.json` is the canonical, single source of truth for the
application version. The private `packages/daemon`, `packages/web`, and
`packages/shared` packages have independent `package.json` versions and are not
required to track the root version. `scripts/sync-version.js` propagates the
root version to `electron-app/package.json` for `electron-builder`.

## Repository layout

```text
packages/daemon   Backend: DeviceManager, MqttGateway, PGlite DB, REST API, WebSocket
packages/web      React frontend: Nodes, Map, Messages, Analytics, Activity, Logs, Config
packages/shared   Shared TypeScript types
electron-app/     Electron main/preload for desktop packaging
scripts/          Build/versioning helpers (bundle-daemon.js, sync-version.js)
docs/             VitePress documentation site + project knowledge (this file, ROADMAP.md, etc.)
tasks/            DbC task board — see tasks/README.md
```

See `docs/ARCHITECTURE.md` for how these pieces fit together at runtime.

## Setup and commands

```sh
cp .env.example .env        # set MESHTASTIC_PORT at minimum
pnpm install
./start-both.sh             # or start-both.ps1 on Windows — daemon + frontend dev server
```

| Command | Purpose |
|---|---|
| `pnpm dev` | Run all packages in parallel dev mode |
| `pnpm build` | Type-check daemon/shared; type-check and build web; build docs |
| `pnpm lint` | Lint all workspace packages |
| `pnpm format` | Format all workspace packages |
| `pnpm format:check` | Check formatting without rewriting files |
| `pnpm test` | Test all workspace packages |
| `pnpm build:installer` | Build web, bundle the daemon, and produce Electron installers |

`start-api.sh`/`start-frontend.sh` (and `.ps1` equivalents) start the daemon or
frontend individually. In production, the daemon serves the built frontend —
run `pnpm build` first, then start only the daemon.

## Continuous integration

The application CI workflow (`.github/workflows/ci.yml`) runs on pull requests
targeting `main`. It installs the pinned pnpm version from the root
`package.json`, then checks formatting, linting, the build, and tests as separate
steps. Before opening a PR, run the same commands in the same order (after
checking out the code and setting up the pinned pnpm and Node.js 22):

```sh
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm build
pnpm test
```

The daemon's `build` script is type-check only (`tsc --noEmit`); it does not
emit JavaScript. The shared package also type-checks only. The web build runs
`tsc --noEmit` followed by Vite, and the docs build runs VitePress.

## Dependency and runtime version review

Dependency and runtime-version drift is reviewed on a fixed quarterly schedule
rather than left to ad hoc discovery.

**Cadence and trigger:** the first business day of each calendar quarter
(January, April, July, October).

**Scope of each review:**

* Run `pnpm outdated` and review direct dependencies (root `package.json` and
  each workspace package) against published security advisories and available
  major-version upgrades. Transitive-only bumps are not the focus of this
  review.
* Check Node.js LTS/support status against the `engines.node` floor in the
  root `package.json` (currently `>=22.13.0`), and update the floor if the
  current minimum has fallen out of support.
* Check pnpm's own release/support status against the version pinned in the
  root `packageManager` field (currently `pnpm@11.21.0`), and update the pin
  if it has fallen out of support.

**Responsible party:** the project maintainer. This repository does not
currently define a team or role roster beyond the maintainer, so no other
role is assigned this responsibility.

**Output of a review:** findings are recorded as an ordinary maintenance task
(see `tasks/README.md` for the task lifecycle) rather than acted on directly;
this review process only identifies what, if anything, needs to change.

Automating a reminder for this cadence (for example, a recurring GitHub issue
template) has been discussed but not decided. It remains an optional future
enhancement for the maintainer to pursue if documentation alone proves
insufficient to keep the cadence on track.

## Coding conventions

The root `eslint.config.mjs` is the shared ESLint flat config. It applies
TypeScript recommended rules, rejects unused imports, and permits unused
variables/arguments prefixed with `_`. Web code also enforces React hook rules
and warns about missing hook dependencies.

Imports are alphabetized case-insensitively within these groups, with blank
lines between groups: builtin, external, internal, parent, sibling, index,
object, type. Keep type-only imports in the final group.

Prettier (`.prettierrc.json`) uses a 100-column print width, two-space indentation,
double quotes, semicolons, and trailing commas. ESLint's Prettier compatibility
config avoids conflicting formatting rules. Use `pnpm format:check` to check
formatting and `pnpm lint` to check lint rules.

Package TypeScript configs extend `tsconfig.base.json`: ES2022 target, strict
checking, ES module interoperability, JSON module resolution, and skipped library
checks. `pnpm build` performs the package type checks.

Use `.js` extensions for relative ESM imports in daemon TypeScript source
(for example, `../logger.js`). The main daemon runs through `tsx`, which resolves
these to TypeScript sources. Worker entry points are a separate loader boundary:
do not assume the same resolution there. Commit `5d098b4` fixed a PGlite worker
startup regression by removing its `../logger.js` dependency and keeping the
worker self-contained; no emitted `logger.js` existed beside `logger.ts`.

### Text colours

Text colours in `packages/web` come from the tokens in
`packages/web/src/styles/tokens.css`. Use a token instead of a hex value for
neutral text. Choose `--text-on-light*` inside the light map popups and
`--text-on-accent` on saturated fills. Status colours (green, red, amber) stay
as literals. `packages/web/src/styles/textContrast.test.ts` runs in `pnpm test`
and fails on a text colour below 4.5:1, or on a new `opacity` below 1 that has
not been reviewed.

## Testing philosophy

Vitest suites run in CI through `pnpm test`. Daemon tests live in
`packages/daemon/src/__tests__/`, subsystem `__tests__` directories (including
`db` and `mqtt`), and co-located `*.test.ts` files. Shared tests are co-located
in `packages/shared/src`; web tests are co-located under `packages/web/src`
(including hooks, WebSocket client, store, utilities, and styles).

Daemon and shared suites use the Node environment; web suites use jsdom.
Daemon files run in separate forks to isolate in-memory PGlite state, with
20-second test and hook timeouts. Device and serial boundaries use mocks so
hardware is not required. Database coverage includes real PGlite and real worker
startup tests. Prefer assertions on observable behavior over large snapshots.

Run these from the repository root:

```sh
pnpm --filter @foreman/daemon test
pnpm --filter @foreman/web test
pnpm --filter @foreman/daemon exec vitest run src/db/__tests__/open.test.ts
```

The last command runs one file; its path is relative to the selected package.

## Security and privacy

* All user-defined configuration (device port, MQTT credentials, ports, map
  style, etc.) is read from the root `.env` file — never hardcode secrets.
* MQTT gateway traffic is re-encrypted with the channel PSK (AES-128-CTR)
  before publishing; do not log decrypted payloads or PSKs.
