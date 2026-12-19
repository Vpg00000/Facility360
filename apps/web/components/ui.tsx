"use client";

import React from "react";
import { Download } from "lucide-react";
import { downloadCsv } from "../lib/csv";

/** Centered empty state with optional icon, copy and action. */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-state-icon">{icon}</div>}
      <div className="empty-state-title">{title}</div>
      {description && <div className="empty-state-desc">{description}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

/** Error state with optional retry. */
export function ErrorState({
  title = "Something went wrong",
  description,
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon" style={{ color: "var(--danger)" }}>!</div>
      <div className="empty-state-title">{title}</div>
      {description && <div className="empty-state-desc">{description}</div>}
      {onRetry && (
        <div style={{ marginTop: 14 }}>
          <button type="button" className="btn btn-sm" onClick={onRetry}>Try again</button>
        </div>
      )}
    </div>
  );
}

/** Shimmering placeholder block. */
export function Skeleton({
  width,
  height = 14,
  radius = 8,
  style,
}: {
  width?: number | string;
  height?: number | string;
  radius?: number;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className="skeleton"
      style={{ width, height, borderRadius: radius, ...style }}
      aria-hidden="true"
    />
  );
}

/** Skeleton mimicking a feed/post card. */
export function PostSkeleton() {
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <Skeleton width={38} height={38} radius={999} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <Skeleton width="40%" height={12} />
          <Skeleton width="25%" height={10} />
        </div>
      </div>
      <Skeleton width="100%" height={14} />
      <Skeleton width="92%" height={14} />
      <Skeleton width="60%" height={14} />
      <Skeleton width="100%" height={180} radius={10} />
    </div>
  );
}

/** Skeleton mimicking a data table. */
export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", display: "flex", gap: 12 }}>
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} width={`${100 / cols}%`} height={10} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", display: "flex", gap: 12 }}>
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} width={`${100 / cols}%`} height={12} style={{ opacity: 1 - r * 0.12 }} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** KPI metric card matching the existing .grid-kpi/.kpi-* styles. */
export function KpiCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="card" style={{ padding: "16px 18px" }} role="region" aria-label={label}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div className="kpi-label">{label}</div>
        {icon && <span style={{ color: "var(--accent)", opacity: 0.8 }} aria-hidden="true">{icon}</span>}
      </div>
      <div className="kpi-value tabular-nums">{value}</div>
      {hint && <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

/** Small CSV export button for data tables. */
export function ExportCsvButton({
  filename,
  headers,
  rows,
  disabled,
}: {
  filename: string;
  headers: string[];
  rows: Array<Array<unknown>>;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="btn btn-sm"
      disabled={disabled || rows.length === 0}
      onClick={() => downloadCsv(filename, headers, rows)}
      title="Export as CSV"
      aria-label="Export table as CSV"
      style={{ gap: 6 }}
    >
      <Download size={13} /> CSV
    </button>
  );
}

export interface TableColumn<T> {
  key: string;
  label: string;
  render: (row: T) => React.ReactNode;
  /** Rendered first and emphasized on mobile cards. */
  primary?: boolean;
}

/**
 * Table on desktop, stacked cards on mobile (<768px). Both renderings come
 * from the same column definitions — no duplicated markup.
 */
export function ResponsiveTable<T>({
  columns,
  rows,
  rowKey,
  rowStyle,
  emptyMessage = "No records found.",
  highlightId,
}: {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  rowStyle?: (row: T) => React.CSSProperties;
  emptyMessage?: string;
  /** When set, the row whose rowKey matches is highlighted and given id `rec-<key>`. */
  highlightId?: string | null;
}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const hit = (row: T) => (highlightId && rowKey(row) === highlightId ? `rec-${highlightId}` : undefined);
  const hitClass = (row: T) => (highlightId && rowKey(row) === highlightId ? " record-hit" : "");
  return (
    <div className="dt">
      <div className="dt-desktop">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {safeRows.map((row) => (
                <tr key={rowKey(row)} id={hit(row)} className={hitClass(row).trim() || undefined} style={rowStyle?.(row)}>
                  {columns.map((c) => (
                    <td key={c.key}>{c.render(row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {safeRows.length === 0 && (
            <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontSize: 13 }}>
              {emptyMessage}
            </div>
          )}
        </div>
      </div>

      <div className="dt-mobile">
        {safeRows.length === 0 ? (
          <div className="card" style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 13, padding: 24 }}>
            {emptyMessage}
          </div>
        ) : (
          safeRows.map((row) => {
            const primary = columns.find((c) => c.primary) ?? columns[0];
            const rest = columns.filter((c) => c.key !== primary.key);
            return (
              <div className={`dt-card${hitClass(row)}`} key={rowKey(row)} id={hit(row)} style={rowStyle?.(row)}>
                <div className="dt-card-title">{primary.render(row)}</div>
                {rest.map((c) => (
                  <div className="dt-field" key={c.key}>
                    <span className="dt-label">{c.label}</span>
                    <span className="dt-value">{c.render(row)}</span>
                  </div>
                ))}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/** Full-page branded loading state used while session/me resolves. */
export function PageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <main className="shell" style={{ alignItems: "center", justifyContent: "center", minHeight: "60vh" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
        <div className="brand" style={{ fontSize: 22 }}>FACILITY<span>360</span></div>
        <div style={{ display: "flex", gap: 8 }}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="dot"
              style={{ animation: `f360-pulse 1.2s ease-in-out ${i * 0.18}s infinite` }}
            />
          ))}
        </div>
        <div style={{ color: "var(--text-muted)", fontSize: 13 }}>{label}</div>
      </div>
    </main>
  );
}

/** Consistent page heading block. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 22, letterSpacing: "-0.02em" }}>{title}</h1>
        {subtitle && <p style={{ margin: "6px 0 0", color: "var(--text-muted)", fontSize: 14 }}>{subtitle}</p>}
      </div>
      {actions && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div>}
    </div>
  );
}


/** Color-independent status label (always renders readable text). */
export function StatusLabel({
  status,
  tone = "neutral",
}: {
  status: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
}) {
  const bg =
    tone === "success"
      ? "rgba(5, 150, 105, 0.14)"
      : tone === "warning"
      ? "rgba(217, 119, 6, 0.14)"
      : tone === "danger"
      ? "rgba(220, 38, 38, 0.14)"
      : tone === "info"
      ? "rgba(37, 99, 235, 0.14)"
      : "var(--bg)";
  const color =
    tone === "success"
      ? "var(--success)"
      : tone === "warning"
      ? "var(--warning)"
      : tone === "danger"
      ? "var(--danger)"
      : "var(--text)";

  return (
    <span
      className="badge"
      style={{ background: bg, color, border: "1px solid var(--border)", fontWeight: 600 }}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}
