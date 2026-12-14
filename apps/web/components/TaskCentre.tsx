"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ClipboardList,
  Wrench,
  MessageSquareWarning,
  CalendarCheck,
  Cog,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { hrefFor } from "./SearchDialog";
import { Skeleton } from "./ui";

interface TaskItem {
  id: string;
  title: string;
  subtitle: string;
  dueAt?: string;
  kind: "complaint" | "work_order" | "event_approval" | "pm_due" | "event" | "booking";
}

interface TaskSection {
  key: string;
  label: string;
  items: TaskItem[];
}

const KIND_ICON: Record<TaskItem["kind"], React.ReactNode> = {
  complaint: <MessageSquareWarning size={14} />,
  work_order: <Wrench size={14} />,
  event_approval: <CalendarCheck size={14} />,
  pm_due: <Cog size={14} />,
  event: <CalendarDays size={14} />,
  booking: <CalendarCheck size={14} />,
};

const KIND_ROUTE: Record<TaskItem["kind"], string> = {
  complaint: "complaint",
  work_order: "work_order",
  event_approval: "event",
  pm_due: "work_order",
  event: "event",
  booking: "amenity",
};

function dueLabel(dueAt?: string): { text: string; overdue: boolean } | null {
  if (!dueAt) return null;
  const diff = new Date(dueAt).getTime() - Date.now();
  const absH = Math.abs(diff) / 36e5;
  const text =
    absH < 24
      ? `${Math.round(absH)}h`
      : `${Math.round(absH / 24)}d`;
  return { text: diff < 0 ? `${text} overdue` : `due in ${text}`, overdue: diff < 0 };
}

export function TaskCentre({
  token,
  tenantId,
  roles,
}: {
  token: string;
  tenantId: string;
  roles: string[];
}) {
  const router = useRouter();
  const [sections, setSections] = useState<TaskSection[]>([]);
  const [agenda, setAgenda] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiRequest<{ sections: TaskSection[] }>("/tasks/summary", { token, tenantId }).catch(() => ({ sections: [] })),
      apiRequest<{ items: TaskItem[] }>("/tasks/calendar?days=30", { token, tenantId }).catch(() => ({ items: [] })),
    ])
      .then(([s, c]) => {
        if (cancelled) return;
        setSections(s.sections);
        setAgenda(c.items);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [token, tenantId]);

  if (loading) {
    return (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <Skeleton height={220} radius={12} />
        <Skeleton height={220} radius={12} />
      </div>
    );
  }

  const totalActions = sections.reduce((n, s) => n + s.items.length, 0);
  const isStaff = roles.some((r) => !["PROPERTY_OWNER", "RESIDENT", "FAMILY_MEMBER", "TENANT", "OFFICE_EMPLOYEE", "OFFICE_ADMIN", "DEPT_HEAD"].includes(r));

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
      <div className="card">
        <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <ClipboardList size={16} /> My Work Queue
          {totalActions > 0 && <span className="badge badge-warn">{totalActions} open</span>}
        </h3>
        {sections.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
            Nothing needs your attention right now.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {sections.map((s) => (
              <div key={s.key}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", marginBottom: 6 }}>
                  {s.label}
                </div>
                {s.items.map((item) => {
                  const due = dueLabel(item.dueAt);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => router.push(hrefFor(KIND_ROUTE[item.kind], isStaff))}
                      style={{
                        display: "flex", alignItems: "center", gap: 10, width: "100%",
                        padding: "8px 10px", marginBottom: 4, borderRadius: 8,
                        border: "1px solid var(--border)", background: "var(--bg)",
                        color: "var(--text)", fontSize: 13, textAlign: "left", cursor: "pointer",
                      }}
                    >
                      <span style={{ color: "var(--accent)", flexShrink: 0 }}>{KIND_ICON[item.kind]}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.title}</span>
                        <span style={{ display: "block", fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.subtitle}</span>
                      </span>
                      {due && (
                        <span className={`badge ${due.overdue ? "badge-danger" : "badge-warn"}`} style={{ flexShrink: 0 }}>{due.text}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <CalendarDays size={16} /> Coming Up (30 days)
        </h3>
        {agenda.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
            No events, bookings or maintenance due in the next 30 days.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 320, overflowY: "auto" }}>
            {agenda.slice(0, 20).map((item) => (
              <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 8px", borderRadius: 8, fontSize: 13 }}>
                <span style={{ color: "var(--accent)", flexShrink: 0 }}>{KIND_ICON[item.kind]}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.title}</span>
                  <span style={{ display: "block", fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.subtitle}</span>
                </span>
                <span style={{ fontSize: 11, color: "var(--text-muted)", flexShrink: 0 }}>
                  {item.dueAt ? new Date(item.dueAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
