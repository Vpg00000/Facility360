"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Building2 } from "lucide-react";
import { registerOrganisationSchema } from "@facility360/validation";
import { apiRequest } from "../../lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    organisationName: "",
    slug: "",
    orgType: "FM_COMPANY",
    gstin: "",
    ownerFullName: "",
    ownerEmail: "",
    ownerPhone: "",
    password: "",
    consentAccepted: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const payload = {
      ...form,
      ownerPhone: form.ownerPhone.trim() || undefined,
      gstin: form.gstin.trim() || undefined,
    };

    const parsed = registerOrganisationSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.errors.map((err) => err.message).join(" • "));
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/auth/register-organisation", {
        method: "POST",
        body: parsed.data,
      });
      setSuccess("Organisation registered on 14-day Trial! Redirecting to Sign In...");
      setTimeout(() => router.push("/login"), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="shell" style={{ maxWidth: 620 }}>
      <Link href="/" className="btn btn-sm" style={{ marginBottom: 24 }}>
        <ArrowLeft size={14} /> Back
      </Link>

      <div className="card" style={{ width: "100%" }}>
        <div className="brand" style={{ marginBottom: 6 }}>
          FACILITY<span>360</span>
        </div>
        <h2 style={{ margin: "6px 0 4px" }}>Register Organisation</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 20px" }}>
          Create an isolated tenant workspace for your facility management firm, residential society, or enterprise portfolio.
        </p>

        {error && (
          <div className="error-box" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}
        {success && (
          <div className="success-box" style={{ marginBottom: 16 }}>
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label className="label">Organisation Name</label>
              <input
                className="input"
                required
                value={form.organisationName}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({
                    ...f,
                    organisationName: val,
                    slug:
                      f.slug ||
                      val
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/(^-|-$)/g, ""),
                  }));
                }}
                placeholder="Acme Facility Services"
              />
            </div>
            <div>
              <label className="label">Tenant Slug</label>
              <input
                className="input"
                required
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="acme-fm"
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label className="label">Organisation Type</label>
              <select
                className="select"
                value={form.orgType}
                onChange={(e) => setForm({ ...form, orgType: e.target.value })}
              >
                <option value="FM_COMPANY">Facility Management Company</option>
                <option value="RESIDENTIAL_SOCIETY">Residential Society / RWA</option>
                <option value="CORPORATE">Corporate / Workplace</option>
                <option value="PROPERTY_DEVELOPER">Property Developer</option>
                <option value="HOSPITALITY">Hospitality / Hotel</option>
              </select>
            </div>
            <div>
              <label className="label">GSTIN (Optional)</label>
              <input
                className="input"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                placeholder="27AABCU9603R1ZM"
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label className="label">Owner Full Name</label>
              <input
                className="input"
                required
                value={form.ownerFullName}
                onChange={(e) => setForm({ ...form, ownerFullName: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Owner Email</label>
              <input
                className="input"
                type="email"
                required
                value={form.ownerEmail}
                onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label className="label">Mobile (Optional, E.164)</label>
              <input
                className="input"
                value={form.ownerPhone}
                onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                placeholder="+919820012345"
              />
            </div>
            <div>
              <label className="label">Password (min 10 chars, mixed + digit)</label>
              <input
                className="input"
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={form.consentAccepted}
              onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
            />
            I accept the Facility360 Terms of Service &amp; DPDP Privacy Notice.
          </label>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Building2 size={15} />
            {submitting ? "Creating Tenant Workspace..." : "Create Organisation"}
          </button>
        </form>
      </div>
    </main>
  );
}
