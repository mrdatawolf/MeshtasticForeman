// Radio line-of-sight coverage (a "viewshed") from one point: casts rays out to
// a radius, samples terrain along each, and keeps the furthest point visible
// over terrain and Earth curvature. Elevations come from the caller (see
// fetchElevations in routes/coverage.ts), so this module does no I/O.

/** Effective Earth radius (m) for radio propagation — 4/3 × 6371 km */
const EARTH_RADIUS_EFF_M = 8_500_000;

/** Samples per ray: balances elevation lookups against resolution. */
const STEPS_PER_RADIAL = 15;

export interface LatLon {
  lat: number;
  lon: number;
}

export interface ViewshedParams {
  lat: number;
  lon: number;
  /** Antenna height above ground (m). */
  antennaM: number;
  radiusKm: number;
  /** Number of rays cast, evenly spaced by bearing. */
  radials: number;
}

export interface ViewshedFeature {
  type: "Feature";
  properties: { lat: number; lon: number; radiusKm: number; antennaHeightM: number };
  geometry: { type: "Polygon"; coordinates: [Array<[number, number]>] };
}

/** Terrain elevation (m) for each point, in the same order. */
export type ElevationLookup = (points: LatLon[]) => Promise<number[]>;

/**
 * Compute destination lat/lon given an origin, bearing (degrees clockwise from
 * north), and distance (km).  Uses the spherical-Earth formula.
 */
export function destinationPoint(
  lat: number,
  lon: number,
  bearingDeg: number,
  distKm: number,
): LatLon {
  const R = 6371;
  const δ = distKm / R;
  const φ1 = (lat * Math.PI) / 180;
  const λ1 = (lon * Math.PI) / 180;
  const θ = (bearingDeg * Math.PI) / 180;

  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 =
    λ1 +
    Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));

  return {
    lat: (φ2 * 180) / Math.PI,
    lon: (((λ2 * 180) / Math.PI + 540) % 360) - 180,
  };
}

/**
 * Builds the coverage polygon. Rejects with the lookup's error if elevations
 * cannot be fetched.
 */
export async function computeViewshed(
  params: ViewshedParams,
  getElevations: ElevationLookup,
): Promise<ViewshedFeature> {
  const { lat, lon, antennaM, radiusKm, radials: numRadials } = params;
  const numSteps = STEPS_PER_RADIAL;

  // ── Build sample points ────────────────────────────────────────────────
  // Layout: allPoints[0] = source, then rows of numSteps per radial.
  // radialPts[r][s] = point at radial r, step s (0-based).
  const stepKm = radiusKm / numSteps;
  const allPoints: LatLon[] = [{ lat, lon }];
  const radialPts: LatLon[][] = [];

  for (let r = 0; r < numRadials; r++) {
    const bearing = (360 / numRadials) * r;
    const row: LatLon[] = [];
    for (let s = 0; s < numSteps; s++) {
      const pt = destinationPoint(lat, lon, bearing, stepKm * (s + 1));
      row.push(pt);
      allPoints.push(pt);
    }
    radialPts.push(row);
  }

  // ── Fetch all elevations in one batched call ───────────────────────────
  const elevations = await getElevations(allPoints);
  const sourceHeightM = elevations[0] + antennaM;

  // ── LOS per radial — max-slope algorithm with Earth curvature ─────────
  //
  // A point P at distance d is visible from source S if its slope from S
  // exceeds the maximum slope of all points between S and P.
  //
  // Slope: (terrain_elev - earth_curvature_drop - source_height) / distance
  //
  // The Earth curvature correction makes distant terrain appear lower,
  // increasing effective range (using 4/3 effective Earth radius).
  //
  // We record the furthest visible step per radial as the coverage boundary.

  const boundary: Array<[number, number]> = [];

  for (let r = 0; r < numRadials; r++) {
    let maxSlope = -Infinity;
    let furthestStep = -1;

    for (let s = 0; s < numSteps; s++) {
      const elevIdx = 1 + r * numSteps + s;
      const distM = stepKm * (s + 1) * 1000;
      const terrain = elevations[elevIdx];

      // Earth curvature correction (terrain appears lower at distance)
      const curvDrop = (distM * distM) / (2 * EARTH_RADIUS_EFF_M);
      const slope = (terrain - curvDrop - sourceHeightM) / distM;

      // Point is visible if it's on or above the running angular horizon
      if (slope >= maxSlope) {
        furthestStep = s;
        maxSlope = slope;
      }
    }

    if (furthestStep >= 0) {
      const pt = radialPts[r][furthestStep];
      boundary.push([pt.lon, pt.lat]);
    } else {
      // Extremely rare: nothing visible at all — use a minimal stub point
      const fallback = destinationPoint(lat, lon, (360 / numRadials) * r, stepKm * 0.5);
      boundary.push([fallback.lon, fallback.lat]);
    }
  }

  // Close the GeoJSON polygon ring
  boundary.push(boundary[0]);

  return {
    type: "Feature",
    properties: { lat, lon, radiusKm, antennaHeightM: antennaM },
    geometry: { type: "Polygon", coordinates: [boundary] },
  };
}
