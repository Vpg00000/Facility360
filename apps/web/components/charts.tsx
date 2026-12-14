"use client";

import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const PALETTE = ["#59c3b4", "#60a5fa", "#fbbf24", "#f87171", "#a78bfa", "#34d399", "#f472b6", "#94a3b8"];

function ChartCard({ title, children, empty }: { title: string; children: React.ReactNode; empty?: boolean }) {
  return (
    <div className="card">
      <h3 style={{ marginTop: 0, fontSize: 15 }}>{title}</h3>
      {empty ? (
        <div style={{ height: 220, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: 13 }}>
          No data recorded yet for this period.
        </div>
      ) : (
        <div style={{ height: 240 }}>{children}</div>
      )}
    </div>
  );
}

export interface ProfitByProperty {
  id: string;
  name: string;
  revenueInr: number;
  expenseInr: number;
  netProfitInr: number;
  marginPercent: number;
}

export function ProfitByPropertyChart({ data }: { data: ProfitByProperty[] }) {
  const rows = useMemo(
    () => data.map((d) => ({ name: d.name, Revenue: d.revenueInr, Expenses: d.expenseInr, "Net Profit": d.netProfitInr })),
    [data]
  );
  return (
    <ChartCard title="Profitability by Property (INR)" empty={rows.length === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
          <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} width={48} />
          <Tooltip formatter={(v) => inr(Number(v))} contentStyle={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Revenue" fill="#59c3b4" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Expenses" fill="#f87171" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Net Profit" fill="#34d399" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export interface ExpenseLike {
  category: string;
  totalInr: string | number;
  expenseDate: string;
}

export function ExpenseCategoryChart({ expenses }: { expenses: ExpenseLike[] }) {
  const rows = useMemo(() => {
    const byCat = new Map<string, number>();
    for (const e of expenses) {
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + Number(e.totalInr));
    }
    return [...byCat.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [expenses]);

  return (
    <ChartCard title="Expenses by Category" empty={rows.length === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
            {rows.map((_, i) => (
              <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(v) => inr(Number(v))} contentStyle={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function MonthlyExpenseTrend({ expenses }: { expenses: ExpenseLike[] }) {
  const rows = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const e of expenses) {
      const d = new Date(e.expenseDate);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      byMonth.set(key, (byMonth.get(key) ?? 0) + Number(e.totalInr));
    }
    return [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([month, total]) => ({ month, Total: total }));
  }, [expenses]);

  return (
    <ChartCard title="Monthly Expense Trend (INR)" empty={rows.length === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f87171" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#f87171" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
          <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} width={48} />
          <Tooltip formatter={(v) => inr(Number(v))} contentStyle={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Area type="monotone" dataKey="Total" stroke="#f87171" fill="url(#expenseFill)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export interface UtilityReadingLike {
  meterCode: string;
  utilityType: string;
  readingValue: string | number;
  unit: string;
  recordedAt: string;
}

export interface StatusSlice {
  status: string;
  priority?: string;
}

/** Generic donut of records grouped by a status field. */
export function StatusBreakdownChart({
  title,
  records,
  field = "status",
}: {
  title: string;
  records: StatusSlice[];
  field?: "status" | "priority";
}) {
  const rows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of records) {
      const key = String(r[field] ?? "UNKNOWN");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].map(([name, value]) => ({ name, value }));
  }, [records, field]);

  return (
    <ChartCard title={title} empty={rows.length === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
            {rows.map((_, i) => (
              <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export interface BillLike {
  billingMonth: string;
  totalInr: string | number;
  paidInr: string | number;
}

/** Billed vs collected maintenance contributions per billing month. */
export function MonthlyBillingChart({ bills }: { bills: BillLike[] }) {
  const rows = useMemo(() => {
    const byMonth = new Map<string, { Billed: number; Collected: number }>();
    for (const b of bills) {
      const key = b.billingMonth || "unknown";
      const row = byMonth.get(key) ?? { Billed: 0, Collected: 0 };
      row.Billed += Number(b.totalInr) || 0;
      row.Collected += Number(b.paidInr) || 0;
      byMonth.set(key, row);
    }
    return [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([month, v]) => ({ month, ...v }));
  }, [bills]);

  return (
    <ChartCard title="Maintenance Billing — Billed vs Collected (INR)" empty={rows.length === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
          <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} width={48} />
          <Tooltip formatter={(v) => inr(Number(v))} contentStyle={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Billed" fill="#60a5fa" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Collected" fill="#34d399" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export interface AttendanceLike {
  checkInAt: string;
  status: string;
}

/** Daily workforce check-ins over the last 14 days. */
export function DailyCheckinsChart({ attendance }: { attendance: AttendanceLike[] }) {
  const rows = useMemo(() => {
    const days: string[] = [];
    const today = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      days.push(d.toISOString().slice(0, 10));
    }
    const counts = new Map<string, number>(days.map((d) => [d, 0]));
    for (const a of attendance) {
      const day = new Date(a.checkInAt).toISOString().slice(0, 10);
      if (counts.has(day)) counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    return days.map((day) => ({ day: day.slice(5), CheckIns: counts.get(day) ?? 0 }));
  }, [attendance]);

  return (
    <ChartCard title="Workforce Check-ins — Last 14 Days" empty={rows.every((r) => r.CheckIns === 0)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--text-muted)" }} width={32} />
          <Tooltip contentStyle={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Bar dataKey="CheckIns" fill="#a78bfa" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** One line per utility type; values are cumulative meter readings. */
export function UtilityReadingsChart({ readings }: { readings: UtilityReadingLike[] }) {
  const { rows, types } = useMemo(() => {
    const sorted = [...readings].sort(
      (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
    );
    const typeSet = [...new Set(sorted.map((r) => r.utilityType))];
    // Pivot: one row per timestamp bucket (ISO day) with a column per utility type.
    const byDay = new Map<string, Record<string, number | string>>();
    for (const r of sorted) {
      const day = new Date(r.recordedAt).toISOString().slice(0, 10);
      const row = byDay.get(day) ?? { day };
      // Keep the latest reading per type per day.
      row[r.utilityType] = Number(r.readingValue);
      byDay.set(day, row);
    }
    return { rows: [...byDay.values()].slice(-60), types: typeSet };
  }, [readings]);

  return (
    <ChartCard title="Utility Meter Trends (latest reading per day)" empty={rows.length === 0 || types.length === 0}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--text-muted)" }} minTickGap={40} />
          <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} width={48} />
          <Tooltip contentStyle={{ background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {types.map((t, i) => (
            <Line key={t} type="monotone" dataKey={t} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} dot={false} connectNulls />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
