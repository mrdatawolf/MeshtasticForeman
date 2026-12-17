# Setup & Configuration

## Prerequisites

- [Node.js](https://nodejs.org) 22.13+
- [pnpm](https://pnpm.io) 11.21.0, as pinned by root `package.json`'s `packageManager` field
- A Meshtastic device connected via USB serial

## Installation

```sh
# 1. Clone the repo
git clone https://github.com/mrdatawolf/MeshtasticForeman.git
cd MeshtasticForeman

# 2. Copy and fill in your environment variables
cp .env.example .env

# 3. Install dependencies
pnpm install
```

## Starting the app

| Script                                     | What it runs                 |
| ------------------------------------------ | ---------------------------- |
| `start-both.ps1` / `start-both.sh`         | Daemon + frontend dev server |
| `start-api.ps1` / `start-api.sh`           | Daemon only                  |
| `start-frontend.ps1` / `start-frontend.sh` | Frontend dev server only     |

In production, the daemon serves the built frontend — run `pnpm build` first, then start only the daemon.

## No device? Start here

You can develop and test most of the project without a Meshtastic radio.

**Tests need no hardware.** `pnpm test` runs the daemon, web, and shared suites with the
radio mocked.

**Run the app with live mesh data from MQTT.** Use these values in `.env`:

```sh
MESHTASTIC_PORT=
ENABLE_MQTT=true
MQTT_BROKER=mqtt.meshtastic.org
MQTT_ROOT=msh/US              # or your region, e.g. msh/US/CA/Humboldt/Eureka
```

With no radio connected, the daemon starts normally and the MQTT gateway only _listens_:
it subscribes to the broker and stores the nodes it hears, but publishes nothing, because
it has no node of its own to announce. Within about a minute, `GET /api/mqtt-nodes`
returns nodes.

What works without a radio:

- The daemon, the REST API and the WebSocket stream
- Nodes heard over MQTT (`GET /api/mqtt-nodes` and the app's MQTT node views)
- `GET /api/health` and `GET /api/ready`

Analytics and message history are recorded from a connected radio, so they stay empty
until one has been connected.

What needs a radio: sending messages, device configuration, traceroutes, and anything
else that talks to the device over serial.

**Leave `MESHTASTIC_PORT` blank rather than guessing.** When it is blank, the daemon only
reconnects devices saved in its database by an earlier run, so a fresh `pglite-data`
connects to nothing. A port that cannot be opened is logged as a failed connection;
the daemon keeps serving requests. Correct the port and reconnect through the app.

**Want to keep your real data separate?** Point `PGLITE_DIR` at an empty folder, for
example `PGLITE_DIR=/tmp/foreman-dev-db`, to start with a clean database.

## Environment variables

Daemon defaults come from [`daemonConfigSchema`](../packages/daemon/src/config.ts); frontend server defaults come from [`vite.config.ts`](../packages/web/vite.config.ts). Defaults apply when omitted. Boolean flags require the exact string `true`. “—” means no different active value in `.env.example`; commented examples do not set values. `<repo-root>` paths resolve to absolute paths.

### Device

| Variable          | Default in code | `.env.example` (where different) | Description                                                                           |
| ----------------- | --------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| `MESHTASTIC_PORT` | `unset`         | `COM7`                           | Serial port; blank or unset reconnects DB-saved devices only, with no auto-detection. |
| `MESHTASTIC_NAME` | `unset`         | —                                | Display name; startup falls back to the port value when omitted.                      |

### API and frontend

| Variable         | Default in code                                | `.env.example` (where different) | Description                                               |
| ---------------- | ---------------------------------------------- | -------------------------------- | --------------------------------------------------------- |
| `GPS_FIX_TIMEOUT_MINUTES` | `30` | — | Positive integer minutes to wait for the first GPS fix. |
| `API_PORT`       | `3750`                                         | —                                | Daemon HTTP port and Vite proxy target port.              |
| `API_HOST`       | `0.0.0.0`                                      | —                                | Daemon bind address.                                      |
| `API_URI`        | `http://localhost`                             | —                                | Vite proxy base URI; API_PORT is appended.                |
| `FRONTEND_HOST`  | `0.0.0.0`                                      | —                                | Vite dev server bind address.                             |
| `FRONTEND_PORT`  | `5173`                                         | `3173`                           | Vite dev server port.                                     |
| `VITE_MAP_STYLE` | `https://tiles.openfreemap.org/styles/liberty` | —                                | MapLibre style JSON URL, read by frontend map components. |

### MQTT

| Variable      | Default in code | `.env.example` (where different) | Description                                                                                                                                  |
| ------------- | --------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `MQTT_BROKER` | `unset`         | `mqtt.meshtastic.org`            | Non-empty broker configures the gateway; absent or blank creates no gateway.                                                                 |
| `MQTT_PORT`   | `1883`          | —                                | Broker port.                                                                                                                                 |
| `MQTT_USER`   | `meshdev`       | —                                | Broker username.                                                                                                                             |
| `MQTT_PASS`   | `large4cats`    | —                                | Broker password.                                                                                                                             |
| `MQTT_ROOT`   | `msh/US`        | `msh/US/CA/Humboldt/Eureka`      | Root topic prefix.                                                                                                                           |
| `ENABLE_MQTT` | `false`         | —                                | Auto-starts a configured gateway only when exactly true; otherwise use the runtime mqtt:toggle WebSocket command. No broker means no effect. |

### Bot

| Variable      | Default in code | `.env.example` (where different) | Description                                        |
| ------------- | --------------- | -------------------------------- | -------------------------------------------------- |
| `BOT_ENABLED` | `false`         | —                                | Enable bot command replies only when exactly true. |

### Retention

| Variable                                | Default in code | `.env.example` (where different) | Description                                      |
| --------------------------------------- | --------------- | -------------------------------- | ------------------------------------------------ |
| `RETENTION_ENABLED`                     | `false`         | —                                | Enable retention pruning only when exactly true. |
| `RETENTION_SWEEP_INTERVAL_HOURS`        | `24`            | —                                | Hours between retention sweeps.                  |
| `RETENTION_PACKETS_MAX_ROWS_PER_DEVICE` | `100000`        | —                                | Packet row limit per device.                     |
| `RETENTION_TELEMETRY_WINDOW_DAYS`       | `365`           | —                                | Telemetry retention window in days.              |
| `RETENTION_CACHE_WINDOW_DAYS`           | `180`           | —                                | Cache retention window in days.                  |

### Coverage

| Variable            | Default in code                                | `.env.example` (where different) | Description                   |
| ------------------- | ---------------------------------------------- | -------------------------------- | ----------------------------- |
| `ELEVATION_API_URL` | `https://api.open-elevation.com/api/v1/lookup` | —                                | Elevation lookup service URL. |

### Storage

| Variable     | Default in code                 | `.env.example` (where different) | Description                                                            |
| ------------ | ------------------------------- | -------------------------------- | ---------------------------------------------------------------------- |
| `PGLITE_DIR` | `<repo-root>/pglite-data`       | —                                | Absolute default database directory, independent of working directory. |
| `WEB_DIST`   | `<repo-root>/packages/web/dist` | —                                | Absolute default built frontend directory; override for packaging.     |

## Hiding old nodes

The **Last seen** control in the header limits the app to nodes heard recently. Choose **Week**,
**Month**, **Quarter**, **Year**, or **All**. It starts on **Week**, and each browser remembers its
own choice. The count beside it, such as `6 / 12 nodes`, shows how many nodes are shown out of all
known nodes, after any MQTT region scope. Hidden nodes are not deleted.

- A node's age comes from whichever is more recent, its mesh or its MQTT last-heard time.
- Nodes with no last-heard time appear only under **All**.
- The connected radio's own node always appears.
- A hidden node comes back as soon as it is heard again, with no reload.

The filter applies to Nodes, Map, the **+ New** picker on Messages, and the per-node charts and lists
on Analytics. Existing conversations stay in Messages with their names, whatever their age. Activity,
Logs, Overrides, and Device Config are not filtered. The traceroute **Age** control on Map and the
range buttons on Analytics work separately.

## Checking a radio's firmware version

**Settings > Device Config** shows the selected radio's firmware version at the top of the page,
even before its config has arrived. If you have several radios, choose one in the bar above it.

- A connected radio shows **Firmware version** and the version it reported.
- A radio that is not connected shows **Firmware version (last reported)**, the version saved from
  its last connection. It may be out of date if the radio was updated or swapped since then.
- **Not reported yet** means the app has no version for that radio. It appears once the radio
  connects and finishes sending its config.

## Troubleshooting a radio

Open **Settings > Debug** when the app says a radio is connected but nothing is happening. The page
lists what is wrong in plain language, with a likely cause, a next step, and a tool button where a
tool can help. It works from another machine on your network and at phone width. **Copy results**
gives you the report as text for sharing.

The app also tells you when a radio stops answering. The device menu shows **Not Responding** next
to the port, in place of **Connected**, and the GPS menu says so too. Both link to this page. The
message clears by itself as soon as the radio sends anything. Reconnecting will not fix a hung
radio, so start with the steps below.

| Tool              | What it does                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Rerun checks      | Runs the checks again. It changes nothing.                                                                             |
| Re-request config | Asks the radio for its config again.                                                                                   |
| Disconnect serial | Releases the port after you confirm. The daemon then stays off the radio until you reconnect it or restart the daemon. |
| Reconnect serial  | Connects again without restarting the daemon.                                                                          |
| Raw serial probe  | After you confirm, drops the connection for up to about 30 seconds and tests the radio directly, then reconnects.      |

If a radio stops answering, a red **Not responding** button with its name appears in the header on
every page. Select it to open the Debug page.

**Radio responding** is the check to read first. It fails when the radio sends nothing for 25
seconds after a config request, and stays failed until the radio sends something. A radio that is quiet with nothing to answer is fine.

If it fails, run the raw serial probe:

| Result                                 | What to do                                                             |
| -------------------------------------- | ---------------------------------------------------------------------- |
| The radio is healthy                   | The radio is fine, so check the daemon's connection to it.             |
| The radio answered, but did not finish | The link or firmware is unreliable. Retry, then power-cycle the radio. |
| The radio did not answer               | Power-cycle the radio, including its battery if it has one.            |
| The port could not be opened           | Check whether another program is holding the port.                     |

No software tool here can clear a hung radio, because that needs a power cycle. After **Disconnect
serial** the port is free for outside tools, such as `meshtastic --port <port> --info`, and a radio
that is still responding can be restarted with `meshtastic --port <port> --reboot`.

## Installers

Pre-built installers for Windows and Linux are available on the [Releases](../../releases) page.

### GPS failure alerts

An amber “GPS no fix: _radio name_” header button opens Debug when an enabled GPS misses its first-fix deadline (30 minutes by default), or stops reporting fixes for three broadcast intervals (45 minutes with the firmware default). The GPS menu explains the failure. A new real fix clears it. Disabled and not-present GPS modes never alert. Not responding takes precedence for the same radio. Tracking works without MQTT and restarts on connection.
