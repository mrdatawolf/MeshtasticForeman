// Pure map geometry for MapPage: node colors, traceroute line segments and the
// GeoJSON for traceroute and coverage layers. No React or network access here;
// terrain polygons arrive already fetched (see useViewsheds).
import { buildCoverageCircle, clipViewshedToRadius } from "../../lib/coordinateHelpers.js";
import { mergeCoveragePolygons } from "../../lib/coverageMath.js";

import {
  channelNameToPreset,
  DEFAULT_RADIUS_KM,
  MODEM_PRESET_RADIUS_KM,
  TERRAIN_FETCH_RADIUS_KM,
} from "./mapCoverageConfig.js";

import type { CoverageProposal, MqttNode, NodeInfo } from "@foreman/shared";

export type Coord = [number, number];

export interface StoredTraceroute {
  id: string;
  deviceId: string;
  fromNodeId: number;
  toNodeId: number;
  route: number[];
  routeBack: number[];
  recordedAt: string;
}

export interface Segment {
  coords: Coord[];
  dashed: boolean;
  color: string;
}

/** Terrain polygons keyed by node ID (as a string) or proposal ID. */
export type ViewshedCache = ReadonlyMap<string, GeoJSON.Feature<GeoJSON.Polygon>>;

const PROPOSAL_COLOR = "#f59e0b";
const UNION_COLOR = "#3b82f6";

export function nodeHue(nodeId: number): number {
  return (nodeId * 137.508) % 360;
}

export function nodeColor(nodeId: number): string {
  return `hsl(${nodeHue(nodeId)}, 70%, 55%)`;
}

export function mkFeatureCollection(features: GeoJSON.Feature[]): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features };
}

/** nodeId → [lon, lat] for every node with a position; MQTT entries win on conflict. */
export function buildPositionMap(
  nodes: readonly NodeInfo[],
  mqttNodes: readonly MqttNode[],
): Map<number, Coord> {
  const m = new Map<number, Coord>();
  for (const n of [...nodes, ...mqttNodes]) {
    if (n.latitude != null && n.longitude != null) {
      m.set(n.nodeId, [n.longitude, n.latitude]);
    }
  }
  return m;
}

/**
 * Build map line segments for a traceroute. The full path is:
 *   fromNodeId → route[0] → ... → route[n] → toNodeId
 *
 * For each consecutive pair where BOTH nodes have known GPS: solid segment.
 * Where one or more hops are missing GPS data, we "skip" to the next known
 * node and draw a dashed segment to indicate the gap.
 */
export function buildSegments(traceroute: StoredTraceroute, posMap: Map<number, Coord>): Segment[] {
  const path = [traceroute.fromNodeId, ...traceroute.route, traceroute.toNodeId];
  const color = nodeColor(traceroute.toNodeId);
  const segments: Segment[] = [];

  let lastKnownIdx: number | null = null;
  let hadGap = false;

  for (let i = 0; i < path.length; i++) {
    const pos = posMap.get(path[i]);
    if (!pos) {
      if (lastKnownIdx !== null) hadGap = true;
      continue;
    }
    if (lastKnownIdx !== null) {
      const prevPos = posMap.get(path[lastKnownIdx])!;
      segments.push({ coords: [prevPos, pos], dashed: hadGap, color });
    }
    lastKnownIdx = i;
    hadGap = false;
  }

  return segments;
}

/** Traceroute lines split into the solid and dashed (GPS gap) map layers. */
export function buildTracerouteGeoJson(
  traceroutes: readonly StoredTraceroute[],
  posMap: Map<number, Coord>,
): { solidGeoJson: GeoJSON.FeatureCollection; dashedGeoJson: GeoJSON.FeatureCollection } {
  const solidFeatures: GeoJSON.Feature[] = [];
  const dashedFeatures: GeoJSON.Feature[] = [];

  for (const tr of traceroutes) {
    for (const seg of buildSegments(tr, posMap)) {
      const feature: GeoJSON.Feature<GeoJSON.LineString> = {
        type: "Feature",
        properties: { color: seg.color, trId: tr.id },
        geometry: { type: "LineString", coordinates: seg.coords },
      };
      if (seg.dashed) {
        dashedFeatures.push(feature);
      } else {
        solidFeatures.push(feature);
      }
    }
  }

  return {
    solidGeoJson: mkFeatureCollection(solidFeatures),
    dashedGeoJson: mkFeatureCollection(dashedFeatures),
  };
}

/** A terrain polygon cut down to `radiusKm` when that is smaller than what was fetched. */
function clipToRadius(
  cached: GeoJSON.Feature<GeoJSON.Polygon>,
  lat: number,
  lon: number,
  radiusKm: number,
): GeoJSON.Feature<GeoJSON.Polygon> {
  return radiusKm < TERRAIN_FETCH_RADIUS_KM
    ? clipViewshedToRadius(cached, lat, lon, radiusKm)
    : cached;
}

/**
 * Coverage for visible proposals. In terrain mode only proposals whose viewshed
 * has arrived are drawn; otherwise each gets a preset-radius circle.
 */
export function buildProposalCoverageGeoJson(
  proposals: readonly CoverageProposal[],
  terrainMode: boolean,
  viewsheds: ViewshedCache,
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const p of proposals) {
    if (!p.visible) continue;
    const radius = MODEM_PRESET_RADIUS_KM[p.modemPreset] ?? DEFAULT_RADIUS_KM;
    if (terrainMode) {
      const cached = viewsheds.get(p.id);
      if (!cached) continue;
      const poly = clipToRadius(cached, p.lat, p.lon, radius);
      features.push({ ...poly, properties: { ...poly.properties, color: PROPOSAL_COLOR } });
    } else {
      features.push(buildCoverageCircle(p.lon, p.lat, radius, PROPOSAL_COLOR, 64, false));
    }
  }
  return mkFeatureCollection(features);
}

export interface NodeCoverageOptions {
  /** Mesh nodes with a position. */
  mappableMesh: readonly NodeInfo[];
  /** MQTT nodes with a position, excluding any also in the mesh list. */
  mappableMqtt: readonly MqttNode[];
  /** Whether MQTT nodes contribute coverage at all. */
  includeMqtt: boolean;
  /** When set, only this node's coverage is drawn. */
  focusedNodeId: number | null;
  /** Modem preset of the connected radio, used for mesh nodes. */
  meshPreset: number | null;
  /** Only nodes on this preset are drawn (null = all). */
  presetFilter: number | null;
  /** Radius the user picked; applies only while a preset filter is set. */
  coverageRadiusKm: number;
  terrainMode: boolean;
  /** Merge every polygon into one shape. */
  union: boolean;
  viewsheds: ViewshedCache;
}

/**
 * Coverage for live nodes.
 * In terrain mode only nodes whose polygon has been computed are drawn, so nodes
 * pop onto the map as their terrain arrives. In circle mode every node gets a
 * geodesic circle. Each MQTT node uses its own preset (from its channel name);
 * mesh nodes use the connected radio's preset.
 */
export function buildNodeCoverageGeoJson(opts: NodeCoverageOptions): GeoJSON.FeatureCollection {
  const { focusedNodeId, presetFilter, terrainMode, viewsheds } = opts;

  // When a specific preset is selected the user can override the radius via the range
  // buttons (coverageRadiusKm).  When showing all presets each node uses its own
  // preset's default range so the circles are proportionally accurate.
  const radiusFor = (preset: number | null) =>
    presetFilter !== null
      ? opts.coverageRadiusKm
      : preset != null
        ? (MODEM_PRESET_RADIUS_KM[preset] ?? DEFAULT_RADIUS_KM)
        : DEFAULT_RADIUS_KM;

  const onlyFocused = <T extends { nodeId: number }>(list: readonly T[]): readonly T[] =>
    focusedNodeId != null ? list.filter((n) => n.nodeId === focusedNodeId) : list;

  // Mesh nodes first, then MQTT nodes — the order the features are drawn in.
  const candidates: Array<{ node: NodeInfo | MqttNode; preset: number | null }> = [
    ...onlyFocused(opts.mappableMesh).map((node) => ({ node, preset: opts.meshPreset })),
    ...(opts.includeMqtt
      ? onlyFocused(opts.mappableMqtt).map((node) => ({
          node,
          preset: channelNameToPreset(node.channelName),
        }))
      : []),
  ];

  const features: GeoJSON.Feature[] = [];
  for (const { node: n, preset } of candidates) {
    if (presetFilter != null && preset !== presetFilter) continue;
    const color = nodeColor(n.nodeId);
    const isFocused = n.nodeId === focusedNodeId;
    const radius = radiusFor(preset);
    if (terrainMode) {
      const cached = viewsheds.get(`${n.nodeId}`);
      if (!cached) continue;
      const poly = clipToRadius(cached, n.latitude!, n.longitude!, radius);
      features.push({
        ...poly,
        properties: { ...poly.properties, color, focused: isFocused ? 1 : 0 },
      });
    } else {
      features.push(buildCoverageCircle(n.longitude!, n.latitude!, radius, color, 64, isFocused));
    }
  }

  // Separate mode: each node's polygon is drawn on its own.
  if (!opts.union) return mkFeatureCollection(features);

  // Union mode: merge all polygons into one shape. The result is a single filled
  // area whose outer boundary traces the combined footprint, with no stacked outlines.
  const focused = focusedNodeId != null;
  const color = focused ? nodeColor(focusedNodeId) : UNION_COLOR;
  return mergeCoveragePolygons(features, color, focused);
}
