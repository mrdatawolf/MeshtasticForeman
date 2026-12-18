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
    <div style={styles.page}>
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
      <section style={styles.section}>
        {/* Title + search bar row */}
        <div style={styles.titleRow}>
          <h2 style={styles.sectionTitle}>
            Nodes
            <span style={{ ...styles.badge, background: "#334155", marginLeft: "0.5rem" }}>
              {filter ? `${filtered.length} / ${totalUnique}` : totalUnique}
            </span>
            {matched.length > 0 && !filter && (
              <span
                style={{
                  ...styles.badge,
                  background: "#1e3a5f",
                  color: "#60a5fa",
                  marginLeft: "0.4rem",
                  fontSize: "0.65rem",
                }}
              >
                {matched.length} matched
              </span>
            )}
          </h2>

          <div style={styles.searchWrap}>
            <input
              style={styles.searchInput}
              placeholder="Search name, short name, !hex or decimal ID…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {filter && (
              <button style={styles.clearBtn} onClick={() => setFilter("")} title="Clear search">
                ✕
              </button>
            )}
          </div>
        </div>

        {isEmpty ? (
          <div style={styles.emptyState}>
            <img src={logo} alt="" style={styles.emptyLogo} />
            <p style={styles.muted}>
              {hiddenNodeCount > 0
                ? `No nodes in this time range. ${hiddenNodeCount} hidden by the Last seen filter.`
                : "No nodes seen yet."}
            </p>
          </div>
        ) : noResults ? (
          <div style={styles.emptyState}>
            <p style={styles.muted}>No nodes match &ldquo;{filter}&rdquo;</p>
          </div>
        ) : (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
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
      style={{
        ...styles.th,
        cursor: "pointer",
        userSelect: "none",
        color: active ? "var(--text-primary)" : "var(--text-secondary)",
      }}
      onClick={() => onSort(col)}
    >
      {label}
      <span style={{ marginLeft: "0.3rem", fontSize: "0.65rem", opacity: active ? 1 : 0.7 }}>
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
    <tr style={{ background: "#0f172a", cursor: "pointer", userSelect: "none" }} onClick={onToggle}>
      <td
        colSpan={colCount}
        style={{
          padding: "0.4rem 0.75rem",
          fontSize: "0.7rem",
          fontWeight: "bold",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color,
          borderTop: "1px solid #1e293b",
          borderBottom: "1px solid #1e293b",
        }}
      >
        <span style={{ marginRight: "0.5rem", fontSize: "0.6rem", opacity: 0.7 }}>
          {collapsed ? "▶" : "▼"}
        </span>
        {label}
        <span
          style={{
            marginLeft: "0.5rem",
            background: "#1e293b",
            borderRadius: "9999px",
            padding: "0.1rem 0.4rem",
            fontSize: "0.65rem",
            color: "var(--text-muted)",
            fontWeight: "normal",
            letterSpacing: 0,
            textTransform: "none",
          }}
        >
          {count}
        </span>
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
        style={{ ...styles.tr, background: isSelected ? "#0f2a4a" : undefined, cursor: "pointer" }}
        onClick={() => onRowClick(nodeId)}
      >
        <td style={styles.td}>
          <strong>{resolveNodeName(nodeId, primary, { fallback: "Unknown" })}</strong>
          {primary.shortName && primary.longName && (
            <span style={{ ...styles.muted, marginLeft: "0.4rem" }}>({primary.shortName})</span>
          )}
        </td>
        <td style={{ ...styles.td, ...styles.mono }}>{formatNodeId(nodeId)}</td>
        <td style={styles.td}>
          {isMqttOnly ? (
            <span style={styles.mqttChip}>MQTT</span>
          ) : (
            <>
              {formatHops(mesh!.hopsAway)}
              {mqtt && <span style={{ ...styles.mqttChip, marginLeft: "0.4rem" }}>+MQTT</span>}
            </>
          )}
        </td>
        <td style={styles.td}>{formatLastHeard(resolvedLastHeard(merged))}</td>
        <td style={styles.td}>{primary.snr != null ? `${primary.snr.toFixed(1)} dB` : "—"}</td>
        <td style={styles.td}>{hwModel(primary.hwModel, protoMap)}</td>
        <td style={styles.td}>{formatDistance(mqtt?.distanceM ?? null)}</td>
        <td style={{ ...styles.td, ...styles.mono }}>
          {primary.latitude != null && primary.longitude != null
            ? `${primary.latitude.toFixed(5)}, ${primary.longitude.toFixed(5)}`
            : "—"}
        </td>
      </tr>

      {mesh && mqtt && (
        <tr style={{ background: "#080f1a", borderBottom: "1px solid #1e293b" }}>
          <td
            colSpan={8}
            style={{
              ...styles.td,
              paddingLeft: "2.25rem",
              paddingTop: "0.25rem",
              paddingBottom: "0.3rem",
              fontSize: "0.75rem",
              color: "var(--text-muted)",
            }}
          >
            <span style={{ color: "#34d399", fontWeight: "bold", marginRight: "0.5rem" }}>
              ↳ MQTT
            </span>
            {mqtt.lastGateway && (
              <>
                via{" "}
                <span style={{ fontFamily: "monospace", color: "var(--text-secondary)" }}>
                  {mqtt.lastGateway}
                </span>
                {" · "}
              </>
            )}
            {formatLastHeard(mqtt.lastHeard)}
            {mqtt.snr != null && mqtt.snr !== 0 && ` · SNR ${mqtt.snr.toFixed(1)} dB`}
            {mqtt.regionPath && (
              <span style={{ marginLeft: "0.5rem", color: "var(--text-muted)" }}>
                {mqtt.regionPath}
              </span>
            )}
            {mqtt.latitude != null && mqtt.longitude != null && mesh.latitude == null && (
              <span
                style={{
                  marginLeft: "0.5rem",
                  fontFamily: "monospace",
                  color: "var(--text-secondary)",
                }}
              >
                · GPS {mqtt.latitude.toFixed(5)}, {mqtt.longitude.toFixed(5)}
              </span>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles: Record<string, React.CSSProperties> = {
  page: { padding: "1.5rem 2rem" },
  section: { marginBottom: "2rem" },
  titleRow: {
    display: "flex",
    alignItems: "center",
    gap: "1rem",
    marginBottom: "0.75rem",
    flexWrap: "wrap",
  },
  sectionTitle: {
    fontSize: "1rem",
    color: "var(--text-secondary)",
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    margin: 0,
    display: "flex",
    alignItems: "center",
    flexShrink: 0,
  },
  badge: {
    padding: "0.15rem 0.5rem",
    borderRadius: "9999px",
    fontSize: "0.75rem",
    color: "#fff",
    fontWeight: "bold",
  },
  searchWrap: {
    position: "relative",
    flex: 1,
    minWidth: "200px",
    maxWidth: "400px",
  },
  searchInput: {
    width: "100%",
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: "0.375rem",
    color: "var(--text-primary)",
    padding: "0.3rem 2rem 0.3rem 0.6rem",
    fontFamily: "monospace",
    fontSize: "0.8rem",
    boxSizing: "border-box" as const,
    outline: "none",
  },
  clearBtn: {
    position: "absolute",
    right: "0.4rem",
    top: "50%",
    transform: "translateY(-50%)",
    background: "none",
    border: "none",
    color: "var(--text-muted)",
    cursor: "pointer",
    fontSize: "0.75rem",
    padding: "0 0.2rem",
    lineHeight: 1,
  },
  muted: { color: "var(--text-muted)", fontSize: "0.85rem" },
  tableWrap: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" },
  th: {
    textAlign: "left",
    padding: "0.5rem 0.75rem",
    background: "#1e293b",
    color: "var(--text-secondary)",
    fontWeight: "normal",
    borderBottom: "1px solid #334155",
    whiteSpace: "nowrap",
    position: "sticky" as const,
    top: 0,
    zIndex: 1,
  },
  tr: { borderBottom: "1px solid #1e293b" },
  td: { padding: "0.5rem 0.75rem", verticalAlign: "middle" },
  emptyState: {
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "center",
    padding: "4rem 2rem",
    gap: "1.5rem",
  },
  emptyLogo: { width: "12rem", opacity: 0.15 },
  mono: { fontFamily: "monospace", fontSize: "0.8rem", color: "var(--text-secondary)" },
  mqttChip: {
    display: "inline-block",
    background: "#052e16",
    color: "#34d399",
    border: "1px solid #166534",
    borderRadius: "0.2rem",
    padding: "0 0.3rem",
    fontSize: "0.65rem",
    fontWeight: "bold",
    verticalAlign: "middle",
  },
};
