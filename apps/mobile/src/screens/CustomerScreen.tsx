import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { mobileRequest } from "../lib/mobile-api";

interface PropertyInfo {
  id: string;
  name: string;
  code: string;
  category: string;
}

export function CustomerScreen({
  token,
  tenantId,
  property,
  isOfficeUser,
}: {
  token: string;
  tenantId: string;
  property: PropertyInfo;
  isOfficeUser: boolean;
}) {
  const [visitorName, setVisitorName] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [complaintTitle, setComplaintTitle] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [visitors, setVisitors] = useState<Array<{ id: string; visitorName: string; qrToken: string; status: string }>>([]);
  const [secPasses, setSecPasses] = useState<Array<{ id: string; visitorName: string; qrToken: string; status: string }>>([]);
  const [walkIns, setWalkIns] = useState<Array<{ id: string; visitorName: string; visitorPhone: string; approvalStatus: string }>>([]);
  const [deliveries, setDeliveries] = useState<Array<{ id: string; deliveryCompany: string | null; deliveryCategory: string; status: string; handoverOtp: string | null }>>([]);
  const [complaints, setComplaints] = useState<Array<{ id: string; ticketNumber: string; title: string; status: string }>>([]);
  const [tickets, setTickets] = useState<Array<{ id: string; ticketNumber: string; title: string; status: string; slaStatus?: string | null }>>([]);
  const [kbArticles, setKbArticles] = useState<Array<{ id: string; title: string; summary?: string | null }>>([]);
  const [occSummary, setOccSummary] = useState<{
    occupancies: Array<{ id: string; occupancyCategory: string; status: string; unit?: { unitNumber: string } | null }>;
    households: Array<{ id: string; name?: string | null; members: Array<{ id: string }> }>;
  } | null>(null);
  const [desks, setDesks] = useState<Array<{ id: string; deskCode: string }>>([]);
  const [rooms, setRooms] = useState<Array<{ id: string; name: string; capacity: number }>>([]);
  const [receipts, setReceipts] = useState<Array<{ id: string; receiptNumber: string; amountInr: string; issuedAt: string }>>([]);
  const [alerts, setAlerts] = useState<Array<{ id: string; severity: string; title: string; message: string; isActive: boolean }>>([]);

  const loadData = async () => {
    const [vRes, spRes, wRes, dRes, cRes, tRes, kbRes] = await Promise.all([
      mobileRequest<Array<{ id: string; visitorName: string; qrToken: string; status: string }>>(
        `/visitors?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; visitorName: string; qrToken: string; status: string }>>(
        `/security/passes?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; visitorName: string; visitorPhone: string; approvalStatus: string }>>(
        `/security/walk-ins?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; deliveryCompany: string | null; deliveryCategory: string; status: string; handoverOtp: string | null }>>(
        `/security/deliveries?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; ticketNumber: string; title: string; status: string }>>(
        `/complaints?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; ticketNumber: string; title: string; status: string; slaStatus?: string | null }>>(
        `/tickets?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; title: string; summary?: string | null }>>(
        "/tickets/kb",
        { token, tenantId }
      ).catch(() => []),
    ]);
    setVisitors(vRes);
    setSecPasses(spRes);
    setWalkIns(wRes);
    setDeliveries(dRes);
    setComplaints(cRes);
    setTickets(tRes);
    setKbArticles(kbRes);
    const occRes = await mobileRequest<{
      occupancies: Array<{ id: string; occupancyCategory: string; status: string; unit?: { unitNumber: string } | null }>;
      households: Array<{ id: string; name?: string | null; members: Array<{ id: string }> }>;
    } | null>("/occupancy/my-summary", { token, tenantId }).catch(() => null);
    setOccSummary(occRes);

    const rcptRes = await mobileRequest<Array<{ id: string; receiptNumber: string; amountInr: string; issuedAt: string }>>(
      "/finance/receipts",
      { token, tenantId }
    ).catch(() => []);
    setReceipts(rcptRes);
    const alertRes = await mobileRequest<Array<{ id: string; severity: string; title: string; message: string; isActive: boolean }>>(
      `/community/alerts?propertyId=${property.id}`,
      { token, tenantId }
    ).catch(() => []);
    setAlerts(alertRes.filter((a) => a.isActive));

    if (isOfficeUser) {
      const [dRes, rRes] = await Promise.all([
        mobileRequest<Array<{ id: string; deskCode: string }>>(
          `/workplace/workstations?propertyId=${property.id}`,
          { token, tenantId }
        ).catch(() => []),
        mobileRequest<Array<{ id: string; name: string; capacity: number }>>(
          `/workplace/meeting-rooms?propertyId=${property.id}`,
          { token, tenantId }
        ).catch(() => []),
      ]);
      setDesks(dRes);
      setRooms(rRes);
    }
  };

  useEffect(() => {
    void loadData();
  }, [property.id, isOfficeUser]);

  const inviteVisitor = async () => {
    if (!visitorName.trim() || visitorPhone.trim().length < 7) {
      setStatusMsg("Visitor name and a valid phone number (min 7 digits) are required.");
      return;
    }
    try {
      const res = await mobileRequest<{ qrToken: string }>("/security/passes", {
        method: "POST",
        token,
        tenantId,
        body: {
          propertyId: property.id,
          visitorName: visitorName.trim(),
          visitorPhone: visitorPhone.trim(),
          purpose: isOfficeUser ? "Corporate Meeting" : "Family Guest",
          validFrom: new Date().toISOString(),
          validTo: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
        },
      });
      setVisitorName("");
      setVisitorPhone("");
      setStatusMsg(`Signed QR Pass generated: ${res.qrToken}`);
      await loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to invite visitor");
    }
  };

  const decideWalkIn = async (walkInId: string, decision: "APPROVED" | "REJECTED") => {
    try {
      await mobileRequest(`/security/walk-ins/${walkInId}/decision`, {
        method: "POST",
        token,
        tenantId,
        body: { decision },
      });
      setStatusMsg(`Walk-in visitor ${decision.toLowerCase()}.`);
      await loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Walk-in decision failed");
    }
  };

  const actDelivery = async (deliveryId: string, action: "APPROVE_HANDOVER" | "REFUSE") => {
    try {
      await mobileRequest(`/security/deliveries/${deliveryId}/action`, {
        method: "POST",
        token,
        tenantId,
        body: { action, ...(action === "REFUSE" ? { reason: "Refused via mobile app" } : {}) },
      });
      setStatusMsg(action === "APPROVE_HANDOVER" ? "Delivery handover approved." : "Delivery refused.");
      await loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Delivery action failed");
    }
  };

  const fileComplaint = async () => {
    if (!complaintTitle.trim()) return;
    try {
      const res = await mobileRequest<{ ticketNumber: string }>("/complaints", {
        method: "POST",
        token,
        tenantId,
        body: {
          propertyId: property.id,
          priority: "MEDIUM",
          title: complaintTitle.trim(),
          description: "Submitted via FACILITY360 Mobile App",
        },
      });
      setComplaintTitle("");
      setStatusMsg(`Complaint created: ${res.ticketNumber}`);
      await loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to submit complaint");
    }
  };

  const triggerSos = async () => {
    try {
      await mobileRequest("/security/emergencies/sos", {
        method: "POST",
        token,
        tenantId,
        body: {
          propertyId: property.id,
          emergencyType: "SECURITY_THREAT",
          locationLabel: property.name,
          message: "Emergency SOS triggered from FACILITY360 Customer Mobile App",
          priority: "CRITICAL",
        },
      });
      setStatusMsg("SOS Emergency Alert dispatched to Control Room & responders.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to send SOS");
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {statusMsg && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{statusMsg}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.title}>{isOfficeUser ? "Workplace Quick Actions" : "Resident Home"}</Text>
        <Text style={styles.subtitle}>{property.name} ({property.code})</Text>
        <TouchableOpacity style={styles.sosBtn} onPress={triggerSos}>
          <Text style={styles.sosText}>TRIGGER EMERGENCY SOS</Text>
        </TouchableOpacity>
      </View>

      {isOfficeUser && (
        <View style={styles.card}>
          <Text style={styles.title}>Office Hot Desks ({desks.length}) &amp; Rooms ({rooms.length})</Text>
          {desks.slice(0, 3).map((d) => (
            <Text key={d.id} style={styles.rowText}>• Desk {d.deskCode}</Text>
          ))}
          {rooms.slice(0, 3).map((r) => (
            <Text key={r.id} style={styles.rowText}>• {r.name} (Cap {r.capacity})</Text>
          ))}
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.title}>Visitor QR Pre-Registration</Text>
        <TextInput
          style={styles.input}
          placeholder="Visitor Full Name"
          placeholderTextColor="#64748b"
          value={visitorName}
          onChangeText={setVisitorName}
        />
        <TextInput
          style={styles.input}
          placeholder="Visitor Phone"
          placeholderTextColor="#64748b"
          keyboardType="phone-pad"
          value={visitorPhone}
          onChangeText={setVisitorPhone}
        />
        <TouchableOpacity style={styles.primaryBtn} onPress={inviteVisitor}>
          <Text style={styles.btnText}>Generate Visitor QR Pass</Text>
        </TouchableOpacity>
        {secPasses.slice(0, 4).map((p) => (
          <Text key={p.id} style={styles.rowText}>• {p.visitorName} — {p.status} ({p.qrToken})</Text>
        ))}
        {visitors.slice(0, 2).map((v) => (
          <Text key={v.id} style={styles.rowText}>• [Legacy] {v.visitorName} — {v.status}</Text>
        ))}
        {walkIns.filter((w) => w.approvalStatus === "PENDING").slice(0, 3).map((w) => (
          <View key={w.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
            <Text style={styles.rowText}>Walk-In: {w.visitorName} ({w.visitorPhone})</Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <TouchableOpacity style={[styles.primaryBtn, { paddingHorizontal: 10, paddingVertical: 5, marginBottom: 0 }]} onPress={() => void decideWalkIn(w.id, "APPROVED")}>
                <Text style={styles.btnText}>Approve</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.sosBtn, { paddingHorizontal: 10, paddingVertical: 5 }]} onPress={() => void decideWalkIn(w.id, "REJECTED")}>
                <Text style={styles.btnText}>Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Deliveries &amp; Parcel OTP</Text>
        {deliveries.length === 0 ? (
          <Text style={styles.subtitle}>No active deliveries at gate.</Text>
        ) : (
          deliveries.slice(0, 4).map((d) => (
            <View key={d.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowText}>
                  • {d.deliveryCompany ?? d.deliveryCategory} [{d.status}]
                </Text>
                {d.handoverOtp && d.handoverOtp !== "OTP_PROTECTED" && (
                  <Text style={{ ...styles.rowText, color: "#a7f3d0", fontWeight: "600" }}>
                    Handover OTP: {d.handoverOtp}
                  </Text>
                )}
                {(d.handoverOtp === "OTP_PROTECTED" || d.handoverOtp === "REQUIRED") && (
                  <Text style={{ ...styles.rowText, color: "#fbbf24" }}>
                    Awaiting OTP for handover...
                  </Text>
                )}
              </View>
              {["ARRIVED", "NOTIFIED", "IN_HOLDING", "APPROVED_HANDOVER"].includes(d.status) && (
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <TouchableOpacity style={[styles.primaryBtn, { paddingHorizontal: 10, paddingVertical: 5, marginBottom: 0 }]} onPress={() => void actDelivery(d.id, "APPROVE_HANDOVER")}>
                    <Text style={styles.btnText}>Approve Handover</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.sosBtn, { paddingHorizontal: 10, paddingVertical: 5 }]} onPress={() => void actDelivery(d.id, "REFUSE")}>
                    <Text style={styles.btnText}>Refuse</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Helpdesk &amp; Service Requests</Text>
        <TextInput
          style={styles.input}
          placeholder="Describe maintenance issue"
          placeholderTextColor="#64748b"
          value={complaintTitle}
          onChangeText={setComplaintTitle}
        />
        <TouchableOpacity style={styles.primaryBtn} onPress={fileComplaint}>
          <Text style={styles.btnText}>Submit Request</Text>
        </TouchableOpacity>
        {tickets.slice(0, 4).map((t) => (
          <Text key={t.id} style={styles.rowText}>• {t.ticketNumber}: {t.title} [{t.status}{t.slaStatus ? ` • ${t.slaStatus}` : ""}]</Text>
        ))}
        {complaints.slice(0, 4).map((c) => (
          <Text key={c.id} style={styles.rowText}>• {c.ticketNumber}: {c.title} [{c.status}]</Text>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Knowledge Base &amp; Self-Help</Text>
        {kbArticles.slice(0, 5).map((a) => (
          <Text key={a.id} style={styles.rowText}>• {a.title}{a.summary ? ` — ${a.summary}` : ""}</Text>
        ))}
        {kbArticles.length === 0 && (
          <Text style={styles.subtitle}>No published knowledge articles yet.</Text>
        )}
      </View>

      {occSummary && (occSummary.occupancies.length > 0 || occSummary.households.length > 0) && (
        <View style={styles.card}>
          <Text style={styles.title}>My Occupancy &amp; Household</Text>
          {occSummary.occupancies.map((o) => (
            <Text key={o.id} style={styles.rowText}>• Unit {o.unit?.unitNumber ?? "—"} — {o.occupancyCategory} [{o.status}]</Text>
          ))}
          {occSummary.households.map((h) => (
            <Text key={h.id} style={styles.rowText}>• {h.name ?? "Household"} ({h.members.length} members)</Text>
          ))}
        </View>
      )}

      {alerts.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>Community Alerts</Text>
          {alerts.slice(0, 3).map((a) => (
            <Text key={a.id} style={styles.rowText}>• [{a.severity}] {a.title}: {a.message}</Text>
          ))}
        </View>
      )}

      {receipts.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>My Payment Receipts</Text>
          {receipts.slice(0, 5).map((r) => (
            <Text key={r.id} style={styles.rowText}>
              • {r.receiptNumber} — ₹{Number(r.amountInr).toLocaleString("en-IN")} ({new Date(r.issuedAt).toLocaleDateString("en-IN")})
            </Text>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  card: { backgroundColor: "#111827", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#1f2937" },
  title: { color: "#f8fafc", fontSize: 16, fontWeight: "700", marginBottom: 6 },
  subtitle: { color: "#94a3b8", fontSize: 13, marginBottom: 10 },
  input: { backgroundColor: "#0b1120", color: "#f8fafc", borderWidth: 1, borderColor: "#334155", borderRadius: 8, padding: 10, marginBottom: 10 },
  primaryBtn: { backgroundColor: "#0f766e", borderRadius: 8, padding: 11, alignItems: "center", marginBottom: 8 },
  btnText: { color: "#ffffff", fontWeight: "700", fontSize: 13 },
  sosBtn: { backgroundColor: "#b91c1c", borderRadius: 8, padding: 11, alignItems: "center" },
  sosText: { color: "#ffffff", fontWeight: "800", fontSize: 13 },
  notice: { backgroundColor: "#064e3b", borderRadius: 8, padding: 10 },
  noticeText: { color: "#a7f3d0", fontSize: 13 },
  rowText: { color: "#cbd5e1", fontSize: 13, marginTop: 4 },
});
