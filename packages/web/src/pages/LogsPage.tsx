import { useState, useEffect, useRef } from "react";

import styles from "./LogsPage.module.css";

import type { LogEntry } from "@foreman/shared";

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

type TagFilter = "all" | "devices" | "mqtt" | "ws" | "db" | "foreman";

const LEVEL_COLORS: Record<string, string> = {
  log: "var(--text-secondary)",
  warn: "#fbbf24",
  error: "#f87171",
};

const TAG_COLORS: Record<string, string> = {
  devices: "#60a5fa",
  mqtt: "#34d399",
  ws: "#a78bfa",
  db: "#fb923c",
  foreman: "var(--text-secondary)",
};

function tagColor(tag: string): string {
  return TAG_COLORS[tag] ?? "var(--text-muted)";
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  entries: LogEntry[];
  levelFilter: "all" | "log" | "warn" | "error";
  tagFilter: TagFilter;
  paused: boolean;
  setPaused: (fn: (p: boolean) => boolean) => void;
}

export function LogsPage({ entries, levelFilter, tagFilter, paused }: Props) {
  const [frozen, setFrozen] = useState<LogEntry[]>([]);
  const feedRef = useRef<HTMLDivElement>(null);
  const autoScroll = useRef(true);

  // Snapshot entries when pausing; clear when resuming
  useEffect(() => {
    if (paused) setFrozen(applyFilters(entries));
    else setFrozen([]);
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyFilters = (list: LogEntry[]) =>
    list.filter((e) => {
      if (levelFilter !== "all" && e.level !== levelFilter) return false;
      if (tagFilter !== "all" && e.tag !== tagFilter) return false;
      return true;
    });

  const displayEntries = applyFilters(paused ? frozen : entries);

  useEffect(() => {
    if (!paused && autoScroll.current && feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [displayEntries.length, paused]);

  return (
    <div className={styles.page}>
      {/* Feed */}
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
          <div key={e.id} className={styles.row}>
            <span className={styles.time}>{formatTime(e.ts)}</span>
            {e.tag && (
              <span className={styles.tag} style={{ color: tagColor(e.tag) }}>
                [{e.tag}]
              </span>
            )}
            <span
              className={styles.text}
              style={{ color: LEVEL_COLORS[e.level] ?? "var(--text-secondary)" }}
            >
              {e.tag ? e.text.replace(`[${e.tag}]`, "").trimStart() : e.text}
            </span>
          </div>
        ))}
        {displayEntries.length === 0 && <div className={styles.empty}>No log lines</div>}
      </div>
    </div>
  );
}
