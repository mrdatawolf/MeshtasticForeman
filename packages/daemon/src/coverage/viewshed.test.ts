import { describe, expect, it, vi } from "vitest";

import { computeViewshed, destinationPoint, type LatLon } from "./viewshed.js";

const SOURCE = { lat: 40, lon: -105 };
const STEPS = 15;

/** Distance north (km) of a boundary point on radial 0 (bearing 0). */
function kmNorth(point: [number, number]): number {
  return ((point[1] - SOURCE.lat) * Math.PI * 6371) / 180;
}

function flat(points: LatLon[]): Promise<number[]> {
  return Promise.resolve(points.map(() => 0));
}

describe("destinationPoint", () => {
  it("moves due north by the given distance", () => {
    const p = destinationPoint(SOURCE.lat, SOURCE.lon, 0, 10);
    expect(p.lon).toBeCloseTo(SOURCE.lon, 9);
    expect(((p.lat - SOURCE.lat) * Math.PI * 6371) / 180).toBeCloseTo(10, 6);
  });
});

describe("computeViewshed", () => {
  it("asks for the source plus 15 samples per radial, source first", async () => {
    const lookup = vi.fn(flat);
    await computeViewshed({ ...SOURCE, antennaM: 2, radiusKm: 15, radials: 8 }, lookup);
    const points = lookup.mock.calls[0][0];
    expect(points).toHaveLength(1 + 8 * STEPS);
    expect(points[0]).toEqual(SOURCE);
  });

  it("returns a closed ring with one point per radial and the request echoed", async () => {
    const feature = await computeViewshed(
      { ...SOURCE, antennaM: 2, radiusKm: 15, radials: 12 },
      flat,
    );
    const ring = feature.geometry.coordinates[0];
    expect(ring).toHaveLength(13);
    expect(ring[12]).toEqual(ring[0]);
    expect(feature.properties).toEqual({ ...SOURCE, radiusKm: 15, antennaHeightM: 2 });
  });

  it("stops at the radio horizon on flat ground (about 5.8 km for a 2 m antenna)", async () => {
    const feature = await computeViewshed(
      { ...SOURCE, antennaM: 2, radiusKm: 15, radials: 8 },
      flat,
    );
    expect(kmNorth(feature.geometry.coordinates[0][0])).toBeCloseTo(6, 6);
  });

  it("a higher antenna sees further", async () => {
    const feature = await computeViewshed(
      { ...SOURCE, antennaM: 20, radiusKm: 30, radials: 8 },
      flat,
    );
    // Horizon for 20 m: sqrt(2 × 8,500 km × 20 m) ≈ 18.4 km → the 18 km sample.
    expect(kmNorth(feature.geometry.coordinates[0][0])).toBeCloseTo(18, 6);
  });

  it("sees a tall ridge beyond the flat-ground horizon", async () => {
    const ridgeStep = 11; // 12 km out on radial 0
    const lookup = (points: LatLon[]) =>
      Promise.resolve(points.map((_, i) => (i === 1 + ridgeStep ? 500 : 0)));
    const feature = await computeViewshed(
      { ...SOURCE, antennaM: 2, radiusKm: 15, radials: 8 },
      lookup,
    );
    expect(kmNorth(feature.geometry.coordinates[0][0])).toBeCloseTo(12, 6);
    // Other radials are unaffected.
    expect(feature.geometry.coordinates[0][1]).not.toEqual(feature.geometry.coordinates[0][0]);
  });

  it("passes on an elevation lookup failure", async () => {
    const lookup = () => Promise.reject(new Error("HTTP 503"));
    await expect(
      computeViewshed({ ...SOURCE, antennaM: 2, radiusKm: 10, radials: 8 }, lookup),
    ).rejects.toThrow("HTTP 503");
  });
});
