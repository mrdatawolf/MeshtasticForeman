// Presents the sortable mesh/MQTT node list and its expandable details.
// buildMergedNodes owns merging source records; NodeDetailPanel owns node details.
// Relative last-heard labels use the shared relativeTime helper.
import { formatNodeId, resolveNodeName } from "@foreman/shared";
import { useState, Fragment } from "react";

import logo from "../assets/logo.png";
import { hwModel, useHwModelNames } from "../lib/hwModels.js";
import { buildMergedNodes, lastHeardMs, resolvedLastHeard } from "../lib/mergedNodes.js";
import { formatRelativeTime } from "../lib/relativeTime.js";

import { NodeDetailPanel } from "./NodeDetailPanel.js";
import styles from "./NodesPage.module.css";

import type { MergedNode } from "../lib/mergedNodes.js";
import type { DeviceInfo, NodeInfo, MqttNode } from "@foreman/shared";

export { buildMergedNodes, resolvedLastHeard };
export type { MergedNode };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatLastHeard(iso: string | null): string {
  return formatRelativeTime(iso);
}

function formatDistance(distanceM: number | null): string {
  if (distanceM === null) return "—";
  if (distanceM < 1000) return `${Math.round(distanceM)} m`;
  return `${(distanceM / 1000).toFixed(1)} km`;
}

function formatHops(hopsAway: number | null): string {
  if (hopsAway === null) return "—";
  if (hopsAway === 0) return "Direct";
  return `${hopsAway} hop${hopsAway > 1 ? "s" : ""}`;
}

// ---------------------------------------------------------------------------
// Filter
// ---------------------------------------------------------------------------

function filterNodes(list: MergedNode[], query: string): MergedNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((m) => {
    const p = m.mesh ?? m.mqtt!;
    const longName = (p.longName ?? "").toLowerCase();
    const shortName = (p.shortName ?? "").toLowerCase();
    const hexFull = formatNodeId(m.nodeId).toLowerCase(); // "!abcdef01"
    const hexBare = hexFull.slice(1); // "abcdef01"
    const dec = String(m.nodeId);
    const searchHex = q.startsWith("!") ? q.slice(1) : q;
    return (
      longName.includes(q) ||
      shortName.includes(q) ||
      hexFull.includes(q) ||
      hexBare.includes(searchHex) ||
      dec.includes(q)
    );
  });
}

// ---------------------------------------------------------------------------
// Sorting
// ---------------------------------------------------------------------------

export type SortCol =
  "name" | "id" | "connection" | "lastHeard" | "snr" | "model" | "location" | "distance";

export function sortMerged(
  list: MergedNode[],
  col: SortCol,
  dir: "asc" | "desc",
  protoMap: Map<number, string>,
): MergedNode[] {
  return [...list].sort((a, b) => {
    const pa = a.mesh ?? a.mqtt!;
    const pb = b.mesh ?? b.mqtt!;
    let cmp = 0;
    switch (col) {
      case "name": {
        const na = resolveNodeName(a.nodeId, pa, { fallback: "" }).toLowerCase();
        const nb = resolveNodeName(b.nodeId, pb, { fallback: "" }).toLowerCase();
        cmp = na.localeCompare(nb);
        break;
      }
      case "id":
        cmp = a.nodeId - b.nodeId;
        break;
      case "connection": {
        // Sort by hops (nulls last), MQTT-only after mesh
        const ha = a.mesh != null ? (a.mesh.hopsAway ?? 999) : 9999;
        const hb = b.mesh != null ? (b.mesh.hopsAway ?? 999) : 9999;
        cmp = ha - hb;
        break;
      }
      case "lastHeard":
        cmp = lastHeardMs(a) - lastHeardMs(b);
        break;
      case "snr": {
        const sa = pa.snr ?? -Infinity;
        const sb = pb.snr ?? -Infinity;
        cmp = sa - sb;
        break;
      }
      case "model": {
        const ma = hwModel(pa.hwModel, protoMap);
        const mb = hwModel(pb.hwModel, protoMap);
        cmp = ma.localeCompare(mb);
        break;
      }
      case "location": {
        const la = pa.latitude ?? -Infinity;
        const lb = pb.latitude ?? -Infinity;
        cmp = la - lb;
        break;
      }
      case "distance": {
        const da = a.mqtt?.distanceM ?? Infinity;
        const db = b.mqtt?.distanceM ?? Infinity;
        cmp = da - db;
        break;
      }
    }
    return dir === "asc" ? cmp : -cmp;
  });
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Props {
  devices: DeviceInfo[];
  nodes: NodeInfo[];
  mqttNodes: MqttNode[];
  /** Nodes the header's last-seen filter removed from `nodes` and `mqttNodes`. */
  hiddenNodeCount?: number;
  onMessage?: (nodeId: number) => void;
  onCoverageMap?: (nodeId: number) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function NodesPage({
  devices,
  nodes,
  mqttNodes,
  hiddenNodeCount = 0,
  onMessage,
  onCoverageMap,
}: Props) {
  const [filter, setFilter] = useState("");
  const [sortCol, setSortCol] = useState<SortCol>("distance");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);
  const protoMap = useHwModelNames();

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem("nodes-sections-collapsed");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  function toggleSection(key: string) {
    setCollapsed((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem("nodes-sections-collapsed", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  function handleSort(col: SortCol) {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir(
        col === "name" || col === "model" || col === "id" || col === "distance" ? "asc" : "desc",
      );
    }
  }

  // Build, filter, sort, then section
  const allMerged = buildMergedNodes(nodes, mqttNodes);
  const filtered = filterNodes(allMerged, filter);

  const apply = (list: MergedNode[]) => sortMerged(list, sortCol, sortDir, protoMap);

  const isUnknown = (n: MergedNode) => (n.mesh ?? n.mqtt)?.longName?.toLowerCase() === "unknown";

  const matched = apply(filtered.filter((n) => n.mesh && n.mqtt && !isUnknown(n)));
  const meshOnly = apply(filtered.filter((n) => n.mesh && !n.mqtt && !isUnknown(n)));
  const mqttOnly = apply(filtered.filter((n) => !n.mesh && n.mqtt && !isUnknown(n)));
  const unknownNodes = apply(filtered.filter(isUnknown));

  const totalUnique = nodes.length + allMerged.filter((n) => !n.mesh && n.mqtt).length;
  const isEmpty = nodes.length === 0 && mqttNodes.length === 0;
  const noResults = !isEmpty && filtered.length === 0;

  const sharedHeaderProps = { sortCol, sortDir, onSort: handleSort };

  const nodeRowProps = {
    selectedNodeId,
    protoMap,
    onRowClick: (id: number) => setSelectedNodeId((prev) => (prev === id ? null : id)),
  };

  const selectedMerged =
    selectedNodeId != null ? (allMerged.find((m) => m.nodeId === selectedNodeId) ?? null) : null;

  return (
    <div className={styles.page}>
      {selectedMerged && (
        <NodeDetailPanel
          nodeId={selectedMerged.nodeId}
          mesh={selectedMerged.mesh}
          mqtt={selectedMerged.mqtt}
          devices={devices}
          onClose={() => setSelectedNodeId(null)}
          onMessage={onMessage}
          onCoverageMap={onCoverageMap}
        />
      )}
      <section className={styles.section}>
        {/* Title + search bar row */}
        <div className={styles.titleRow}>
          <h2 className={styles.sectionTitle}>
            Nodes
            <span className={`${styles.badge} ${styles.countBadge}`}>
              {filter ? `${filtered.length} / ${totalUnique}` : totalUnique}
            </span>
            {matched.length > 0 && !filter && (
              <span className={`${styles.badge} ${styles.matchedBadge}`}>
                {matched.length} matched
              </span>
            )}
          </h2>

          <div className={styles.searchWrap}>
            <input
              className={styles.searchInput}
              placeholder="Search name, short name, !hex or decimal ID…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {filter && (
              <button
                className={styles.clearBtn}
                onClick={() => setFilter("")}
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {isEmpty ? (
          <div className={styles.emptyState}>
            <img src={logo} alt="" className={styles.emptyLogo} />
            <p className={styles.muted}>
              {hiddenNodeCount > 0
                ? `No nodes in this time range. ${hiddenNodeCount} hidden by the Last seen filter.`
                : "No nodes seen yet."}
            </p>
          </div>
        ) : noResults ? (
          <div className={styles.emptyState}>
            <p className={styles.muted}>No nodes match &ldquo;{filter}&rdquo;</p>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <SortableHeader col="name" label="Node" {...sharedHeaderProps} />
                  <SortableHeader col="id" label="ID" {...sharedHeaderProps} />
                  <SortableHeader col="connection" label="Connection" {...sharedHeaderProps} />
                  <SortableHeader col="lastHeard" label="Last Heard" {...sharedHeaderProps} />
                  <SortableHeader col="snr" label="SNR" {...sharedHeaderProps} />
                  <SortableHeader col="model" label="Model" {...sharedHeaderProps} />
                  <SortableHeader col="distance" label="Distance" {...sharedHeaderProps} />
                  <SortableHeader col="location" label="Location" {...sharedHeaderProps} />
                </tr>
              </thead>
              <tbody>
                {matched.length > 0 && (
                  <>
                    <SectionHeader
                      label="Mesh + MQTT"
                      count={matched.length}
                      colCount={8}
                      color="#60a5fa"
                      collapsed={!!collapsed["both"]}
                      onToggle={() => toggleSection("both")}
                    />
                    {!collapsed["both"] &&
                      matched.map((m) => <NodeRows key={m.nodeId} merged={m} {...nodeRowProps} />)}
                  </>
                )}
                {meshOnly.length > 0 && (
                  <>
                    <SectionHeader
                      label="Mesh only"
                      count={meshOnly.length}
                      colCount={8}
                      color="var(--text-secondary)"
                      collapsed={!!collapsed["mesh"]}
                      onToggle={() => toggleSection("mesh")}
                    />
                    {!collapsed["mesh"] &&
                      meshOnly.map((m) => <NodeRows key={m.nodeId} merged={m} {...nodeRowProps} />)}
                  </>
                )}
                {mqttOnly.length > 0 && (
                  <>
                    <SectionHeader
                      label="MQTT only"
                      count={mqttOnly.length}
                      colCount={8}
                      color="#34d399"
                      collapsed={!!collapsed["mqtt"]}
                      onToggle={() => toggleSection("mqtt")}
                    />
                    {!collapsed["mqtt"] &&
                      mqttOnly.map((m) => <NodeRows key={m.nodeId} merged={m} {...nodeRowProps} />)}
                  </>
                )}
                {unknownNodes.length > 0 && (
                  <>
                    <SectionHeader
                      label="Unknown"
                      count={unknownNodes.length}
                      colCount={8}
                      color="var(--text-muted)"
                      collapsed={!!collapsed["unknown"]}
                      onToggle={() => toggleSection("unknown")}
                    />
                    {!collapsed["unknown"] &&
                      unknownNodes.map((m) => (
                        <NodeRows key={m.nodeId} merged={m} {...nodeRowProps} />
                      ))}
                  </>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sortable column header
// ---------------------------------------------------------------------------

function SortableHeader({
  col,
  label,
  sortCol,
  sortDir,
  onSort,
}: {
  col: SortCol;
  label: string;
  sortCol: SortCol;
  sortDir: "asc" | "desc";
  onSort: (col: SortCol) => void;
}) {
  const active = sortCol === col;
  return (
    <th
      className={`${styles.th} ${styles.sortable} ${active ? styles.sortableActive : ""}`}
      onClick={() => onSort(col)}
    >
      {label}
      <span className={`${styles.sortArrow} ${active ? styles.sortArrowActive : ""}`}>
        {active ? (sortDir === "asc" ? "▲" : "▼") : "▲▼"}
      </span>
    </th>
  );
}

// ---------------------------------------------------------------------------
// Accordion section header row
// ---------------------------------------------------------------------------

function SectionHeader({
  label,
  count,
  colCount,
  color,
  collapsed,
  onToggle,
}: {
  label: string;
  count: number;
  colCount: number;
  color: string;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <tr className={styles.sectionRow} onClick={onToggle}>
      <td colSpan={colCount} className={styles.sectionCell} style={{ color }}>
        <span className={styles.sectionCaret}>{collapsed ? "▶" : "▼"}</span>
        {label}
        <span className={styles.sectionCount}>{count}</span>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Node row(s) — mesh primary + optional MQTT sub-row + optional traceroute row
// ---------------------------------------------------------------------------

interface NodeRowsProps {
  merged: MergedNode;
  selectedNodeId: number | null;
  protoMap: Map<number, string>;
  onRowClick: (id: number) => void;
}

function NodeRows({ merged, selectedNodeId, protoMap, onRowClick }: NodeRowsProps) {
  const { nodeId, mesh, mqtt } = merged;
  const primary = mesh ?? mqtt!;
  const isMqttOnly = !mesh;
  const isSelected = selectedNodeId === nodeId;

  return (
    <Fragment>
      <tr
        className={`${styles.tr} ${styles.nodeRow} ${isSelected ? styles.nodeRowSelected : ""}`}
        onClick={() => onRowClick(nodeId)}
      >
        <td className={styles.td}>
          <strong>{resolveNodeName(nodeId, primary, { fallback: "Unknown" })}</strong>
          {primary.shortName && primary.longName && (
            <span className={`${styles.muted} ${styles.shortName}`}>({primary.shortName})</span>
          )}
        </td>
        <td className={`${styles.td} ${styles.mono}`}>{formatNodeId(nodeId)}</td>
        <td className={styles.td}>
          {isMqttOnly ? (
            <span className={styles.mqttChip}>MQTT</span>
          ) : (
            <>
              {formatHops(mesh!.hopsAway)}
              {mqtt && <span className={`${styles.mqttChip} ${styles.mqttChipInline}`}>+MQTT</span>}
            </>
          )}
        </td>
        <td className={styles.td}>{formatLastHeard(resolvedLastHeard(merged))}</td>
        <td className={styles.td}>{primary.snr != null ? `${primary.snr.toFixed(1)} dB` : "—"}</td>
        <td className={styles.td}>{hwModel(primary.hwModel, protoMap)}</td>
        <td className={styles.td}>{formatDistance(mqtt?.distanceM ?? null)}</td>
        <td className={`${styles.td} ${styles.mono}`}>
          {primary.latitude != null && primary.longitude != null
            ? `${primary.latitude.toFixed(5)}, ${primary.longitude.toFixed(5)}`
            : "—"}
        </td>
      </tr>

      {mesh && mqtt && (
        <tr className={styles.mqttRow}>
          <td colSpan={8} className={`${styles.td} ${styles.mqttCell}`}>
            <span className={styles.mqttLabel}>↳ MQTT</span>
            {mqtt.lastGateway && (
              <>
                via <span className={styles.gateway}>{mqtt.lastGateway}</span>
                {" · "}
              </>
            )}
            {formatLastHeard(mqtt.lastHeard)}
            {mqtt.snr != null && mqtt.snr !== 0 && ` · SNR ${mqtt.snr.toFixed(1)} dB`}
            {mqtt.regionPath && <span className={styles.regionPath}>{mqtt.regionPath}</span>}
            {mqtt.latitude != null && mqtt.longitude != null && mesh.latitude == null && (
              <span className={styles.mqttGps}>
                · GPS {mqtt.latitude.toFixed(5)}, {mqtt.longitude.toFixed(5)}
              </span>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  );
}
