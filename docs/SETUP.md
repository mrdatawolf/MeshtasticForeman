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

| Script | What it runs |
|--------|-------------|
| `start-both.ps1` / `start-both.sh` | Daemon + frontend dev server |
| `start-api.ps1` / `start-api.sh` | Daemon only |
| `start-frontend.ps1` / `start-frontend.sh` | Frontend dev server only |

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

With no radio connected, the daemon starts normally and the MQTT gateway only *listens*:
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
connects to nothing. Setting it to a port that does not exist currently crashes the
daemon a few seconds after the failed connect (`FATAL — uncaught exception` /
`Error: Port is not open`). `start-api.sh` restarts it, and it crashes again. This is a
known bug (TASK-067).

**Want to keep your real data separate?** Point `PGLITE_DIR` at an empty folder, for
example `PGLITE_DIR=/tmp/foreman-dev-db`, to start with a clean database.

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MESHTASTIC_PORT` | — | Serial port of the device (`COM7`, `/dev/ttyUSB0`) |
| `MESHTASTIC_NAME` | port value | Display name for the device |
| `API_PORT` | `3172` | Daemon HTTP port |
| `API_HOST` | `0.0.0.0` | Daemon bind address |
| `API_URI` | `http://localhost` | Base URI the frontend uses to reach the daemon |
| `FRONTEND_PORT` | `3173` | Frontend dev server port |
| `FRONTEND_HOST` | `0.0.0.0` | Frontend dev server bind address |
| `MQTT_BROKER` | — | MQTT broker hostname — gateway disabled if unset |
| `MQTT_PORT` | `1883` | MQTT broker port |
| `MQTT_USER` | — | MQTT username |
| `MQTT_PASS` | — | MQTT password |
| `MQTT_ROOT` | — | Root topic prefix (e.g. `msh/US/CA/Humboldt/Eureka`) |
| `PGLITE_DIR` | auto | Override path for the PGlite data directory |
| `VITE_MAP_STYLE` | OpenFreeMap liberty | MapLibre GL style JSON URL |

## Installers

Pre-built installers for Windows and Linux are available on the [Releases](../../releases) page.
