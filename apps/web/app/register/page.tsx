"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Building2, CheckCircle2, MailCheck, Save, ShieldCheck } from "lucide-react";
import { ORGANISATION_TYPE_CATALOGUE, OrganisationTypeCode } from "@facility360/shared-types";
import { registerOrganisationSchema } from "@facility360/validation";
import { apiRequest } from "../../lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [draftToken, setDraftToken] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    organisationName: "",
    displayName: "",
    legalName: "",
    slug: "",
    orgType: OrganisationTypeCode.FM_COMPANY as string,
    businessType: "",
    registrationNumber: "",
    gstin: "",
    pan: "",
    officialEmail: "",
    officialPhone: "",
    website: "",
    contactPersonName: "",
    description: "",
    expectedPropertyCount: "",
    expectedUserCount: "",
    operationalScale: "Multi-Site",
    regLine1: "",
    regCity: "",
    regState: "",
    regCountry: "India",
    regPostalCode: "",
    ownerFullName: "",
    ownerEmail: "",
    ownerPhone: "",
    password: "",
    submitForReview: false,
    consentAccepted: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Resume saved draft from ?draft=<token>
  useEffect(() => {
    const tokenParam = new URLSearchParams(window.location.search).get("draft");
    if (!tokenParam) return;
    setDraftToken(tokenParam);
    apiRequest<{
      emailVerified: boolean;
      payload: Partial<typeof form>;
    }>(`/auth/registration-drafts/current?token=${encodeURIComponent(tokenParam)}`)
      .then((res) => {
        setEmailVerified(res.emailVerified);
        if (res.payload && typeof res.payload === "object") {
          setForm((prev) => ({ ...prev, ...res.payload }));
          setNotice("Resumed saved onboarding draft.");
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Could not load saved registration draft");
      });
  }, []);

  const selectedTypeMeta =
    ORGANISATION_TYPE_CATALOGUE.find((c) => c.code === form.orgType) ??
    ORGANISATION_TYPE_CATALOGUE[0];

  const handleSaveDraft = async () => {
    setError(null);
    setNotice(null);
    setSavingDraft(true);
    try {
      const safePayload = { ...form, password: "" };
      const res = await apiRequest<{
        draftToken: string;
        emailVerified: boolean;
      }>("/auth/registration-drafts", {
        method: "POST",
        body: {
          draftToken: draftToken ?? undefined,
          organisationName: form.organisationName.trim() || undefined,
          slug: form.slug.trim() || undefined,
          orgType: form.orgType || undefined,
          ownerEmail: form.ownerEmail.trim() || undefined,
          payload: safePayload,
        },
      });
      setDraftToken(res.draftToken);
      setEmailVerified(res.emailVerified);
      window.history.replaceState(null, "", `/register?draft=${encodeURIComponent(res.draftToken)}`);
      setNotice("Draft saved! You can bookmark this page URL to resume onboarding anytime within 7 days.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save draft");
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSendVerification = async () => {
    setError(null);
    setNotice(null);
    let activeToken = draftToken;
    if (!activeToken) {
      if (!form.ownerEmail.trim()) {
        setError("Enter Owner Email first to request verification code.");
        return;
      }
      const res = await apiRequest<{ draftToken: string }>("/auth/registration-drafts", {
        method: "POST",
        body: {
          organisationName: form.organisationName.trim() || undefined,
          slug: form.slug.trim() || undefined,
          orgType: form.orgType || undefined,
          ownerEmail: form.ownerEmail.trim(),
          payload: { ...form, password: "" },
        },
      });
      activeToken = res.draftToken;
      setDraftToken(activeToken);
    }

    try {
      const res = await apiRequest<{
        email: string;
        deliveryStatus: string;
        devPreviewCode?: string;
      }>("/auth/registration-drafts/send-verification", {
        method: "POST",
        body: { draftToken: activeToken },
      });
      setDevPreviewCode(res.devPreviewCode ?? null);
      setNotice(
        res.deliveryStatus === "QUEUED"
          ? `Verification code sent to ${res.email}.`
          : `SMTP email is not configured in this environment. Dev verification code: ${res.devPreviewCode}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code");
    }
  };

  const handleVerifyEmailCode = async () => {
    if (!draftToken) return;
    setError(null);
    try {
      const res = await apiRequest<{ emailVerified: boolean }>("/auth/registration-drafts/verify-email", {
        method: "POST",
        body: { draftToken, code: verificationCode },
      });
      setEmailVerified(res.emailVerified);
      setNotice("Owner email verified.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification code invalid");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const registeredAddress =
      form.regLine1.trim() && form.regCity.trim() && form.regState.trim() && form.regPostalCode.trim()
        ? {
            line1: form.regLine1.trim(),
            city: form.regCity.trim(),
            state: form.regState.trim(),
            country: form.regCountry.trim() || "India",
            postalCode: form.regPostalCode.trim(),
          }
        : undefined;

    const payload = {
      organisationName: form.organisationName.trim(),
      displayName: form.displayName.trim() || undefined,
      legalName: form.legalName.trim() || undefined,
      slug: form.slug.trim().toLowerCase(),
      orgType: form.orgType,
      businessType: form.businessType.trim() || undefined,
      registrationNumber: form.registrationNumber.trim() || undefined,
      gstin: form.gstin.trim() || undefined,
      pan: form.pan.trim().toUpperCase() || undefined,
      registeredAddress,
      officialEmail: form.officialEmail.trim() || undefined,
      officialPhone: form.officialPhone.trim() || undefined,
      website: form.website.trim() || undefined,
      contactPersonName: form.contactPersonName.trim() || undefined,
      description: form.description.trim() || undefined,
      expectedPropertyCount: form.expectedPropertyCount ? Number(form.expectedPropertyCount) : undefined,
      expectedUserCount: form.expectedUserCount ? Number(form.expectedUserCount) : undefined,
      operationalScale: form.operationalScale.trim() || undefined,
      submitForReview: form.submitForReview,
      draftToken: draftToken ?? undefined,
      ownerFullName: form.ownerFullName.trim(),
      ownerEmail: form.ownerEmail.trim(),
      ownerPhone: form.ownerPhone.trim() || undefined,
      password: form.password,
      consentAccepted: form.consentAccepted,
    };

    const parsed = registerOrganisationSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.errors.map((err) => `${err.path.join(".")}: ${err.message}`).join(" • "));
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/auth/register-organisation", {
        method: "POST",
        body: parsed.data,
      });
      setSuccess(
        form.submitForReview
          ? "Organisation application submitted for KYC verification! Redirecting to Sign In..."
          : "Organisation registered on 14-day Trial! Redirecting to Sign In..."
      );
      setTimeout(() => router.push("/login"), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="shell" style={{ maxWidth: 760 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <Link href="/" className="btn btn-sm">
          <ArrowLeft size={14} /> Back
        </Link>
        <button type="button" className="btn btn-sm" onClick={handleSaveDraft} disabled={savingDraft}>
          <Save size={14} /> {savingDraft ? "Saving..." : "Save Draft"}
        </button>
      </div>

      <div className="card" style={{ width: "100%" }}>
        <div className="brand" style={{ marginBottom: 6 }}>
          FACILITY<span>360</span>
        </div>
        <h2 style={{ margin: "6px 0 4px" }}>Organisation Onboarding</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 16px" }}>
          Register an independent customer tenant workspace with configurable business hierarchy, subdomain provisioning, and KYC lifecycle tracking.
        </p>

        {/* Stepper */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
          {[
            { id: 1, label: "1. Identity & Type" },
            { id: 2, label: "2. Legal & Addresses" },
            { id: 3, label: "3. Owner & Verify" },
            { id: 4, label: "4. Mode & Launch" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`btn btn-sm ${step === item.id ? "btn-primary" : ""}`}
              onClick={() => setStep(item.id as 1 | 2 | 3 | 4)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error && <div className="error-box" style={{ marginBottom: 14 }}>{error}</div>}
        {notice && <div className="success-box" style={{ marginBottom: 14 }}>{notice}</div>}
        {success && <div className="success-box" style={{ marginBottom: 14 }}>{success}</div>}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {step === 1 && (
            <>
              <div className="grid-2">
                <div>
                  <label className="label">Organisation Name *</label>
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
                    placeholder="Apex Facility Management Pvt Ltd"
                  />
                </div>
                <div>
                  <label className="label">Tenant Subdomain Slug *</label>
                  <input
                    className="input"
                    required
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })}
                    placeholder="apex-fm"
                  />
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                    Workspace URL: <code>{form.slug || "your-slug"}.360facility.com</code>
                  </div>
                </div>
              </div>

              <div className="grid-2">
                <div>
                  <label className="label">Organisation Type *</label>
                  <select
                    className="select"
                    value={form.orgType}
                    onChange={(e) => setForm({ ...form, orgType: e.target.value })}
                  >
                    {ORGANISATION_TYPE_CATALOGUE.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                    {selectedTypeMeta.description}
                  </div>
                </div>
                <div>
                  <label className="label">Trading / Display Name</label>
                  <input
                    className="input"
                    value={form.displayName}
                    onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                    placeholder="Apex IFM"
                  />
                </div>
              </div>

              <div>
                <label className="label">Business Description</label>
                <textarea
                  className="input"
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional overview of properties and operations managed"
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-primary" onClick={() => setStep(2)}>
                  Next: Legal &amp; Addresses →
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid-2">
                <div>
                  <label className="label">Registered Legal Name</label>
                  <input
                    className="input"
                    value={form.legalName}
                    onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Registration / CIN / Society Reg No.</label>
                  <input
                    className="input"
                    value={form.registrationNumber}
                    onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid-2">
                <div>
                  <label className="label">GSTIN {selectedTypeMeta.requiresTaxId ? "(Recommended)" : "(Optional)"}</label>
                  <input
                    className="input"
                    value={form.gstin}
                    onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    placeholder="27AABCU9603R1ZM"
                  />
                </div>
                <div>
                  <label className="label">PAN (Optional)</label>
                  <input
                    className="input"
                    value={form.pan}
                    onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                    placeholder="AABCU9603R"
                  />
                </div>
              </div>

              <div className="grid-2">
                <div>
                  <label className="label">Official Organisation Email</label>
                  <input
                    className="input"
                    type="email"
                    value={form.officialEmail}
                    onChange={(e) => setForm({ ...form, officialEmail: e.target.value })}
                    placeholder="ops@company.com"
                  />
                </div>
                <div>
                  <label className="label">Website</label>
                  <input
                    className="input"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    placeholder="https://company.com"
                  />
                </div>
              </div>

              <div className="grid-2">
                <div>
                  <label className="label">Expected Properties</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={form.expectedPropertyCount}
                    onChange={(e) => setForm({ ...form, expectedPropertyCount: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Expected Users / Workforce</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={form.expectedUserCount}
                    onChange={(e) => setForm({ ...form, expectedUserCount: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Registered Address (Optional)</div>
                <div className="grid-2">
                  <input
                    className="input"
                    placeholder="Address Line 1"
                    value={form.regLine1}
                    onChange={(e) => setForm({ ...form, regLine1: e.target.value })}
                  />
                  <input
                    className="input"
                    placeholder="City"
                    value={form.regCity}
                    onChange={(e) => setForm({ ...form, regCity: e.target.value })}
                  />
                  <input
                    className="input"
                    placeholder="State"
                    value={form.regState}
                    onChange={(e) => setForm({ ...form, regState: e.target.value })}
                  />
                  <input
                    className="input"
                    placeholder="Postal Code"
                    value={form.regPostalCode}
                    onChange={(e) => setForm({ ...form, regPostalCode: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <button type="button" className="btn" onClick={() => setStep(1)}>← Previous</button>
                <button type="button" className="btn btn-primary" onClick={() => setStep(3)}>Next: Owner Account →</button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="grid-2">
                <div>
                  <label className="label">Primary Owner Full Name *</label>
                  <input
                    className="input"
                    required
                    value={form.ownerFullName}
                    onChange={(e) => setForm({ ...form, ownerFullName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Primary Owner Email *</label>
                  <input
                    className="input"
                    type="email"
                    required
                    value={form.ownerEmail}
                    onChange={(e) => {
                      setForm({ ...form, ownerEmail: e.target.value });
                      setEmailVerified(false);
                    }}
                  />
                </div>
              </div>

              <div className="card" style={{ background: "var(--bg)", padding: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div style={{ fontSize: 12 }}>
                    <strong>Email Verification (Recommended): </strong>
                    {emailVerified ? (
                      <span className="badge badge-active"><CheckCircle2 size={12} /> Verified</span>
                    ) : (
                      <span style={{ color: "var(--text-muted)" }}>Pending verification</span>
                    )}
                  </div>
                  <button type="button" className="btn btn-sm" onClick={handleSendVerification}>
                    <MailCheck size={14} /> Send Verification Code
                  </button>
                </div>
                {(devPreviewCode || (!emailVerified && draftToken)) && (
                  <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                    <input
                      className="input"
                      placeholder="Enter 6-digit code"
                      value={verificationCode}
                      onChange={(e) => setVerificationCode(e.target.value)}
                    />
                    <button type="button" className="btn btn-sm btn-primary" onClick={handleVerifyEmailCode}>
                      Verify Code
                    </button>
                  </div>
                )}
              </div>

              <div className="grid-2">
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
                  <label className="label">Password (min 10 chars, mixed + digit) *</label>
                  <input
                    className="input"
                    type="password"
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <button type="button" className="btn" onClick={() => setStep(2)}>← Previous</button>
                <button type="button" className="btn btn-primary" onClick={() => setStep(4)}>Next: Review &amp; Launch →</button>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div className="card" style={{ background: "var(--bg)", fontSize: 13 }}>
                <div><strong>Organisation:</strong> {form.organisationName || "—"} (<code>{form.slug || "—"}.360facility.com</code>)</div>
                <div><strong>Type:</strong> {selectedTypeMeta.label}</div>
                <div><strong>Recommended KYC Docs:</strong> {selectedTypeMeta.recommendedKycDocs.join(", ")}</div>
                <div><strong>Primary Owner:</strong> {form.ownerFullName || "—"} ({form.ownerEmail || "—"})</div>
              </div>

              <div className="grid-2">
                <label className="card" style={{ cursor: "pointer", borderColor: !form.submitForReview ? "var(--accent)" : "var(--border)" }}>
                  <input
                    type="radio"
                    name="onboardMode"
                    checked={!form.submitForReview}
                    onChange={() => setForm({ ...form, submitForReview: false })}
                  />{" "}
                  <strong>Instant 14-Day Trial Workspace</strong>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                    Provisions immediately in TRIAL mode; upload KYC docs later inside Org Admin.
                  </div>
                </label>
                <label className="card" style={{ cursor: "pointer", borderColor: form.submitForReview ? "var(--accent)" : "var(--border)" }}>
                  <input
                    type="radio"
                    name="onboardMode"
                    checked={form.submitForReview}
                    onChange={() => setForm({ ...form, submitForReview: true })}
                  />{" "}
                  <strong>Submit for Platform KYC Verification</strong>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                    Starts in PENDING_VERIFICATION so you upload KYC documents before operational launch.
                  </div>
                </label>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={form.consentAccepted}
                  onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
                />
                I accept the Facility360 Terms of Service &amp; DPDP Privacy Notice.
              </label>

              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <button type="button" className="btn" onClick={() => setStep(3)}>← Previous</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {form.submitForReview ? <ShieldCheck size={15} /> : <Building2 size={15} />}
                  {submitting
                    ? "Provisioning Tenant..."
                    : form.submitForReview
                      ? "Submit Organisation for Verification"
                      : "Create Trial Organisation"}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </main>
  );
}
