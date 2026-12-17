// Terrain viewsheds (line-of-sight polygons) for the live nodes on the map.
// Fetched only while terrain coverage is on, three at a time, and cached per
// node at TERRAIN_FETCH_RADIUS_KM; the display radius is applied later when the
// coverage layer is built (buildNodeCoverageGeoJson).
import { useCallback, useEffect, useRef, useState } from "react";

import { TERRAIN_FETCH_RADIUS_KM } from "./mapCoverageConfig.js";
import { deleteViewshed, fetchViewshed } from "./terrainApi.js";

import type { MqttNode, NodeInfo } from "@foreman/shared";

export type ViewshedStatus = "loading" | "ready" | "error";

type MappableNode = NodeInfo | MqttNode;

const CONCURRENCY = 3;

/** Antenna height for the viewshed: the node's reported altitude plus 2 m, or 2 m. */
function antennaHeightM(n: MappableNode): number {
  return n.altitude != null ? n.altitude + 2 : 2;
}

interface Options {
  showCoverage: boolean;
  terrainMode: boolean;
  /** When set, only this node's viewshed is fetched. */
  focusedNodeId: number | null;
  /** Must only change identity when node positions change, or fetching restarts. */
  mappableMesh: NodeInfo[];
  mappableMqtt: MqttNode[];
}

export function useViewsheds({
  showCoverage,
  terrainMode,
  focusedNodeId,
  mappableMesh,
  mappableMqtt,
}: Options) {
  // nodeId → GeoJSON polygon, always fetched at TERRAIN_FETCH_RADIUS_KM.
  const viewshedCache = useRef(new Map<string, GeoJSON.Feature<GeoJSON.Polygon>>());
  // Changes whenever the cache does, so consumers re-render with new polygons.
  const [viewshedStatus, setViewshedStatus] = useState<Map<number, ViewshedStatus>>(new Map());
  // Nodes whose terrain is being force-refreshed from the popup.
  const [refreshingTerrainNodes, setRefreshingTerrainNodes] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!showCoverage || !terrainMode) {
      setViewshedStatus(new Map());
      return;
    }
    // In single-node mode only fetch for that node; otherwise fetch all.
    const allNodes =
      focusedNodeId != null
        ? [...mappableMesh, ...mappableMqtt].filter((n) => n.nodeId === focusedNodeId)
        : [...mappableMesh, ...mappableMqtt];
    if (allNodes.length === 0) return;

    // Evict stale cache entries for nodes no longer in the visible set to prevent unbounded memory growth.
    const activeKeys = new Set(allNodes.map((n) => `${n.nodeId}`));
    for (const key of viewshedCache.current.keys()) {
      if (!activeKeys.has(key)) viewshedCache.current.delete(key);
    }

    // Initialise status without resetting already-cached nodes — avoids the
    // "X/76 loading" flicker when the effect fires due to unrelated node updates.
    const pending = new Map<number, ViewshedStatus>();
    for (const n of allNodes) {
      pending.set(n.nodeId, viewshedCache.current.has(`${n.nodeId}`) ? "ready" : "loading");
    }
    setViewshedStatus(new Map(pending));

    // Fetch viewsheds with limited concurrency rather than firing all requests
    // at once.  Nodes in the same area share terrain — the first few responses
    // warm the backend elevation cache so later ones are fast DB hits.
    let cancelled = false;
    const queue = allNodes.filter((n) => !viewshedCache.current.has(`${n.nodeId}`));
    let qi = 0;

    async function fetchOne(n: MappableNode): Promise<void> {
      try {
        const geojson = await fetchViewshed(
          n.latitude!,
          n.longitude!,
          TERRAIN_FETCH_RADIUS_KM,
          antennaHeightM(n),
        );
        // Always write to cache — preserves work even if cancelled so a
        // subsequent toggle-on skips nodes already fetched.
        viewshedCache.current.set(`${n.nodeId}`, geojson);
        pending.set(n.nodeId, "ready");
      } catch {
        pending.set(n.nodeId, "error");
      }
      if (!cancelled) setViewshedStatus(new Map(pending));
    }

    async function worker(): Promise<void> {
      while (true) {
        if (cancelled) break;
        const idx = qi++;
        if (idx >= queue.length) break;
        await fetchOne(queue[idx]);
      }
    }

    Promise.all(Array.from({ length: CONCURRENCY }, worker));

    return () => {
      cancelled = true;
    };
  }, [showCoverage, terrainMode, focusedNodeId, mappableMesh, mappableMqtt]);

  /** Drop this node's cached terrain on the daemon and here, then fetch it again. */
  const refreshTerrain = useCallback(async (n: MappableNode) => {
    const nodeId = n.nodeId;
    setRefreshingTerrainNodes((prev) => new Set(prev).add(nodeId));
    // 1. Evict the DB-cached viewshed polygon for this position
    await deleteViewshed(n.latitude!, n.longitude!, TERRAIN_FETCH_RADIUS_KM).catch(() => {
      /* ignore — we'll re-fetch regardless */
    });
    // 2. Drop the in-memory polygon so the fetch loop doesn't skip it
    viewshedCache.current.delete(`${nodeId}`);
    // 3. Fetch the fresh viewshed directly (bypasses the loop queue)
    try {
      const geojson = await fetchViewshed(
        n.latitude!,
        n.longitude!,
        TERRAIN_FETCH_RADIUS_KM,
        antennaHeightM(n),
      );
      viewshedCache.current.set(`${nodeId}`, geojson);
      setViewshedStatus((prev) => new Map(prev).set(nodeId, "ready"));
    } catch {
      setViewshedStatus((prev) => new Map(prev).set(nodeId, "error"));
    } finally {
      setRefreshingTerrainNodes((prev) => {
        const s = new Set(prev);
        s.delete(nodeId);
        return s;
      });
    }
  }, []);

  return {
    viewshedCache: viewshedCache.current,
    viewshedStatus,
    refreshingTerrainNodes,
    refreshTerrain,
  };
}
