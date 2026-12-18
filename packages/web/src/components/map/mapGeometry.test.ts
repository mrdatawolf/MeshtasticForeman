import { describe, expect, it } from "vitest";

import {
  buildNodeCoverageGeoJson,
  buildPositionMap,
  buildProposalCoverageGeoJson,
  buildSegments,
  buildTracerouteGeoJson,
  nodeColor,
  type Coord,
  type NodeCoverageOptions,
  type StoredTraceroute,
} from "./mapGeometry.js";

import type { CoverageProposal, MqttNode, NodeInfo } from "@foreman/shared";

function traceroute(from: number, route: number[], to: number): StoredTraceroute {
  return {
    id: `tr-${from}-${to}`,
    deviceId: "dev",
    fromNodeId: from,
    toNodeId: to,
    route,
    routeBack: [],
    recordedAt: "2026-12-17T00:00:00Z",
  };
}

const A: Coord = [0, 0];
const B: Coord = [1, 1];
const C: Coord = [2, 2];

function meshNode(nodeId: number, lat: number, lon: number): NodeInfo {
  return { nodeId, latitude: lat, longitude: lon, altitude: null } as NodeInfo;
}

function mqttNode(nodeId: number, lat: number, lon: number, channelName: string | null): MqttNode {
  return { nodeId, latitude: lat, longitude: lon, altitude: null, channelName } as MqttNode;
}

/** Radius in km of a circle built by buildCoverageCircle (64 steps; step 16 is due north). */
function circleRadiusKm(feature: GeoJSON.Feature, centerLat: number): number {
  const ring = (feature.geometry as GeoJSON.Polygon).coordinates[0];
  return Math.round((ring[16][1] - centerLat) * 110.574 * 1000) / 1000;
}

function coverage(overrides: Partial<NodeCoverageOptions>): GeoJSON.FeatureCollection {
  return buildNodeCoverageGeoJson({
    mappableMesh: [],
    mappableMqtt: [],
    includeMqtt: true,
    focusedNodeId: null,
    meshPreset: null,
    presetFilter: null,
    coverageRadiusKm: 5,
    terrainMode: false,
    union: false,
    viewsheds: new Map(),
    ...overrides,
  });
}

describe("buildSegments", () => {
  it("draws solid segments between consecutive hops with known positions", () => {
    const posMap = new Map<number, Coord>([
      [1, A],
      [2, B],
      [3, C],
    ]);
    const segs = buildSegments(traceroute(1, [2], 3), posMap);
    expect(segs).toEqual([
      { coords: [A, B], dashed: false, color: nodeColor(3) },
      { coords: [B, C], dashed: false, color: nodeColor(3) },
    ]);
  });

  it("bridges hops without a position with one dashed segment", () => {
    const posMap = new Map<number, Coord>([
      [1, A],
      [3, C],
    ]);
    const segs = buildSegments(traceroute(1, [2, 9], 3), posMap);
    expect(segs).toEqual([{ coords: [A, C], dashed: true, color: nodeColor(3) }]);
  });

  it("does not mark a gap before the first known position as dashed", () => {
    const posMap = new Map<number, Coord>([
      [2, B],
      [3, C],
    ]);
    const segs = buildSegments(traceroute(1, [2], 3), posMap);
    expect(segs).toEqual([{ coords: [B, C], dashed: false, color: nodeColor(3) }]);
  });

  it("returns nothing when fewer than two hops have a position", () => {
    expect(buildSegments(traceroute(1, [2], 3), new Map([[1, A]]))).toEqual([]);
  });
});

describe("buildTracerouteGeoJson", () => {
  it("splits segments into solid and dashed layers tagged with the traceroute id", () => {
    const posMap = new Map<number, Coord>([
      [1, A],
      [2, B],
      [4, C],
    ]);
    const { solidGeoJson, dashedGeoJson } = buildTracerouteGeoJson(
      [traceroute(1, [2, 3], 4)],
      posMap,
    );
    expect(solidGeoJson.features).toHaveLength(1);
    expect(dashedGeoJson.features).toHaveLength(1);
    expect(solidGeoJson.features[0].properties).toEqual({ color: nodeColor(4), trId: "tr-1-4" });
    expect(dashedGeoJson.features[0].geometry).toEqual({ type: "LineString", coordinates: [B, C] });
  });
});

describe("buildPositionMap", () => {
  it("skips nodes without a position and lets MQTT entries win", () => {
    const m = buildPositionMap(
      [meshNode(1, 10, 20), { nodeId: 2, latitude: null, longitude: null } as NodeInfo],
      [mqttNode(1, 11, 21, null)],
    );
    expect([...m.entries()]).toEqual([[1, [21, 11]]]);
  });
});

describe("buildNodeCoverageGeoJson", () => {
  it("draws mesh nodes then MQTT nodes, each at its own preset's radius", () => {
    const fc = coverage({
      mappableMesh: [meshNode(1, 0, 0)],
      mappableMqtt: [mqttNode(2, 0, 0, "MediumFast")],
      meshPreset: 1,
    });
    expect(fc.features.map((f) => f.properties?.color)).toEqual([nodeColor(1), nodeColor(2)]);
    expect(circleRadiusKm(fc.features[0], 0)).toBe(15);
  });

  it("leaves MQTT nodes out when they are not included", () => {
    const fc = coverage({
      mappableMesh: [meshNode(1, 0, 0)],
      mappableMqtt: [mqttNode(2, 0, 0, null)],
      includeMqtt: false,
    });
    expect(fc.features).toHaveLength(1);
  });

  it("uses the user's radius and drops other presets while a preset filter is set", () => {
    const fc = coverage({
      mappableMesh: [meshNode(1, 0, 0)],
      mappableMqtt: [mqttNode(2, 0, 0, "LongFast")],
      meshPreset: 1,
      presetFilter: 0,
      coverageRadiusKm: 3,
    });
    expect(fc.features.map((f) => f.properties?.color)).toEqual([nodeColor(2)]);
    expect(circleRadiusKm(fc.features[0], 0)).toBe(3);
  });

  it("draws only the focused node and marks it focused", () => {
    const fc = coverage({
      mappableMesh: [meshNode(1, 0, 0), meshNode(2, 1, 1)],
      focusedNodeId: 2,
    });
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].properties).toEqual({ color: nodeColor(2), focused: 1 });
  });

  it("in terrain mode draws only nodes whose viewshed has arrived", () => {
    const polygon: GeoJSON.Feature<GeoJSON.Polygon> = {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [0, 0],
            [0.01, 0],
            [0, 0.01],
            [0, 0],
          ],
        ],
      },
    };
    const fc = coverage({
      mappableMesh: [meshNode(1, 0, 0), meshNode(2, 1, 1)],
      terrainMode: true,
      meshPreset: 2, // 20 km, the fetch radius, so the polygon is not clipped
      viewsheds: new Map([["1", polygon]]),
    });
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry).toEqual(polygon.geometry);
    expect(fc.features[0].properties).toEqual({ color: nodeColor(1), focused: 0 });
  });

  it("merges everything into one feature in union mode", () => {
    const fc = coverage({
      mappableMesh: [meshNode(1, 0, 0), meshNode(2, 0, 0.05)],
      union: true,
    });
    expect(fc.features).toHaveLength(1);
  });
});

describe("buildProposalCoverageGeoJson", () => {
  const proposal = (id: string, visible: boolean): CoverageProposal =>
    ({ id, visible, lat: 0, lon: 0, modemPreset: 0, altitudeM: 3 }) as CoverageProposal;

  it("draws amber circles for visible proposals only", () => {
    const fc = buildProposalCoverageGeoJson(
      [proposal("a", true), proposal("b", false)],
      false,
      new Map(),
    );
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].properties?.color).toBe("#f59e0b");
    expect(circleRadiusKm(fc.features[0], 0)).toBe(10);
  });

  it("in terrain mode skips proposals without a viewshed yet", () => {
    expect(buildProposalCoverageGeoJson([proposal("a", true)], true, new Map()).features).toEqual(
      [],
    );
  });
});
