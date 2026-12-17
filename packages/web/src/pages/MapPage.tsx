// Coordinates map markers, coverage overlays, traceroutes and proposal editing.
// MapCanvas and MapControls provide the map UI; terrainApi fetches terrain data.
// Coverage geometry is shared with coordinateHelpers and coverageMath.
import "maplibre-gl/dist/maplibre-gl.css";
import { formatNodeId as nodeHex, resolveNodeName } from "@foreman/shared";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { type MapRef, Marker, Popup } from "react-map-gl/maplibre";

import { MapCanvas } from "../components/map/MapCanvas.js";
import { MapControls } from "../components/map/MapControls.js";
import {
  channelNameToPreset,
  MAP_STYLE,
  presetRadiusKm,
  TERRAIN_FETCH_RADIUS_KM,
  TERRAIN_MAP_STYLE,
} from "../components/map/mapCoverageConfig.js";
import {
  buildNodeCoverageGeoJson,
  buildPositionMap,
  buildProposalCoverageGeoJson,
  buildTracerouteGeoJson,
  mkFeatureCollection,
  nodeColor,
  nodeHue,
} from "../components/map/mapGeometry.js";
import { cx } from "../components/map/mapStyles.js";
import { MeshPopup, MqttPopup } from "../components/map/NodePopups.js";
import { ProposalControls } from "../components/map/ProposalControls.js";
import { ProposalEditor } from "../components/map/ProposalEditor.js";
import { fetchElevation, fetchViewshed } from "../components/map/terrainApi.js";
import { TraceroutePanel } from "../components/map/TraceroutePanel.js";
import { useTraceroutes } from "../components/map/useTraceroutes.js";
import { useViewsheds } from "../components/map/useViewsheds.js";
import { nodeFillLabelColor, nodeLabelColor } from "../lib/nodeLabelColor.js";

import styles from "./MapPage.module.css";

export { channelNameToPreset } from "../components/map/mapCoverageConfig.js";

import type { NodeInfo, MqttNode, DeviceConfig, CoverageProposal } from "@foreman/shared";
import type { CSSProperties } from "react";

type SelectedNode = { source: "mesh"; node: NodeInfo } | { source: "mqtt"; node: MqttNode };

interface Props {
  /** Nodes to draw, after the last-seen filter. */
  nodes: NodeInfo[];
  mqttNodes: MqttNode[];
  /** Unfiltered, so traceroutes can still place nodes the filter hides. */
  lookupNodes: NodeInfo[];
  lookupMqttNodes: MqttNode[];
  showMesh: boolean;
  setShowMesh: (fn: (v: boolean) => boolean) => void;
  showMqtt: boolean;
  setShowMqtt: (fn: (v: boolean) => boolean) => void;
  deviceId?: string | null;
  deviceConfigs?: Map<string, DeviceConfig>;
  onMessage?: (nodeId: number) => void;
  focusedNodeId?: number | null;
  onClearFocusedNode?: () => void;
  /** Only show coverage for nodes on this modem preset (null = show all). */
  presetFilter?: number | null;
  setPresetFilter?: (v: number | null) => void;
}

export function MapPage({
  nodes,
  mqttNodes,
  lookupNodes,
  lookupMqttNodes,
  showMesh,
  showMqtt,
  deviceId,
  deviceConfigs,
  onMessage,
  focusedNodeId,
  onClearFocusedNode,
  presetFilter = null,
  setPresetFilter,
}: Props) {
  const [selected, setSelected] = useState<SelectedNode | null>(null);
  const [stackedNodes, setStackedNodes] = useState<SelectedNode[]>([]);
  const [mapSearch, setMapSearch] = useState("");
  const [showTraceroutes, setShowTraceroutes] = useState(true);
  const { traceroutes, ageHours, setAgeHours, pendingAction, requestPosition, requestTraceroute } =
    useTraceroutes();
  const [showCoverage, setShowCoverage] = useState(false);
  const [terrainMode, setTerrainMode] = useState(false);
  const [coverageUnion, setCoverageUnion] = useState(true);
  const [coverageExpanded, setCoverageExpanded] = useState(false);
  const [coverageMqtt, setCoverageMqtt] = useState(false);
  const [coverageRadiusKm, setCoverageRadiusKm] = useState(() =>
    presetRadiusKm(deviceConfigs ?? new Map(), deviceId),
  );
  // Re-snap radius to preset when config first arrives (e.g. device connects after page load),
  // but only if the user hasn't manually picked a radius yet.
  const [userPickedRadius, setUserPickedRadius] = useState(false);
  useEffect(() => {
    if (userPickedRadius) return;
    setCoverageRadiusKm(presetRadiusKm(deviceConfigs ?? new Map(), deviceId));
  }, [deviceId, deviceConfigs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Node focused from within the map (popup coverage button). Takes priority over
  // the prop-based focusedNodeId which comes from the Nodes tab.
  const [localFocusedNodeId, setLocalFocusedNodeId] = useState<number | null>(null);
  const requestedFocusNodeId = localFocusedNodeId ?? focusedNodeId ?? null;
  // A node the last-seen filter hides stops being focused, and focus returns if it reappears.
  const effectiveFocusedNodeId =
    requestedFocusNodeId != null &&
    [...nodes, ...mqttNodes].some((n) => n.nodeId === requestedFocusNodeId)
      ? requestedFocusNodeId
      : null;

  // All unique modem presets present in known nodes — used to render preset filter buttons.
  // Unfiltered, so a selected preset's button cannot vanish and leave it impossible to clear.
  const availablePresets = useMemo(() => {
    const seen = new Set<number>();
    const cfg = deviceConfigs?.get(deviceId ?? "");
    const meshPreset = (cfg?.radioConfig as { lora?: { modemPreset?: number } } | undefined)?.lora
      ?.modemPreset;
    if (meshPreset != null) seen.add(meshPreset);
    for (const n of lookupMqttNodes) {
      const p = channelNameToPreset(n.channelName);
      if (p != null) seen.add(p);
    }
    return [...seen].sort((a, b) => a - b);
  }, [lookupMqttNodes, deviceId, deviceConfigs]);

  const mapRef = useRef<MapRef>(null);

  // ── Coverage proposal planning ──────────────────────────────────────────
  const [proposals, setProposals] = useState<CoverageProposal[]>([]);
  const [proposalPlanningMode, setProposalPlanningMode] = useState(false);
  const [showProposals] = useState(true);
  const [proposalsExpanded, setProposalsExpanded] = useState(false);
  const [selectedProposal, setSelectedProposal] = useState<CoverageProposal | null>(null);
  const mapStyle = terrainMode ? TERRAIN_MAP_STYLE : MAP_STYLE;
  const proposalViewshedCache = useRef(new Map<string, GeoJSON.Feature<GeoJSON.Polygon>>());
  const [proposalViewshedStatus, setProposalViewshedStatus] = useState<
    Map<string, "loading" | "ready" | "error">
  >(new Map());

  // When a node is focused (from Nodes tab or map popup): enable terrain coverage and fly to it.
  useEffect(() => {
    if (effectiveFocusedNodeId == null) return;
    setShowCoverage(true);
    setTerrainMode(true);
  }, [effectiveFocusedNodeId]);

  useEffect(() => {
    if (effectiveFocusedNodeId == null) return;
    const node = [...mappableMesh, ...mappableMqtt].find(
      (n) => n.nodeId === effectiveFocusedNodeId,
    );
    if (!node?.longitude || !node?.latitude) return;
    mapRef.current?.flyTo({ center: [node.longitude, node.latitude], zoom: 12, duration: 1200 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveFocusedNodeId]);

  // Clear popup when the relevant source is hidden
  useEffect(() => {
    if (!showMesh && selected?.source === "mesh") {
      setSelected(null);
      setStackedNodes([]);
    }
  }, [showMesh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!showMqtt && selected?.source === "mqtt") {
      setSelected(null);
      setStackedNodes([]);
    }
  }, [showMqtt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clear popup when its node leaves the list, for example under the last-seen filter
  useEffect(() => {
    if (!selected) return;
    const list: Array<{ nodeId: number }> = selected.source === "mesh" ? nodes : mqttNodes;
    if (list.some((n) => n.nodeId === selected.node.nodeId)) return;
    setSelected(null);
    setStackedNodes([]);
  }, [selected, nodes, mqttNodes]);

  // Fetch coverage proposals on mount
  useEffect(() => {
    fetch("/api/proposals")
      .then((r) => r.json())
      .then(setProposals)
      .catch(console.error);
  }, []);

  // Traceroute lines need positions for nodes the last-seen filter hides, so use the lookup lists.
  const posMap = useMemo(
    () => buildPositionMap(lookupNodes, lookupMqttNodes),
    [lookupNodes, lookupMqttNodes],
  );
  const { solidGeoJson, dashedGeoJson } = useMemo(
    () =>
      showTraceroutes
        ? buildTracerouteGeoJson(traceroutes, posMap)
        : { solidGeoJson: mkFeatureCollection([]), dashedGeoJson: mkFeatureCollection([]) },
    [traceroutes, posMap, showTraceroutes],
  );

  // Stable keys — recompute only when the set of GPS-equipped nodes or their positions change.
  // Sorted so ordering differences in the incoming array don't cause spurious cache misses.
  const meshGpsKey = nodes
    .filter((n) => n.latitude != null && n.longitude != null)
    .map((n) => `${n.nodeId}:${n.latitude?.toFixed(4)}:${n.longitude?.toFixed(4)}`)
    .sort()
    .join("|");
  const mqttGpsKey = mqttNodes
    .filter((n) => n.latitude != null && n.longitude != null)
    .map((n) => `${n.nodeId}:${n.latitude?.toFixed(4)}:${n.longitude?.toFixed(4)}`)
    .sort()
    .join("|");

  // Only produce new array references when GPS-relevant data actually changes,
  // preventing the viewshed effect from re-firing on every WebSocket update.

  const mappableMesh = useMemo(
    () => nodes.filter((n) => n.latitude != null && n.longitude != null),
    [meshGpsKey],
  );
  // Exclude any MQTT node whose nodeId is already present in the mesh list —
  // the mesh copy is authoritative and we don't want duplicate markers/coverage.

  const mappableMqtt = useMemo(() => {
    const meshIds = new Set(mappableMesh.map((n) => n.nodeId));
    return mqttNodes.filter(
      (n) => n.latitude != null && n.longitude != null && !meshIds.has(n.nodeId),
    );
  }, [mqttGpsKey, meshGpsKey]);
  const allMappable = [...mappableMesh, ...mappableMqtt];

  // Search filter — matches shortName, longName, or !hex node ID (case-insensitive).
  const filteredMesh = useMemo(() => {
    const q = mapSearch.trim().toLowerCase();
    if (!q) return mappableMesh;
    return mappableMesh.filter(
      (n) =>
        (n.shortName ?? "").toLowerCase().includes(q) ||
        (n.longName ?? "").toLowerCase().includes(q) ||
        nodeHex(n.nodeId).toLowerCase().includes(q),
    );
  }, [mappableMesh, mapSearch]);

  const filteredMqtt = useMemo(() => {
    const q = mapSearch.trim().toLowerCase();
    if (!q) return mappableMqtt;
    return mappableMqtt.filter(
      (n) =>
        (n.shortName ?? "").toLowerCase().includes(q) ||
        (n.longName ?? "").toLowerCase().includes(q) ||
        nodeHex(n.nodeId).toLowerCase().includes(q),
    );
  }, [mappableMqtt, mapSearch]);

  // Count of visible (filtered) nodes at each lat:lon — drives the +N stack badge.
  const colocatedCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of [...filteredMesh, ...filteredMqtt]) {
      const key = `${n.latitude}:${n.longitude}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [filteredMesh, filteredMqtt]);

  // Name of the currently focused node (for display in coverage panel)
  const effectiveFocusedNode =
    effectiveFocusedNodeId != null
      ? allMappable.find((n) => n.nodeId === effectiveFocusedNodeId)
      : undefined;
  const effectiveFocusedNodeName = effectiveFocusedNode
    ? resolveNodeName(effectiveFocusedNode.nodeId, effectiveFocusedNode)
    : null;

  // Terrain viewsheds for live nodes. Placed after mappableMesh/mappableMqtt so they are in scope.
  const { viewshedCache, viewshedStatus, refreshingTerrainNodes, refreshTerrain } = useViewsheds({
    showCoverage,
    terrainMode,
    focusedNodeId: effectiveFocusedNodeId,
    mappableMesh,
    mappableMqtt,
  });

  // Fetch viewsheds for visible proposals whenever terrain mode is active.
  // Uses same concurrency-limited queue pattern as the live node viewshed fetch.
  useEffect(() => {
    if (!showProposals || !terrainMode) return;
    const visibleProposals = proposals.filter(
      (p) => p.visible && !proposalViewshedCache.current.has(p.id),
    );
    if (visibleProposals.length === 0) return;

    let cancelled = false;
    const queue = [...visibleProposals];
    let qi = 0;

    const fetchOne = async (p: CoverageProposal) => {
      const key = p.id;
      setProposalViewshedStatus((prev) => new Map(prev).set(key, "loading"));
      try {
        const geojson = await fetchViewshed(p.lat, p.lon, TERRAIN_FETCH_RADIUS_KM, p.altitudeM);
        if (!cancelled) {
          proposalViewshedCache.current.set(key, geojson);
          setProposalViewshedStatus((prev) => new Map(prev).set(key, "ready"));
        }
      } catch {
        if (!cancelled) setProposalViewshedStatus((prev) => new Map(prev).set(key, "error"));
      }
    };

    const worker = async () => {
      for (;;) {
        if (cancelled) break;
        const idx = qi++;
        if (idx >= queue.length) break;
        await fetchOne(queue[idx]);
      }
    };

    const CONCURRENCY = 3;
    Promise.all(Array.from({ length: CONCURRENCY }, worker));

    return () => {
      cancelled = true;
    };
  }, [showProposals, terrainMode, proposals]);

  // Proposal coverage is always a separate layer from live node coverage.
  // proposalViewshedStatus is in deps so the memo refreshes as terrain data arrives.
  const proposalCoverageGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () =>
      showProposals
        ? buildProposalCoverageGeoJson(proposals, terrainMode, proposalViewshedCache.current)
        : mkFeatureCollection([]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showProposals, terrainMode, proposals, proposalViewshedStatus],
  );

  // Live node coverage. viewshedStatus is in deps so the memo refreshes as terrain data arrives.
  const coverageGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!showCoverage) return mkFeatureCollection([]);
    const cfg = deviceConfigs?.get(deviceId ?? "");
    const meshPreset =
      (cfg?.radioConfig as { lora?: { modemPreset?: number } } | undefined)?.lora?.modemPreset ??
      null;
    return buildNodeCoverageGeoJson({
      mappableMesh,
      mappableMqtt,
      includeMqtt: showMqtt && coverageMqtt,
      focusedNodeId: effectiveFocusedNodeId,
      meshPreset,
      presetFilter,
      coverageRadiusKm,
      terrainMode,
      union: coverageUnion,
      viewsheds: viewshedCache,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    showCoverage,
    terrainMode,
    coverageRadiusKm,
    coverageMqtt,
    coverageUnion,
    effectiveFocusedNodeId,
    mappableMesh,
    mappableMqtt,
    showMqtt,
    presetFilter,
    deviceId,
    deviceConfigs,
    viewshedStatus,
  ]);

  // Falls back to unfiltered nodes: MapCanvas remounts when hasGpsNodes changes, which
  // would reset the view whenever the last-seen filter hides every marker.
  const firstNode =
    allMappable[0] ??
    [...lookupNodes, ...lookupMqttNodes].find((n) => n.latitude != null && n.longitude != null);
  const initialView = {
    longitude: firstNode?.longitude ?? -98.5,
    latitude: firstNode?.latitude ?? 39.5,
    zoom: firstNode ? 10 : 4,
  };

  const handleMeshClick = useCallback(
    (node: NodeInfo, e: { originalEvent: MouseEvent }) => {
      e.originalEvent.stopPropagation();
      setSelected((prev) => {
        if (prev?.source === "mesh" && prev.node.nodeId === node.nodeId) {
          setStackedNodes([]);
          return null;
        }
        return { source: "mesh", node };
      });
      const colocated: SelectedNode[] = [
        ...filteredMesh
          .filter((n) => n.latitude === node.latitude && n.longitude === node.longitude)
          .map((n): SelectedNode => ({ source: "mesh", node: n })),
        ...filteredMqtt
          .filter((n) => n.latitude === node.latitude && n.longitude === node.longitude)
          .map((n): SelectedNode => ({ source: "mqtt", node: n })),
      ];
      setStackedNodes(colocated.length > 1 ? colocated : []);
    },
    [filteredMesh, filteredMqtt],
  );

  const handleMqttClick = useCallback(
    (node: MqttNode, e: { originalEvent: MouseEvent }) => {
      e.originalEvent.stopPropagation();
      setSelected((prev) => {
        if (prev?.source === "mqtt" && prev.node.nodeId === node.nodeId) {
          setStackedNodes([]);
          return null;
        }
        return { source: "mqtt", node };
      });
      const colocated: SelectedNode[] = [
        ...filteredMesh
          .filter((n) => n.latitude === node.latitude && n.longitude === node.longitude)
          .map((n): SelectedNode => ({ source: "mesh", node: n })),
        ...filteredMqtt
          .filter((n) => n.latitude === node.latitude && n.longitude === node.longitude)
          .map((n): SelectedNode => ({ source: "mqtt", node: n })),
      ];
      setStackedNodes(colocated.length > 1 ? colocated : []);
    },
    [filteredMesh, filteredMqtt],
  );

  const selectedLon =
    selected?.source === "mesh"
      ? selected.node.longitude
      : selected?.source === "mqtt"
        ? selected.node.longitude
        : null;
  const selectedLat =
    selected?.source === "mesh"
      ? selected.node.latitude
      : selected?.source === "mqtt"
        ? selected.node.latitude
        : null;

  return (
    <div className={styles.wrap}>
      <MapCanvas
        mapRef={mapRef}
        hasGpsNodes={firstNode != null}
        initialView={initialView}
        mapStyle={mapStyle}
        planningMode={proposalPlanningMode}
        coverageGeoJson={coverageGeoJson}
        proposalCoverageGeoJson={proposalCoverageGeoJson}
        solidGeoJson={solidGeoJson}
        dashedGeoJson={dashedGeoJson}
        onMapClick={(e) => {
          if (proposalPlanningMode) {
            const { lng, lat } = e.lngLat;
            const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
            const name = `Site ${letters[proposals.length % 26]}`;
            // Fetch terrain elevation at click point; default to terrain + 3m antenna height.
            fetchElevation(lat, lng)
              .then((elevationM) => {
                const altitudeM = Math.round((isFinite(elevationM) ? elevationM : 0) + 3);
                return fetch("/api/proposals", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name,
                    lat,
                    lon: lng,
                    altitudeM,
                    modemPreset: 0,
                    notes: null,
                  }),
                }).then((r) => r.json());
              })
              .then((p: CoverageProposal) => setProposals((prev) => [...prev, p]))
              .catch(console.error);
          } else {
            setSelected(null);
            setSelectedProposal(null);
          }
        }}
      >
        {/* Mesh node markers */}
        {showMesh &&
          filteredMesh.map((node) => {
            const isLocal = node.hopsAway === 0;
            const color = nodeColor(node.nodeId);
            const stackCount = colocatedCounts.get(`${node.latitude}:${node.longitude}`) ?? 1;
            const hasStack = stackCount > 1;
            return (
              <Marker
                key={`mesh-${node.nodeId}`}
                longitude={node.longitude!}
                latitude={node.latitude!}
                anchor="center"
                onClick={(e) => handleMeshClick(node, e)}
              >
                <div
                  title={resolveNodeName(node.nodeId, node, { preference: ["longName"] })}
                  className={cx(styles.markerOuter, styles.markerOuterMesh)}
                  style={
                    {
                      "--marker-color": color,
                      "--marker-shadow": `${color}33`,
                    } as CSSProperties
                  }
                >
                  <div
                    className={cx(styles.markerInner, hasStack && styles.markerInnerStacked)}
                    style={
                      {
                        "--marker-bg": isLocal ? color : "#0f172a",
                        "--marker-fg": isLocal
                          ? nodeFillLabelColor(nodeHue(node.nodeId))
                          : nodeLabelColor(nodeHue(node.nodeId)),
                        "--marker-border": `2px solid ${color}`,
                      } as CSSProperties
                    }
                  >
                    {resolveNodeName(node.nodeId, node, {
                      preference: ["shortName"],
                      fallback: nodeHex(node.nodeId).slice(-4),
                    }).slice(0, 4)}
                  </div>
                  {isLocal && <div className={styles.localRing} />}
                  {hasStack && <div className={styles.stackBadge}>+{stackCount}</div>}
                </div>
              </Marker>
            );
          })}

        {/* MQTT node markers — dashed border to distinguish from mesh */}
        {showMqtt &&
          filteredMqtt.map((node) => {
            const color = nodeColor(node.nodeId);
            const stackCount = colocatedCounts.get(`${node.latitude}:${node.longitude}`) ?? 1;
            const hasStack = stackCount > 1;
            return (
              <Marker
                key={`mqtt-${node.nodeId}`}
                longitude={node.longitude!}
                latitude={node.latitude!}
                anchor="center"
                onClick={(e) => handleMqttClick(node, e)}
              >
                <div
                  title={`[MQTT] ${resolveNodeName(node.nodeId, node, { preference: ["longName"] })}`}
                  className={styles.markerOuter}
                >
                  <div
                    className={cx(
                      styles.markerInner,
                      styles.markerInnerMqtt,
                      hasStack && styles.markerInnerStacked,
                    )}
                    style={
                      {
                        "--marker-fg": nodeLabelColor(nodeHue(node.nodeId)),
                        "--marker-border": `2px dashed ${color}`,
                        "--marker-shadow": `${color}22`,
                      } as CSSProperties
                    }
                  >
                    {resolveNodeName(node.nodeId, node, {
                      preference: ["shortName"],
                      fallback: nodeHex(node.nodeId).slice(-4),
                    }).slice(0, 4)}
                  </div>
                  {hasStack && <div className={styles.stackBadge}>+{stackCount}</div>}
                </div>
              </Marker>
            );
          })}

        {/* Coverage proposal markers — amber pin with name label, draggable to reposition */}
        {showProposals &&
          proposals
            .filter((p) => p.visible)
            .map((p) => (
              <Marker
                key={`proposal-${p.id}`}
                longitude={p.lon}
                latitude={p.lat}
                anchor="bottom"
                draggable
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  setSelectedProposal((prev) => (prev?.id === p.id ? null : p));
                  setSelected(null);
                }}
                onDragStart={() => {
                  // Drop cached viewshed immediately so coverage clears while dragging
                  proposalViewshedCache.current.delete(p.id);
                  setProposalViewshedStatus((prev) => {
                    const m = new Map(prev);
                    m.delete(p.id);
                    return m;
                  });
                }}
                onDragEnd={(e) => {
                  const { lng, lat } = e.lngLat;
                  // Fetch terrain elevation at the new position, then PATCH lat/lon/altitude
                  fetchElevation(lat, lng)
                    .then((elevationM) => {
                      const altitudeM = Math.round((isFinite(elevationM) ? elevationM : 0) + 3);
                      return fetch(`/api/proposals/${p.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ lat, lon: lng, altitudeM }),
                      }).then((r) => r.json());
                    })
                    .then((updated: CoverageProposal) => {
                      setProposals((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                      setSelectedProposal((prev) => (prev?.id === updated.id ? updated : prev));
                    })
                    .catch(console.error);
                }}
              >
                <div
                  className={styles.proposalMarker}
                  title={`Proposal: ${p.name} — drag to reposition`}
                >
                  {/* Label on top */}
                  <span className={styles.proposalLabel}>{p.name}</span>
                  {/* Diamond head */}
                  <div className={styles.proposalDiamond} />
                  {/* Pole — bottom is the anchor point */}
                  <div className={styles.proposalPole} />
                </div>
              </Marker>
            ))}

        {/* Proposal popup — edit/delete/copy for a selected proposal */}
        {selectedProposal && (
          <Popup
            longitude={selectedProposal.lon}
            latitude={selectedProposal.lat}
            anchor="top"
            offset={8}
            closeButton={true}
            closeOnClick={false}
            onClose={() => setSelectedProposal(null)}
            // react-map-gl's <Popup> only accepts a `style` prop for its container
            // (no `className`), so this can't move to a CSS module.
            style={{ fontFamily: "monospace" }}
          >
            <ProposalEditor
              proposal={selectedProposal}
              onUpdate={(updated) => {
                fetch(`/api/proposals/${updated.id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: updated.name,
                    altitudeM: updated.altitudeM,
                    modemPreset: updated.modemPreset,
                    notes: updated.notes,
                  }),
                })
                  .then((r) => r.json())
                  .then((p: CoverageProposal) => {
                    setProposals((prev) => prev.map((x) => (x.id === p.id ? p : x)));
                    setSelectedProposal(p);
                    // Invalidate cached viewshed for this proposal (preset/alt changed)
                    proposalViewshedCache.current.delete(p.id);
                    setProposalViewshedStatus((prev) => {
                      const m = new Map(prev);
                      m.delete(p.id);
                      return m;
                    });
                  })
                  .catch(console.error);
              }}
              onDelete={() => {
                fetch(`/api/proposals/${selectedProposal.id}`, { method: "DELETE" })
                  .then(() => {
                    setProposals((prev) => prev.filter((x) => x.id !== selectedProposal.id));
                    proposalViewshedCache.current.delete(selectedProposal.id);
                    setProposalViewshedStatus((prev) => {
                      const m = new Map(prev);
                      m.delete(selectedProposal.id);
                      return m;
                    });
                    setSelectedProposal(null);
                  })
                  .catch(console.error);
              }}
            />
          </Popup>
        )}

        {selected &&
          selectedLon != null &&
          selectedLat != null &&
          (() => {
            // Focus this node's coverage from within the map popup.
            const handleFocusCoverage = () => {
              setLocalFocusedNodeId(selected.node.nodeId);
              setShowCoverage(true);
              setSelected(null);
            };

            // Build a refresh callback only when terrain mode is on and the node
            // has a known position (needed to key the viewshed_cache row).
            const onRefreshTerrain =
              terrainMode &&
              selected.source === "mesh" &&
              selected.node.latitude != null &&
              selected.node.longitude != null
                ? () => refreshTerrain(selected.node)
                : undefined;

            return (
              <Popup
                longitude={selectedLon}
                latitude={selectedLat}
                anchor="bottom"
                offset={20}
                closeButton={true}
                closeOnClick={false}
                onClose={() => {
                  setSelected(null);
                  setStackedNodes([]);
                }}
                // react-map-gl's <Popup> only accepts a `style` prop for its container
                // (no `className`), so this can't move to a CSS module.
                style={{ fontFamily: "monospace" }}
              >
                {stackedNodes.length > 1 && (
                  <div className={styles.stackHeader}>
                    <span className={styles.stackHeaderLabel}>
                      {stackedNodes.length} nodes at this location:
                    </span>
                    {stackedNodes.map((sn) => {
                      const isActive = selected.node.nodeId === sn.node.nodeId;
                      const label = resolveNodeName(sn.node.nodeId, sn.node, {
                        preference: ["shortName"],
                        fallback: nodeHex(sn.node.nodeId).slice(-4),
                      }).slice(0, 6);
                      return (
                        <button
                          key={`${sn.source}-${sn.node.nodeId}`}
                          onClick={() => setSelected(sn)}
                          className={styles.stackButton}
                          style={
                            {
                              "--stack-border": `1px solid ${isActive ? nodeColor(sn.node.nodeId) : "#334155"}`,
                              "--stack-bg": isActive ? `${nodeColor(sn.node.nodeId)}22` : "#0f172a",
                              "--stack-color": isActive
                                ? "var(--text-on-light)"
                                : "var(--text-secondary)",
                            } as CSSProperties
                          }
                          title={resolveNodeName(sn.node.nodeId, sn.node, {
                            preference: ["longName"],
                          })}
                        >
                          {label}
                          {sn.source === "mqtt" ? "*" : ""}
                        </button>
                      );
                    })}
                  </div>
                )}
                {selected.source === "mesh" ? (
                  <MeshPopup
                    node={selected.node}
                    deviceId={deviceId ?? null}
                    pending={
                      pendingAction?.nodeId === selected.node.nodeId ? pendingAction.action : null
                    }
                    onRequestPosition={() => {
                      if (deviceId) requestPosition(deviceId, selected.node.nodeId);
                    }}
                    onTraceroute={() => {
                      if (deviceId) requestTraceroute(deviceId, selected.node.nodeId);
                    }}
                    onMessage={
                      onMessage
                        ? () => {
                            setSelected(null);
                            onMessage(selected.node.nodeId);
                          }
                        : undefined
                    }
                    onFocusCoverage={
                      selected.node.latitude != null && selected.node.longitude != null
                        ? handleFocusCoverage
                        : undefined
                    }
                    onRefreshTerrain={onRefreshTerrain}
                    terrainRefreshing={refreshingTerrainNodes.has(selected.node.nodeId)}
                  />
                ) : (
                  <MqttPopup
                    node={selected.node}
                    onFocusCoverage={
                      selected.node.latitude != null && selected.node.longitude != null
                        ? handleFocusCoverage
                        : undefined
                    }
                    onRefreshTerrain={onRefreshTerrain}
                    terrainRefreshing={refreshingTerrainNodes.has(selected.node.nodeId)}
                  />
                )}
              </Popup>
            );
          })()}
      </MapCanvas>

      {/* Traceroute + Coverage controls — top left, side by side */}
      <div className={styles.topControlsRow}>
        <TraceroutePanel
          showTraceroutes={showTraceroutes}
          setShowTraceroutes={setShowTraceroutes}
          ageHours={ageHours}
          setAgeHours={setAgeHours}
          routeCount={traceroutes.length}
        />

        <MapControls
          deviceId={deviceId}
          deviceConfigs={deviceConfigs}
          presetFilter={presetFilter}
          setPresetFilter={setPresetFilter}
          availablePresets={availablePresets}
          coverageRadiusKm={coverageRadiusKm}
          setCoverageRadiusKm={setCoverageRadiusKm}
          setUserPickedRadius={setUserPickedRadius}
          showCoverage={showCoverage}
          setShowCoverage={setShowCoverage}
          terrainMode={terrainMode}
          setTerrainMode={setTerrainMode}
          coverageUnion={coverageUnion}
          setCoverageUnion={setCoverageUnion}
          coverageExpanded={coverageExpanded}
          setCoverageExpanded={setCoverageExpanded}
          coverageMqtt={coverageMqtt}
          setCoverageMqtt={setCoverageMqtt}
          showMqtt={showMqtt}
          effectiveFocusedNodeId={effectiveFocusedNodeId}
          effectiveFocusedNodeName={effectiveFocusedNodeName}
          setLocalFocusedNodeId={setLocalFocusedNodeId}
          onClearFocusedNode={onClearFocusedNode}
          viewshedStatus={viewshedStatus}
        />
        <ProposalControls
          terrainMode={terrainMode}
          proposals={proposals}
          setProposals={setProposals}
          proposalViewshedStatus={proposalViewshedStatus}
          setProposalViewshedStatus={setProposalViewshedStatus}
          proposalViewshedCache={proposalViewshedCache}
          proposalPlanningMode={proposalPlanningMode}
          setProposalPlanningMode={setProposalPlanningMode}
          proposalsExpanded={proposalsExpanded}
          setProposalsExpanded={setProposalsExpanded}
          selectedProposal={selectedProposal}
          setSelectedProposal={setSelectedProposal}
        />
      </div>

      {/* Search filter — top center */}
      <div className={styles.searchBar}>
        <span className={styles.searchIcon}>🔍</span>
        <input
          type="text"
          placeholder="node name or !hex…"
          value={mapSearch}
          onChange={(e) => setMapSearch(e.target.value)}
          className={styles.searchInput}
        />
        {mapSearch && (
          <>
            <span className={styles.searchCount}>
              {filteredMesh.length + filteredMqtt.length} shown
            </span>
            <button
              onClick={() => setMapSearch("")}
              className={styles.searchClearBtn}
              title="Clear search"
            >
              ✕
            </button>
          </>
        )}
      </div>

      {/* Legend — bottom left */}
      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span className={styles.legendDirectWrap}>
            <span className={cx(styles.legendDot, styles.legendDotDirect)} />
            <span className={styles.legendDirectRing} />
          </span>
          Direct (0 hops)
        </span>
        <span className={styles.legendItem}>
          <span className={cx(styles.legendDot, styles.legendDotMesh)} />
          Mesh
        </span>
        <span className={styles.legendItem}>
          <span className={cx(styles.legendDot, styles.legendDotMqtt)} />
          MQTT
        </span>
        <span className={styles.legendItem}>
          <span className={styles.legendLine} />
          Traceroute
        </span>
        <span className={styles.legendItem}>
          <span className={cx(styles.legendLine, styles.legendLineDashed)} />
          Traceroute (gap)
        </span>
        {showCoverage && (
          <span className={styles.legendItem}>
            <span
              className={cx(
                styles.legendSwatch,
                coverageUnion
                  ? styles.legendSwatchUnion
                  : terrainMode
                    ? styles.legendSwatchTerrainSeparate
                    : styles.legendSwatchCircle,
              )}
            />
            {terrainMode
              ? "Terrain LOS"
              : coverageUnion
                ? "Coverage (union)"
                : `${coverageRadiusKm}km range`}
          </span>
        )}
        {showProposals && proposals.some((p) => p.visible) && (
          <span className={styles.legendItem}>
            <span className={cx(styles.legendSwatch, styles.legendSwatchAmber)} />
            Proposed site
          </span>
        )}
        <span className={styles.legendMuted}>
          {mapSearch
            ? `${filteredMesh.length + filteredMqtt.length} / ${mappableMesh.length + mappableMqtt.length} matching`
            : `${mappableMesh.length + mappableMqtt.length} / ${nodes.length + mqttNodes.length} with GPS`}
        </span>
      </div>
    </div>
  );
}
