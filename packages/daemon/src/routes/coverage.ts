// Serves elevation and viewshed routes with memory and database terrain caches.
// Zod schemas and sendValidationError validate requests before terrain work.
// Elevation lookups are batched and retried; propagation uses an effective
// Earth radius to account for curvature in line-of-sight calculations.
// The viewshed geometry itself lives in coverage/viewshed.ts.
import { z } from "zod";

import { computeViewshed, type ViewshedFeature } from "../coverage/viewshed.js";
import { createLogger } from "../logger.js";

import { sendValidationError } from "./schemas.js";

import type { DaemonConfig } from "../config.js";
import type { PGlite } from "@electric-sql/pglite";
import type { FastifyInstance } from "fastify";

const log = createLogger("coverage");

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Persist elevation lookups for 6 months.  Terrain changes negligibly over
 *  that window and we want to be a good citizen to public elevation APIs. */
const CACHE_TTL_MS = 180 * 24 * 60 * 60 * 1000;

/** Max points per API request — smaller batches reduce 429 risk. */
const ELEVATION_CHUNK_SIZE = 100;

/** Delay between consecutive API chunks (ms) to avoid burst rate-limiting. */
const ELEVATION_CHUNK_DELAY_MS = 250;

/** Max retries on HTTP 429 with exponential back-off. */
const ELEVATION_MAX_RETRIES = 4;

const coordinatesSchema = {
  lat: z.coerce.number().finite().min(-90).max(90),
  lon: z.coerce.number().finite().min(-180).max(180),
};
const radiusKmSchema = z.coerce.number().finite().min(0.5).max(50);
const viewshedQuerySchema = z.object({
  ...coordinatesSchema,
  altitudeM: z.coerce.number().finite().min(0).default(2),
  radiusKm: radiusKmSchema.default(10),
  radials: z.coerce.number().int().min(8).max(72).default(36),
});
const elevationQuerySchema = z.object(coordinatesSchema);
const deleteViewshedQuerySchema = z.object({
  ...coordinatesSchema,
  radiusKm: radiusKmSchema.default(20),
});

// ---------------------------------------------------------------------------
// Elevation cache
// ---------------------------------------------------------------------------

/** In-process L1 cache — avoids a DB round-trip for points seen this session. */
const memCache = new Map<string, number>();

/** Round to ~11 m precision for cache key deduplication. */
function elevKey(lat: number, lon: number): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}`;
}

/**
 * Resolve elevations for a batch of lat/lon points.
 *
 * Lookup order:
 *   1. In-process memory cache (instant)
 *   2. Persistent DB cache — elevation_cache table (fast, survives restarts)
 *   3. Open-Elevation API (batched, results written back to both caches)
 *
 * Points cached within the last 30 days are never re-fetched.
 */
async function fetchElevations(
  db: PGlite,
  points: Array<{ lat: number; lon: number }>,
  elevationApiUrl: string,
): Promise<number[]> {
  const results = new Array<number>(points.length).fill(0);
  const needDb: Array<{ idx: number; lat: number; lon: number }> = [];

  // ── L1: memory cache ──────────────────────────────────────────────────────
  for (let i = 0; i < points.length; i++) {
    const k = elevKey(points[i].lat, points[i].lon);
    const v = memCache.get(k);
    if (v !== undefined) {
      results[i] = v;
    } else {
      needDb.push({ idx: i, ...points[i] });
    }
  }
  if (needDb.length === 0) return results;

  // ── L2: DB cache ──────────────────────────────────────────────────────────
  const cutoff = new Date(Date.now() - CACHE_TTL_MS).toISOString();

  // Build separate lat/lon arrays so we can match the composite primary key.
  // (Passing combined "lat,lon" strings into a lat_key IN (...) filter never
  // matched because lat_key stores only the lat portion — that was the bug.)
  const latKeys = needDb.map((p) => p.lat.toFixed(4));
  const lonKeys = needDb.map((p) => p.lon.toFixed(4));

  // Build a VALUES list of (lat, lon) pairs for an IN-style composite match.
  const pairPlaceholders = needDb.map((_, i) => `($${i * 2 + 2}, $${i * 2 + 3})`).join(", ");
  const pairParams: unknown[] = [cutoff];
  for (let i = 0; i < needDb.length; i++) {
    pairParams.push(latKeys[i], lonKeys[i]);
  }
  const { rows } = await db.query<{ lat_key: string; lon_key: string; elevation: number }>(
    `SELECT lat_key, lon_key, elevation
     FROM elevation_cache
     WHERE cached_at >= $1 AND (lat_key, lon_key) IN (${pairPlaceholders})`,
    pairParams,
  );

  const dbHit = new Map<string, number>();
  for (const r of rows) {
    dbHit.set(`${r.lat_key},${r.lon_key}`, r.elevation);
  }

  const needApi: Array<{ idx: number; lat: number; lon: number }> = [];
  for (const p of needDb) {
    const k = elevKey(p.lat, p.lon);
    const v = dbHit.get(k);
    if (v !== undefined) {
      results[p.idx] = v;
      memCache.set(k, v); // warm L1
    } else {
      needApi.push(p);
    }
  }
  if (needApi.length === 0) return results;

  // ── L3: elevation API ─────────────────────────────────────────────────────
  const now = new Date().toISOString();
  for (let start = 0; start < needApi.length; start += ELEVATION_CHUNK_SIZE) {
    // Throttle between chunks so we don't burst the public API
    if (start > 0) {
      await new Promise((r) => setTimeout(r, ELEVATION_CHUNK_DELAY_MS));
    }

    const chunk = needApi.slice(start, start + ELEVATION_CHUNK_SIZE);

    // Fetch with exponential back-off on 429
    let res: Response | undefined;
    for (let attempt = 0; attempt <= ELEVATION_MAX_RETRIES; attempt++) {
      if (attempt > 0) {
        const backoffMs = Math.min(500 * 2 ** (attempt - 1), 8_000);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
      res = await fetch(elevationApiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locations: chunk.map((p) => ({ latitude: p.lat, longitude: p.lon })),
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status !== 429) break;
      log.warn(
        {
          operation: "fetch-elevation",
          statusCode: 429,
          attempt: attempt + 1,
          maxRetries: ELEVATION_MAX_RETRIES,
        },
        "elevation API rate limited",
      );
    }
    if (!res || !res.ok) throw new Error(`Elevation API returned HTTP ${res?.status ?? "???"}`);
    const data = (await res.json()) as { results: Array<{ elevation: number }> };

    // Write results + persist to DB in one upsert
    const dbRows: string[] = [];
    const dbParams: unknown[] = [];
    let p = 1;
    for (let i = 0; i < chunk.length; i++) {
      const elev = data.results[i]?.elevation ?? 0;
      const k = elevKey(chunk[i].lat, chunk[i].lon);
      const [latK, lonK] = k.split(",");
      results[chunk[i].idx] = elev;
      memCache.set(k, elev);
      dbRows.push(`($${p++}, $${p++}, $${p++}, $${p++})`);
      dbParams.push(latK, lonK, elev, now);
    }
    await db.query(
      `INSERT INTO elevation_cache (lat_key, lon_key, elevation, cached_at)
       VALUES ${dbRows.join(", ")}
       ON CONFLICT (lat_key, lon_key) DO UPDATE
         SET elevation = EXCLUDED.elevation, cached_at = EXCLUDED.cached_at`,
      dbParams,
    );
  }

  return results;
}

// ---------------------------------------------------------------------------
// Viewshed cache
// ---------------------------------------------------------------------------

/**
 * Viewshed polygons are keyed at ~1 km precision (2 decimal places). A node
 * that hasn't moved more than ~1 km reuses the stored polygon — no elevation
 * API calls, no LOS computation needed.
 */
function viewshedKey(lat: number, lon: number): [string, string] {
  return [lat.toFixed(2), lon.toFixed(2)];
}

async function readCachedViewshed(
  db: PGlite,
  lat: number,
  lon: number,
  radiusKm: number,
): Promise<ViewshedFeature | null> {
  const [latKey, lonKey] = viewshedKey(lat, lon);
  const cutoff = new Date(Date.now() - CACHE_TTL_MS).toISOString();
  const { rows } = await db.query<{ geojson: string }>(
    `SELECT geojson FROM viewshed_cache
     WHERE lat_key = $1 AND lon_key = $2 AND radius_km = $3 AND cached_at >= $4
     LIMIT 1`,
    [latKey, lonKey, radiusKm, cutoff],
  );
  return rows.length > 0 ? (JSON.parse(rows[0].geojson) as ViewshedFeature) : null;
}

async function saveViewshed(
  db: PGlite,
  lat: number,
  lon: number,
  radiusKm: number,
  feature: ViewshedFeature,
): Promise<void> {
  const [latKey, lonKey] = viewshedKey(lat, lon);
  await db.query(
    `INSERT INTO viewshed_cache (lat_key, lon_key, radius_km, geojson, cached_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (lat_key, lon_key, radius_km) DO UPDATE
       SET geojson = EXCLUDED.geojson, cached_at = EXCLUDED.cached_at`,
    [latKey, lonKey, radiusKm, JSON.stringify(feature), new Date().toISOString()],
  );
}

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------

export async function registerCoverageRoutes(
  app: FastifyInstance,
  db: PGlite,
  config: Pick<DaemonConfig, "coverage">,
) {
  /**
   * GET /api/coverage/viewshed
   *
   * Returns a GeoJSON Polygon representing the radio line-of-sight coverage
   * area visible from a given point, accounting for terrain elevation and
   * Earth curvature.
   *
   * Query params:
   *   lat        – source latitude  (required)
   *   lon        – source longitude (required)
   *   altitudeM  – antenna height above ground in metres (default 2)
   *   radiusKm   – max search radius in km (default 10, max 50)
   *   radials    – number of angular rays to cast (default 36, max 72)
   */
  app.get("/api/coverage/viewshed", async (req, reply) => {
    const result = viewshedQuerySchema.safeParse(req.query);
    if (!result.success) return sendValidationError(reply, result.error);
    const { lat, lon, altitudeM, radiusKm, radials } = result.data;

    const cached = await readCachedViewshed(db, lat, lon, radiusKm);
    if (cached) return cached;

    let feature: ViewshedFeature;
    try {
      feature = await computeViewshed(
        { lat, lon, antennaM: altitudeM, radiusKm, radials },
        (points) => fetchElevations(db, points, config.coverage.elevationApiUrl),
      );
    } catch (err) {
      log.error({ operation: "fetch-elevation", err }, "elevation fetch failed");
      return reply.status(502).send({
        error: "Elevation service unavailable — check ELEVATION_API_URL",
        detail: String(err),
      });
    }

    await saveViewshed(db, lat, lon, radiusKm, feature);
    return feature;
  });

  /**
   * DELETE /api/coverage/viewshed
   *
   * Evicts the cached viewshed polygon for a given position so the next GET
   * recomputes it from scratch (re-fetching elevation data if needed).
   *
   * Query params:
   *   lat      – node latitude  (required)
   *   lon      – node longitude (required)
   *   radiusKm – must match the radius used when the polygon was cached (default 20)
   */
  /**
   * GET /api/elevation
   *
   * Returns the terrain elevation at a single lat/lon point, using the same
   * three-tier cache as the viewshed API (memory → DB → Open-Elevation).
   *
   * Query params:
   *   lat – latitude  (required)
   *   lon – longitude (required)
   *
   * Response: { elevationM: number }
   */
  app.get("/api/elevation", async (req, reply) => {
    const result = elevationQuerySchema.safeParse(req.query);
    if (!result.success) return sendValidationError(reply, result.error);
    const { lat, lon } = result.data;

    const [elevationM] = await fetchElevations(db, [{ lat, lon }], config.coverage.elevationApiUrl);
    return { elevationM };
  });

  app.delete("/api/coverage/viewshed", async (req, reply) => {
    const result = deleteViewshedQuerySchema.safeParse(req.query);
    if (!result.success) return sendValidationError(reply, result.error);
    const { lat, lon, radiusKm } = result.data;

    const [latKey, lonKey] = viewshedKey(lat, lon);
    await db.query(
      `DELETE FROM viewshed_cache WHERE lat_key = $1 AND lon_key = $2 AND radius_km = $3`,
      [latKey, lonKey, radiusKm],
    );

    return reply.status(204).send();
  });
}
