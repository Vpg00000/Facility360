"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Search, X } from "lucide-react";
import { apiRequest } from "../lib/api";

interface SearchItem {
  id: string;
  title: string;
  subtitle: string;
  meta?: string;
}

interface SearchGroup {
  type: string;
  label: string;
  items: SearchItem[];
}

// Roles that live in the resident/office portal rather than staff consoles.
const PORTAL_ROLES = new Set([
  "PROPERTY_OWNER",
  "RESIDENT",
  "FAMILY_MEMBER",
  "TENANT",
  "OFFICE_EMPLOYEE",
  "OFFICE_ADMIN",
  "DEPT_HEAD",
]);

export function hrefFor(type: string, isStaff: boolean, recordId?: string): string {
  const rid = recordId ? `&recordId=${encodeURIComponent(recordId)}` : "";
  if (!isStaff) {
    switch (type) {
      case "complaint": return `/portal?tab=complaints${rid}`;
      case "visitor": return `/portal?tab=visitors${rid}`;
      case "event":
      case "amenity": return `/portal?tab=amenities${rid}`;
      case "announcement": return `/portal?tab=notices${rid}`;
      default: return `/portal?tab=home${rid}`;
    }
  }
  switch (type) {
    case "property": return `/org-admin?tab=properties${rid}`;
    case "complaint": return `/property-admin?tab=complaints${rid}`;
    case "work_order": return `/property-admin?tab=work-orders${rid}`;
    case "event":
    case "announcement":
    case "amenity": return `/property-admin?tab=community${rid}`;
    case "asset": return `/property-admin?tab=assets${rid}`;
    case "visitor": return `/property-admin?tab=visitors${rid}`;
    case "occupant": return `/property-admin?tab=occupants${rid}`;
    case "employee": return `/property-admin?tab=workforce${rid}`;
    case "vendor": return `/org-admin?tab=contracts_vendors${rid}`;
    case "invoice": return `/org-admin?tab=finance${rid}`;
    default: return `/property-admin?tab=dashboard${rid}`;
  }
}

export function GlobalSearch({
  token,
  tenantId,
  roles,
}: {
  token: string | null;
  tenantId: string | null;
  roles: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<SearchGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Monotonic request sequence — a slow earlier response must never
  // overwrite results for a newer query.
  const requestSeq = useRef(0);

  const isStaff = roles.some((r) => !PORTAL_ROLES.has(r));

  // ⌘K / Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setGroups([]);
      setSelected(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  // Debounced search
  useEffect(() => {
    if (!open || !token || !tenantId || query.trim().length < 2) {
      requestSeq.current += 1;
      setGroups([]);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    const seq = ++requestSeq.current;
    const handle = setTimeout(async () => {
      try {
        const res = await apiRequest<{ groups: SearchGroup[] }>(
          `/search?q=${encodeURIComponent(query.trim())}`,
          { token, tenantId }
        );
        if (seq !== requestSeq.current) return; // superseded by a newer query
        setGroups(res.groups);
        setSelected(0);
      } catch {
        if (seq !== requestSeq.current) return;
        setGroups([]);
        setError("Search is unavailable right now. Please try again.");
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [query, open, token, tenantId]);

  const flat = useMemo(
    () => groups.flatMap((g) => g.items.map((item) => ({ group: g, item }))),
    [groups]
  );

  const go = useCallback(
    (type: string, recordId?: string) => {
      setOpen(false);
      router.push(hrefFor(type, isStaff, recordId));
    },
    [isStaff, router]
  );

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(s + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter" && flat[selected]) {
      e.preventDefault();
      go(flat[selected].group.type, flat[selected].item.id);
    }
  };

  // Keep the selected row visible while arrowing.
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-idx="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  if (!token) return null;

  return (
    <>
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => setOpen(true)}
        aria-label="Search (Command K)"
        style={{ gap: 8, color: "var(--text-muted)" }}
      >
        <Search size={14} />
        <span className="search-kbd">⌘K</span>
      </button>

      {open && (
        <div
          className="search-overlay"
          onClick={() => setOpen(false)}
          role="presentation"
        >
          <div
            className="search-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Global search"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="search-input-row">
              <Search size={16} color="var(--text-muted)" />
              <input
                ref={inputRef}
                className="search-input"
                placeholder="Search properties, complaints, events, people…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKey}
                aria-label="Search query"
              />
              {loading && <span className="spin" style={{ width: 14, height: 14, borderWidth: 2, borderColor: "var(--accent)", borderTopColor: "transparent", borderRadius: "50%", animation: "f360-spin 0.8s linear infinite", display: "inline-block" }} />}
              <button type="button" className="toast-close" onClick={() => setOpen(false)} aria-label="Close search">
                <X size={16} />
              </button>
            </div>

            <div className="search-results" ref={listRef}>
              {query.trim().length < 2 && (
                <div className="search-hint">
                  Type at least 2 characters. Results are limited to records you have permission to view.
                </div>
              )}

              {error && <div className="search-hint" role="alert">{error}</div>}

              {query.trim().length >= 2 && !loading && !error && flat.length === 0 && (
                <div className="search-hint">No results for “{query.trim()}”.</div>
              )}

              {groups.map((g) => {
                const startIdx = flat.findIndex((f) => f.group === g && f.item === g.items[0]);
                return (
                  <div key={g.type}>
                    <div className="search-group-label">{g.label}</div>
                    {g.items.map((item, i) => {
                      const idx = startIdx + i;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-idx={idx}
                          className={`search-result ${idx === selected ? "selected" : ""}`}
                          onMouseEnter={() => setSelected(idx)}
                          onClick={() => go(g.type, item.id)}
                        >
                          <Building2 size={14} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: 2 }} />
                          <span style={{ minWidth: 0 }}>
                            <span className="search-result-title">{item.title}</span>
                            <span className="search-result-sub">
                              {item.subtitle}
                              {item.meta ? ` · ${item.meta}` : ""}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className="search-footer">
              <span>↑↓ navigate</span>
              <span>↵ open</span>
              <span>esc close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
