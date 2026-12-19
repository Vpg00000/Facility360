"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarPlus, Loader2, Plus, Trash2, Vote } from "lucide-react";
import { apiRequest } from "../lib/api";
import { Skeleton } from "./ui";

interface CommunityEvent {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  startsAt: string;
  endsAt: string;
  maxCapacity: number;
  registrationFeeInr: string | number;
  status: string;
  registrations: Array<{ id: string; status: string; qrTicketToken: string }>;
}

interface PollOption {
  id: string;
  label: string;
  _count?: { votes: number };
}

interface CommunityPoll {
  id: string;
  question: string;
  closesAt: string;
  options: PollOption[];
}

const EVENT_CATEGORIES = [
  "FESTIVAL", "CULTURAL", "SPORTS", "FITNESS", "CONFERENCE", "WORKSHOP", "COMMUNITY", "MEETING",
];

const EVENT_STATUSES = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "PUBLISHED", "COMPLETED", "CANCELLED"];

function statusBadge(status: string) {
  if (status === "PUBLISHED") return "badge badge-active";
  if (status === "PENDING_APPROVAL" || status === "APPROVED") return "badge badge-trial";
  if (status === "CANCELLED") return "badge badge-danger";
  return "badge";
}

function toLocalInput(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CommunityManager({
  token,
  tenantId,
  propertyId,
  focusEventId,
}: {
  token: string;
  tenantId: string;
  propertyId: string;
  /** When set (deep link), scroll to and highlight this event. */
  focusEventId?: string | null;
}) {
  const auth = { token, tenantId };
  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [polls, setPolls] = useState<CommunityPoll[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reasonModal, setReasonModal] = useState<{ eventId: string; status: string; label: string } | null>(null);
  const [reasonInput, setReasonInput] = useState("");

  const [eventForm, setEventForm] = useState({
    title: "", description: "", category: "COMMUNITY", location: "",
    startsAt: "", endsAt: "", maxCapacity: 100, registrationFeeInr: 0,
  });
  const [showEventForm, setShowEventForm] = useState(false);

  const [pollForm, setPollForm] = useState({ question: "", closesAt: "", options: ["", ""] });
  const [showPollForm, setShowPollForm] = useState(false);

  const load = useCallback(async () => {
    if (!propertyId) return;
    setLoading(true);
    setError(null);
    try {
      const q = `?propertyId=${propertyId}`;
      const [ev, pl] = await Promise.all([
        apiRequest<CommunityEvent[]>(`/community/events${q}`, auth),
        apiRequest<CommunityPoll[]>(`/community/polls${q}`, auth),
      ]);
      setEvents(ev);
      setPolls(pl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load community data");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId, token, tenantId]);

  useEffect(() => { void load(); }, [load]);

  // Deep-link: scroll to and highlight the focused event once loaded.
  useEffect(() => {
    if (!focusEventId || loading) return;
    const el = document.getElementById(`rec-${focusEventId}`);
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focusEventId, loading, events]);

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const createEvent = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await apiRequest("/community/events", {
        method: "POST",
        ...auth,
        body: {
          propertyId,
          title: eventForm.title,
          description: eventForm.description,
          category: eventForm.category,
          location: eventForm.location,
          startsAt: new Date(eventForm.startsAt).toISOString(),
          endsAt: new Date(eventForm.endsAt).toISOString(),
          maxCapacity: eventForm.maxCapacity,
          registrationFeeInr: eventForm.registrationFeeInr,
        },
      });
      setEventForm({ title: "", description: "", category: "COMMUNITY", location: "", startsAt: "", endsAt: "", maxCapacity: 100, registrationFeeInr: 0 });
      setShowEventForm(false);
    }, "Event submitted for approval.");
  };

  const setEventStatus = (id: string, status: string, reason?: string) =>
    void run(
      () => apiRequest(`/community/events/${id}/status`, { method: "PATCH", ...auth, body: { status, ...(reason !== undefined ? { reason } : {}) } }),
      `Event marked ${status}.`
    );

  const createPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const options = pollForm.options.map((o) => o.trim()).filter(Boolean);
    if (options.length < 2) {
      setError("A poll needs at least two options.");
      return;
    }
    void run(async () => {
      await apiRequest("/community/polls", {
        method: "POST",
        ...auth,
        body: {
          propertyId,
          question: pollForm.question,
          closesAt: new Date(pollForm.closesAt).toISOString(),
          options,
        },
      });
      setPollForm({ question: "", closesAt: "", options: ["", ""] });
      setShowPollForm(false);
    }, "Poll published.");
  };

  if (loading) {
    return (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 16 }}>
        {[0, 1].map((i) => (
          <div key={i} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Skeleton width="50%" height={16} />
            <Skeleton width="100%" height={12} />
            <Skeleton width="80%" height={12} />
            <Skeleton width="100%" height={90} radius={10} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 16 }}>
      {error && <div className="error-box" style={{ gridColumn: "1 / -1" }}>{error}</div>}
      {notice && <div className="success-box" style={{ gridColumn: "1 / -1" }}>{notice}</div>}

      {/* ---------- EVENTS ---------- */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}><CalendarPlus size={15} /> Events</h3>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowEventForm((s) => !s)}>
            <Plus size={14} /> New Event
          </button>
        </div>

        {showEventForm && (
          <form onSubmit={createEvent} style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14, padding: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg)" }}>
            <input className="input" placeholder="Event title" required value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} />
            <textarea className="input" rows={2} placeholder="Description" required value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} />
            <div className="grid-2">
              <select className="select" value={eventForm.category} onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}>
                {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>)}
              </select>
              <input className="input" placeholder="Venue / location" required value={eventForm.location} onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })} />
            </div>
            <div className="grid-2">
              <label className="label" style={{ margin: 0 }}>Starts<input className="input" type="datetime-local" required value={eventForm.startsAt} onChange={(e) => setEventForm({ ...eventForm, startsAt: e.target.value })} /></label>
              <label className="label" style={{ margin: 0 }}>Ends<input className="input" type="datetime-local" required value={eventForm.endsAt} onChange={(e) => setEventForm({ ...eventForm, endsAt: e.target.value })} /></label>
            </div>
            <div className="grid-2">
              <label className="label" style={{ margin: 0 }}>Capacity<input className="input" type="number" min={1} required value={eventForm.maxCapacity} onChange={(e) => setEventForm({ ...eventForm, maxCapacity: Number(e.target.value) })} /></label>
              <label className="label" style={{ margin: 0 }}>Fee ₹ (0 = free)<input className="input" type="number" min={0} value={eventForm.registrationFeeInr} onChange={(e) => setEventForm({ ...eventForm, registrationFeeInr: Number(e.target.value) })} /></label>
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowEventForm(false)}>Cancel</button>
              <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>Submit for Approval</button>
            </div>
          </form>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {events.length === 0 && <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No events yet.</div>}
          {events.map((ev) => (
            <div key={ev.id} id={focusEventId === ev.id ? `rec-${ev.id}` : undefined} className={focusEventId === ev.id ? "record-hit" : undefined} style={{ padding: 10, border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <strong>{ev.title}</strong>
                <span className={statusBadge(ev.status)}>{ev.status.replace(/_/g, " ")}</span>
              </div>
              <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 4 }}>
                {ev.category} · {ev.location} · {new Date(ev.startsAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {ev.registrations.length}/{ev.maxCapacity} registered
              </div>
              <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                {ev.status === "PENDING_APPROVAL" && (
                  <>
                    <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => setEventStatus(ev.id, "APPROVED", "")}>Approve</button>
                    <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => {
                      setReasonInput("");
                      setReasonModal({ eventId: ev.id, status: "REJECTED", label: "Rejection reason (shown to the organiser)" });
                    }}>Reject</button>
                  </>
                )}
                {ev.status === "APPROVED" && (
                  <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => setEventStatus(ev.id, "PUBLISHED", "")}>Publish</button>
                )}
                {ev.status === "PUBLISHED" && (
                  <>
                    <button type="button" className="btn btn-sm" disabled={busy} onClick={() => setEventStatus(ev.id, "COMPLETED", "")}>Mark Completed</button>
                    <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => {
                      setReasonInput("");
                      setReasonModal({ eventId: ev.id, status: "CANCELLED", label: "Cancellation reason" });
                    }}>Cancel Event</button>
                  </>
                )}
                {ev.status === "DRAFT" && (
                  <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => {
                    setReasonInput("");
                    setReasonModal({ eventId: ev.id, status: "CANCELLED", label: "Cancellation reason" });
                  }}>Cancel Draft</button>
                )}
              </div>
            </div>
          ))}
        </div>
        {reasonModal && (
          <div style={{ marginTop: 12, padding: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg)" }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>{reasonModal.label}</div>
            <div style={{ display: "flex", gap: 8 }}>
              <input className="input" value={reasonInput} onChange={(e) => setReasonInput(e.target.value)} placeholder="Enter reason..." />
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={busy}
                onClick={() => {
                  const target = reasonModal;
                  setReasonModal(null);
                  void setEventStatus(target.eventId, target.status, reasonInput);
                }}
              >
                Confirm
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setReasonModal(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ---------- POLLS ---------- */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}><Vote size={15} /> Polls</h3>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowPollForm((s) => !s)}>
            <Plus size={14} /> New Poll
          </button>
        </div>

        {showPollForm && (
          <form onSubmit={createPoll} style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14, padding: 12, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg)" }}>
            <input className="input" placeholder="Poll question" required minLength={5} value={pollForm.question} onChange={(e) => setPollForm({ ...pollForm, question: e.target.value })} />
            {pollForm.options.map((opt, i) => (
              <div key={i} style={{ display: "flex", gap: 8 }}>
                <input className="input" placeholder={`Option ${i + 1}`} value={opt} onChange={(e) => setPollForm({ ...pollForm, options: pollForm.options.map((o, j) => (j === i ? e.target.value : o)) })} />
                {pollForm.options.length > 2 && (
                  <button type="button" className="btn btn-sm" aria-label="Remove option" onClick={() => setPollForm({ ...pollForm, options: pollForm.options.filter((_, j) => j !== i) })}>
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
            {pollForm.options.length < 10 && (
              <button type="button" className="btn btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setPollForm({ ...pollForm, options: [...pollForm.options, ""] })}>
                <Plus size={14} /> Add option
              </button>
            )}
            <label className="label" style={{ margin: 0 }}>Closes at<input className="input" type="datetime-local" required value={pollForm.closesAt} onChange={(e) => setPollForm({ ...pollForm, closesAt: e.target.value })} /></label>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowPollForm(false)}>Cancel</button>
              <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>Publish Poll</button>
            </div>
          </form>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {polls.length === 0 && <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No polls yet.</div>}
          {polls.map((p) => (
            <div key={p.id} style={{ padding: 10, border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}>
              <div style={{ fontWeight: 600 }}>{p.question}</div>
              <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 2 }}>
                Closes {new Date(p.closesAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </div>
              <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 3 }}>
                {p.options.map((o) => (
                  <div key={o.id} style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    • {o.label} <span>({o._count?.votes ?? 0} votes)</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
