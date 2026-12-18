import { useState, useEffect, useRef, useMemo } from "react";

import styles from "./ActivityPage.module.css";

import type { ActivityEntry } from "@foreman/shared";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function sourceColor(source: "mesh" | "mqtt"): string {
  return source === "mesh" ? "#60a5fa" : "#34d399";
}

type Window = "5m" | "15m" | "1h" | "all";

function windowMs(w: Window): number {
  if (w === "5m") return 5 * 60 * 1000;
  if (w === "15m") return 15 * 60 * 1000;
  if (w === "1h") return 60 * 60 * 1000;
  return Infinity;
}

function filterWindow(entries: ActivityEntry[], w: Window): ActivityEntry[] {
  if (w === "all") return entries;
  const cutoff = Date.now() - windowMs(w);
  return entries.filter((e) => new Date(e.ts).getTime() >= cutoff);
}

// ---------------------------------------------------------------------------
// Stats helpers
// ---------------------------------------------------------------------------

function countBy<T extends string | null>(
  entries: ActivityEntry[],
  key: (e: ActivityEntry) => T,
): [T, number][] {
  const map = new Map<T, number>();
  for (const e of entries) {
    const k = key(e);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function StatTable({
  title,
  rows,
  color,
}: {
  title: string;
  rows: [string | null, number][];
  color: string;
}) {
  if (rows.length === 0) return null;
  const max = rows[0][1];
  return (
    <div className={styles.statCard}>
      <div className={styles.statTitle} style={{ color }}>
        {title}
      </div>
      {rows.slice(0, 15).map(([label, count]) => (
        <div key={label ?? "__null__"} className={styles.statRow}>
          <div className={styles.statBar}>
            <div
              className={styles.statBarFill}
              style={{ width: `${(count / max) * 100}%`, background: color + "40" }}
            />
          </div>
          <span className={styles.statLabel}>{label ?? "—"}</span>
          <span className={styles.statCount}>{count}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  entries: ActivityEntry[];
  window: Window;
  sourceFilter: "all" | "mesh" | "mqtt";
  paused: boolean;
  setPaused: (fn: (p: boolean) => boolean) => void;
}

export function ActivityPage({ entries, window, sourceFilter, paused }: Props) {
  const [frozen, setFrozen] = useState<ActivityEntry[]>([]);
  const feedRef = useRef<HTMLDivElement>(null);
  const autoScroll = useRef(true);

  // Snapshot entries when pausing; clear when resuming
  useEffect(() => {
    if (paused) setFrozen(filterWindow(entries, window));
    else setFrozen([]);
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const applySource = (list: ActivityEntry[]) =>
    sourceFilter === "all" ? list : list.filter((e) => e.source === sourceFilter);

  // useMemo ensures sourceFilter is always the current value even when entries
  // and sourceFilter update in the same React batch (concurrent mode batching).
  const displayEntries = useMemo(
    () => applySource(paused ? frozen : filterWindow(entries, window)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, window, paused, frozen, sourceFilter],
  );

  // Auto-scroll feed to bottom when new entries arrive
  useEffect(() => {
    if (!paused && autoScroll.current && feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [displayEntries.length, paused]);

  const windowed = useMemo(
    () => applySource(filterWindow(entries, window)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, window, sourceFilter],
  );

  const byPortnum = countBy(windowed, (e) => e.portnum);
  const byRegion = countBy(
    windowed.filter((e) => e.source === "mqtt"),
    (e) => e.region,
  );

  return (
    <div className={styles.page}>
      <div className={styles.body}>
        {/* Live feed */}
        <div className={styles.feedWrap}>
          <div className={styles.feedHeader}>
            Live Feed {paused && <span className={styles.pausedLabel}>(paused)</span>}
          </div>
          <div
            ref={feedRef}
            className={styles.feed}
            onMouseEnter={() => {
              autoScroll.current = false;
            }}
            onMouseLeave={() => {
              autoScroll.current = true;
            }}
          >
            {displayEntries.map((e) => (
              <div key={e.id} className={styles.feedRow}>
                <span className={styles.feedTime}>{formatTime(e.ts)}</span>
                <span className={styles.feedSource} style={{ color: sourceColor(e.source) }}>
                  {e.source}
                </span>
                <span className={styles.feedPortnum}>{e.portnum}</span>
                <span className={styles.feedFrom}>{e.fromHex}</span>
                {e.region && <span className={styles.feedRegion}>{e.region}</span>}
                {e.viaMqtt && <span className={styles.viaMqtt}>via-mqtt</span>}
              </div>
            ))}
            {displayEntries.length === 0 && (
              <div className={styles.empty}>No activity in this window</div>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className={styles.statsWrap}>
          <StatTable title="By Packet Type" rows={byPortnum} color="#a78bfa" />
          <StatTable
            title="By MQTT Region"
            rows={byRegion as [string | null, number][]}
            color="#34d399"
          />
        </div>
      </div>
    </div>
  );
}
