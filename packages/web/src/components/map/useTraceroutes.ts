// Stored traceroutes for the map, kept fresh by the age filter and live
// `traceroute:result` events, plus the ping/traceroute request a popup is
// waiting on.
import { useCallback, useEffect, useState } from "react";

import { foremanClient } from "../../ws/client.js";

import type { StoredTraceroute } from "./mapGeometry.js";
import type { Dispatch, SetStateAction } from "react";

export type PendingMapAction = { nodeId: number; action: "ping" | "traceroute" };

const PING_TIMEOUT_MS = 15_000;
const TRACEROUTE_TIMEOUT_MS = 30_000;

/** The popup stops showing the action as pending after `timeoutMs` with no answer. */
function expirePending(
  setPendingAction: Dispatch<SetStateAction<PendingMapAction | null>>,
  nodeId: number,
  timeoutMs: number,
): void {
  setTimeout(() => setPendingAction((p) => (p?.nodeId === nodeId ? null : p)), timeoutMs);
}

export function useTraceroutes() {
  const [traceroutes, setTraceroutes] = useState<StoredTraceroute[]>([]);
  const [ageHours, setAgeHours] = useState(24);
  const [pendingAction, setPendingAction] = useState<PendingMapAction | null>(null);

  const fetchTraceroutes = useCallback(async () => {
    try {
      let url = "/api/traceroutes";
      if (ageHours > 0) {
        const since = new Date(Date.now() - ageHours * 3600 * 1000).toISOString();
        url += `?since=${encodeURIComponent(since)}`;
      }
      const res = await fetch(url);
      if (!res.ok) return;
      const data = (await res.json()) as StoredTraceroute[];
      setTraceroutes(data);
    } catch {
      // ignore fetch errors (daemon may be restarting)
    }
  }, [ageHours]);

  // Fetch on mount and whenever the age filter changes
  useEffect(() => {
    fetchTraceroutes();
  }, [fetchTraceroutes]);

  // Re-fetch when a new traceroute result arrives via WebSocket; clear pending action
  useEffect(() => {
    const off = foremanClient.on((event) => {
      if (event.type === "traceroute:result") {
        fetchTraceroutes();
        setPendingAction((p) =>
          p?.action === "traceroute" && p.nodeId === event.payload.nodeId ? null : p,
        );
      }
    });
    return () => {
      off();
    };
  }, [fetchTraceroutes]);

  const requestPosition = useCallback((deviceId: string, nodeId: number) => {
    setPendingAction({ nodeId, action: "ping" });
    foremanClient.send({ type: "node:request-position", payload: { deviceId, nodeId } });
    expirePending(setPendingAction, nodeId, PING_TIMEOUT_MS);
  }, []);

  const requestTraceroute = useCallback((deviceId: string, nodeId: number) => {
    setPendingAction({ nodeId, action: "traceroute" });
    foremanClient.send({ type: "node:traceroute", payload: { deviceId, nodeId } });
    expirePending(setPendingAction, nodeId, TRACEROUTE_TIMEOUT_MS);
  }, []);

  return {
    traceroutes,
    ageHours,
    setAgeHours,
    pendingAction,
    requestPosition,
    requestTraceroute,
  };
}
