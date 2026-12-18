// Map control panel for traceroute lines: on/off, how far back to show, and how
// many routes are drawn. MapPage owns the state; useTraceroutes fetches routes.
import { useState } from "react";

import { ageFilterBtnClass, cx, onOffBtnClass, styles } from "./mapStyles.js";

import type { Dispatch, SetStateAction } from "react";

const AGE_OPTIONS: { label: string; hours: number }[] = [
  { label: "1h", hours: 1 },
  { label: "6h", hours: 6 },
  { label: "24h", hours: 24 },
  { label: "7d", hours: 168 },
  { label: "All", hours: 0 },
];

interface TraceroutePanelProps {
  showTraceroutes: boolean;
  setShowTraceroutes: Dispatch<SetStateAction<boolean>>;
  /** Show routes recorded in the last this-many hours (0 = all). */
  ageHours: number;
  setAgeHours: (hours: number) => void;
  routeCount: number;
}

export function TraceroutePanel({
  showTraceroutes,
  setShowTraceroutes,
  ageHours,
  setAgeHours,
  routeCount,
}: TraceroutePanelProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={styles.controlPanel}>
      {/* Simple row — always visible */}
      <div className={styles.controlRow}>
        <span className={styles.controlLabel}>Traceroutes:</span>

        <span className={styles.summaryPill}>
          {AGE_OPTIONS.find((o) => o.hours === ageHours)?.label ?? `${ageHours}h`}
        </span>

        <button
          className={onOffBtnClass(showTraceroutes)}
          onClick={() => setShowTraceroutes((v) => !v)}
          title={showTraceroutes ? "Hide traceroute lines" : "Show traceroute lines"}
        >
          {showTraceroutes ? "On" : "Off"}
        </button>

        <button
          className={cx(ageFilterBtnClass(expanded), styles.ageFilterBtnCaret)}
          onClick={() => setExpanded((v) => !v)}
          title={expanded ? "Hide age options" : "Show age options"}
        >
          {expanded ? "▲" : "▼"}
        </button>

        <span className={styles.routeCountText}>
          {showTraceroutes ? `${routeCount} route${routeCount !== 1 ? "s" : ""}` : "hidden"}
        </span>
      </div>

      {/* Age row — shown when expanded */}
      {expanded && (
        <div className={cx(styles.controlRow, styles.advancedRow)}>
          <span className={cx(styles.controlLabel, styles.controlLabelFlush)}>Age:</span>
          {AGE_OPTIONS.map((opt) => (
            <button
              key={opt.label}
              className={ageFilterBtnClass(ageHours === opt.hours)}
              onClick={() => {
                setAgeHours(opt.hours);
                if (!showTraceroutes) setShowTraceroutes(true);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
