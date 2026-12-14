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
  const [complaints, setComplaints] = useState<Array<{ id: string; ticketNumber: string; title: string; status: string }>>([]);
  const [desks, setDesks] = useState<Array<{ id: string; deskCode: string }>>([]);
  const [rooms, setRooms] = useState<Array<{ id: string; name: string; capacity: number }>>([]);

  const loadData = async () => {
    const [vRes, cRes] = await Promise.all([
      mobileRequest<Array<{ id: string; visitorName: string; qrToken: string; status: string }>>(
        `/visitors?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; ticketNumber: string; title: string; status: string }>>(
        `/complaints?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
    ]);
    setVisitors(vRes);
    setComplaints(cRes);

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
      const res = await mobileRequest<{ qrToken: string }>("/visitors", {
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
      setStatusMsg(`QR Pass generated: ${res.qrToken}`);
      await loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to invite visitor");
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
      await mobileRequest("/operations-security/sos", {
        method: "POST",
        token,
        tenantId,
        body: {
          propertyId: property.id,
          locationLabel: property.name,
          message: "Emergency SOS triggered from FACILITY360 Customer Mobile App",
        },
      });
      setStatusMsg("SOS Alert escalated to site security & property supervisor.");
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
        {visitors.slice(0, 4).map((v) => (
          <Text key={v.id} style={styles.rowText}>• {v.visitorName} — {v.status} ({v.qrToken})</Text>
        ))}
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
        {complaints.slice(0, 4).map((c) => (
          <Text key={c.id} style={styles.rowText}>• {c.ticketNumber}: {c.title} [{c.status}]</Text>
        ))}
      </View>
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
