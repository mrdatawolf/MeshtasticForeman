# Roadmap

[docs/ROADMAP.md](../ROADMAP.md) is the detailed, canonical roadmap.

## Working now

- [x] Serial connection to Meshtastic devices with automatic reconnect
- [x] MQTT gateway with encrypted packet forwarding and MAP_REPORT publishing
- [x] Device auto-connect from `MESHTASTIC_PORT` on daemon startup
- [x] PGlite persistence using a Windows-compatible worker-thread pattern
- [x] REST API for devices, nodes, overrides, messages, configuration, and MQTT nodes
- [x] WebSocket event stream at `/ws`
- [x] Hardware model name synchronization
- [x] Web frontend for Nodes, Map, Messages, Analytics, Activity, Logs, Overrides, and Device Config
- [x] First-run introduction and setup wizard prompt

## In progress or exploring

- [ ] **Message delivery confirmation** — combine MQTT data with the message
  system to create a back-channel for verifying receipt.
- [ ] **Cross-mesh relay** — when a recipient is out of direct range, use MQTT
  to hand the message off to another relay node that can reach it.
- [ ] **Traceroute visualization** — display traceroute paths on the map.
- [ ] **Ping data** — surface device ping and latency information in the UI.
- [ ] **Node list improvements** — improve organization and presentation of
  node data.
- [ ] **Message system stability** — continue hardening message persistence,
  acknowledgment, retry, and reconnect behavior.
- [ ] **Multi-device MQTT messages** — use private channel keys to decrypt
  messages from other devices through MQTT.
- [ ] **Multiple devices per daemon** — support more than one connected device
  without mixing per-device state.

## Longer-term ideas

- [ ] **Terrain-aware coverage prediction, phase 2** — use locally cached SRTM
  elevation data or a carefully managed elevation provider to calculate
  realistic line-of-sight coverage.
- [ ] **Scalable topology graph** — use a force-directed graph implementation
  that remains readable and responsive on larger meshes.
- [ ] **Long-term telemetry storage** — first measure PGlite retention and query
  performance, then evaluate pruning, rollups, or a time-series database if the
  measured workload requires one.
