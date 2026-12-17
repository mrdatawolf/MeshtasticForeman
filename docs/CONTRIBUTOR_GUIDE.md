# Where to change things

Pick the recipe closest to your change. Paths below are relative to the repository
root unless a recipe gives a shorter prefix. Start with [setup](SETUP.md), then
follow the existing [coding conventions](DEVELOPMENT.md#coding-conventions) and
[testing guidance](DEVELOPMENT.md#testing-philosophy).

## Repository map

These are the immediate directories under each package's source root. For daemon
file responsibilities, see [Daemon modules](ARCHITECTURE.md#daemon-modules).

| Directory | Start here for |
| --- | --- |
| `packages/daemon/src/__tests__/` | Daemon integration and route tests |
| `packages/daemon/src/activity/` | Activity and console records |
| `packages/daemon/src/db/` | Persistence, migrations, repositories and DB workers |
| `packages/daemon/src/debug/` | Diagnostic checks |
| `packages/daemon/src/device/` | Serial connections and packet handlers |
| `packages/daemon/src/mqtt/` | MQTT transport and packet forwarding |
| `packages/daemon/src/routes/` | REST and WebSocket handlers |
| `packages/daemon/src/scripts/` | Terrain cache utilities |
| `packages/web/src/api/` | Typed REST clients |
| `packages/web/src/assets/` | Bundled images |
| `packages/web/src/components/` | Shell, map and configuration components |
| `packages/web/src/hooks/` | Reusable React hooks |
| `packages/web/src/lib/` | Frontend transformations and helpers |
| `packages/web/src/pages/` | Pages and analytics tabs |
| `packages/web/src/store/` | Message state and reducers |
| `packages/web/src/styles/` | Colour tokens and contrast tests |
| `packages/web/src/ws/` | WebSocket connection client |

`packages/shared/src/` has no subdirectories: shared domain types live in
`types.ts`, WebSocket commands/events in `ws-protocol.ts`, and exports in `index.ts`.

## Follow a packet

Serial events reach `DeviceManager` in
`packages/daemon/src/device/device-manager.ts`, which delegates to handlers such
as `packages/daemon/src/device/raw-packet-handler.ts`. Handlers write to the DB
and use row mappers from `packages/daemon/src/db/repositories/`; some SQL lives
directly in the handlers. Emitted events reach the broadcast function in
`packages/daemon/src/routes/websocket.ts` and then the web client.

MQTT is a separate branch: `packages/daemon/src/mqtt/gateway.ts` subscribes to
mesh packets and delegates outbound work to `packages/daemon/src/mqtt/publishing.ts`.
It does not wait for a WebSocket broadcast or read every packet back from the DB.

## Add a REST or analytics endpoint

Under `packages/daemon/src/`, work in this order:

1. Add the handler to the relevant `routes/analytics/` module, such as
   `routes/analytics/packets.ts`. Register a new analytics module through
   `routes/analytics.ts`; other REST route registration starts in `index.ts`.
2. Reuse request validators from `routes/schemas.ts`; keep endpoint-specific
   Zod schemas beside the handler.
3. Document inputs, response and errors in the root [API contract](../API_PROMISES.md).
4. Add success, invalid-input and empty-result cases to
   `__tests__/routes/analytics.test.ts` (or the corresponding route suite).

Example: commit `b2b5474` updated packet analytics and
`db/repositories/packets.ts`. Commit `da238f8` shows validation changes in
`routes/analytics/packets.ts`, `routes/schemas.ts` and
`__tests__/routes/analytics.test.ts`.

## Add a WebSocket command or server event

1. Define the payload in `packages/shared/src/ws-protocol.ts`; check exports in
   `packages/shared/src/index.ts` and domain types in `packages/shared/src/types.ts`.
2. Handle commands or emit events in `packages/daemon/src/routes/websocket.ts`
   and the responsible device handler.
3. Check transport handling in `packages/web/src/ws/client.ts`, then wire the
   event through `packages/web/src/appState.ts` and, for messages,
   `packages/web/src/store/messages.ts`.
4. Update the [API contract](../API_PROMISES.md). Add protocol tests in
   `packages/shared/src/ws-protocol.test.ts`, daemon behavior tests under
   `packages/daemon/src/__tests__/`, and reducer/client tests beside the web code.

Example: commit `6acbb0a` added `message:send-failed` through the shared protocol,
WebSocket handler, app state and message store. Its tests include
`packages/daemon/src/__tests__/websocket-message-send-failed.test.ts` and
`packages/web/src/store/messages.test.ts`.

## Add a frontend page or analytics tab

Under `packages/web/src/`:

1. Add the page in `pages/` with a CSS module. For an analytics tab, follow
   `pages/analytics/packets.tsx` and `pages/analytics/packets.module.css`.
2. For a page, update `components/shell/types.ts`, `components/shell/AppShell.tsx`
   and `components/shell/MainNavigation.tsx` or `components/shell/SettingsMenu.tsx`.
   For an analytics tab, wire it into `pages/AnalyticsPage.tsx`.
3. Add REST calls in `api/` when needed. Add a co-located component test for the
   visible behavior; `pages/DeviceConfigPage.test.tsx` is an existing example.
   Test extracted transformations in `lib/`.

Example: commit `32626be` added `pages/DebugPage.tsx`,
`pages/DebugPage.module.css`, shell wiring, `api/debug.ts`, and
`lib/debugReport.test.ts`. Commit `b2b5474` shows analytics tab CSS modules.

## Add a configuration variable

1. Add daemon validation, defaults and the typed output in
   `packages/daemon/src/config.ts`, then pass the value to its consumer through
   `packages/daemon/src/index.ts`. Frontend dev-server settings instead live in
   `packages/web/vite.config.ts`.
2. Add a safe example to the root `.env.example`. User values belong in the root `.env`.
3. Update the [environment table](SETUP.md#environment-variables).
4. Add default, valid-value and invalid-value cases in
   `packages/daemon/src/__tests__/config.test.ts`.

Example: commit `51545da` added retention settings in `config.ts`, with consumer
logic in `packages/daemon/src/db/repositories/retention.ts`. Commit `e3c213c`
shows the configuration module, `.env.example` and configuration tests together.

## Add a database column or table

Under `packages/daemon/src/`:

1. Append a migration to `db/migrations.ts`; keep already-applied migrations stable.
2. Update queries and row mapping in the relevant `db/repositories/` module,
   plus handlers that query the affected table directly.
3. Extend `__tests__/db/migrations.test.ts` to verify the resulting schema and
   safe repeated migration runs. Add behavior coverage for the affected repository.

Example: commit `51545da` added retention indexes in `db/migrations.ts`,
`db/repositories/retention.ts`, and tests in `__tests__/db/migrations.test.ts`
and `__tests__/db/retention.test.ts`. This is a recent schema-extension example;
for a column or table, use the same migration sequence and test the new shape.
