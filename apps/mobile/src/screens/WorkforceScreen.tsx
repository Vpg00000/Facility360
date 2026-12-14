import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Location from "expo-location";
import { MobileExperience } from "@facility360/mobile-sdk";
import { enqueueOrSyncAction, mobileOfflineQueue, mobileRequest } from "../lib/mobile-api";

interface PropertyInfo {
  id: string;
  name: string;
  code: string;
}

export function WorkforceScreen({
  token,
  tenantId,
  property,
  experience,
  onQueueChanged,
}: {
  token: string;
  tenantId: string;
  property: PropertyInfo;
  experience: MobileExperience;
  onQueueChanged: () => Promise<void>;
}) {
  const [offlineSim, setOfflineSim] = useState(false);
  const [patrolQr, setPatrolQr] = useState("");
  const [signatureName, setSignatureName] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [workOrders, setWorkOrders] = useState<Array<{ id: string; woNumber: string; title: string; status: string }>>([]);
  const [zones, setZones] = useState<Array<{ id: string; name: string; floorLabel: string }>>([]);

  const loadTasks = async () => {
    const [woRes, hkRes] = await Promise.all([
      mobileRequest<Array<{ id: string; woNumber: string; title: string; status: string }>>(
        `/work-orders?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; name: string; floorLabel: string }>>(
        `/housekeeping/zones?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
    ]);
    setWorkOrders(woRes);
    setZones(hkRes);
  };

  useEffect(() => {
    void loadTasks();
  }, [property.id]);

  const checkInGeoAttendance = async () => {
    try {
      // Never fabricate coordinates: geo fields are only sent when the device
      // actually produced a position fix. Otherwise the check-in is recorded
      // as MANUAL so supervisors know it was not location-verified.
      let geoLat: number | undefined;
      let geoLng: number | undefined;
      let verificationMethod: "GEO" | "MANUAL" = "MANUAL";

      const perm = await Location.requestForegroundPermissionsAsync().catch(() => ({ status: "denied" as const }));
      if (perm.status === "granted") {
        try {
          const pos = await Location.getCurrentPositionAsync({});
          geoLat = pos.coords.latitude;
          geoLng = pos.coords.longitude;
          verificationMethod = "GEO";
        } catch {
          // Position unavailable — fall through to MANUAL check-in
        }
      }

      const res = await enqueueOrSyncAction({
        token,
        tenantId,
        actionType: "ATTENDANCE_CHECKIN",
        forceOffline: offlineSim,
        payload: {
          propertyId: property.id,
          ...(geoLat !== undefined ? { geoLat, geoLng } : {}),
          verificationMethod,
        },
      });
      await onQueueChanged();
      setStatusMsg(
        res.queuedOffline
          ? verificationMethod === "GEO"
            ? "Offline mode: Geo-attendance check-in queued for background sync."
            : "Offline mode: Manual attendance check-in queued for background sync."
          : verificationMethod === "GEO"
            ? "Geo-attendance check-in synced to server."
            : "Manual attendance check-in synced to server (location permission not granted)."
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Attendance check-in failed");
    }
  };

  const completeWorkOrder = async (workOrderId: string) => {
    try {
      const res = await enqueueOrSyncAction({
        token,
        tenantId,
        actionType: "WORK_ORDER_UPDATE",
        forceOffline: offlineSim,
        payload: {
          workOrderId,
          status: "PENDING_VERIFICATION",
          completionNotes: signatureName
            ? `Work completed on mobile. Digital Sign-off: ${signatureName}`
            : "Work completed via Workforce Mobile — pending supervisor verification",
        },
      });
      await onQueueChanged();
      if (!res.queuedOffline) await loadTasks();
      setStatusMsg(
        res.queuedOffline
          ? "Work order submission queued offline."
          : "Work order submitted for supervisor verification."
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Work order update failed");
    }
  };

  const scanPatrol = async () => {
    if (!patrolQr.trim()) return;
    try {
      const res = await enqueueOrSyncAction({
        token,
        tenantId,
        actionType: "PATROL_SCAN",
        forceOffline: offlineSim,
        payload: {
          qrToken: patrolQr.trim(),
          notes: "QR Patrol scan verified on guard mobile",
        },
      });
      setPatrolQr("");
      await onQueueChanged();
      setStatusMsg(res.queuedOffline ? "Patrol scan queued offline." : "Patrol scan verified.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Patrol scan failed");
    }
  };

  const syncNow = async () => {
    try {
      const res = await mobileOfflineQueue.flush(async (mutations) =>
        mobileRequest("/mobile/sync/batch", {
          method: "POST",
          token,
          tenantId,
          body: { mutations },
        })
      );
      await onQueueChanged();
      await loadTasks();
      setStatusMsg(`Sync complete: ${res.syncedCount} synced, ${res.conflictCount} conflicts, ${res.pendingCount} pending.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Sync failed");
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
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Offline Field Capture Mode</Text>
          <Switch value={offlineSim} onValueChange={setOfflineSim} />
        </View>
        <TouchableOpacity style={styles.secondaryBtn} onPress={syncNow}>
          <Text style={styles.btnText}>Flush &amp; Sync Offline Queue Now</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Location-Aware Shift Attendance</Text>
        <Text style={styles.subtitle}>{property.name} ({experience})</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={checkInGeoAttendance}>
          <Text style={styles.btnText}>Capture Attendance Check-In</Text>
        </TouchableOpacity>
      </View>

      {experience === "GUARD_RECEPTION" ? (
        <View style={styles.card}>
          <Text style={styles.title}>Guard QR Checkpoint Patrol</Text>
          <TextInput
            style={styles.input}
            placeholder="Scan or enter Checkpoint QR Token"
            placeholderTextColor="#64748b"
            value={patrolQr}
            onChangeText={setPatrolQr}
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={scanPatrol}>
            <Text style={styles.btnText}>Verify Patrol Checkpoint</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.title}>Assigned Work Orders ({workOrders.length}) &amp; HK Zones ({zones.length})</Text>
          <TextInput
            style={styles.input}
            placeholder="Digital Signature / Sign-off Name"
            placeholderTextColor="#64748b"
            value={signatureName}
            onChangeText={setSignatureName}
          />
          {workOrders.slice(0, 5).map((wo) => (
            <View key={wo.id} style={styles.woRow}>
              <Text style={styles.rowText}>{wo.woNumber}: {wo.title} [{wo.status}]</Text>
              {wo.status !== "COMPLETED" && (
                <TouchableOpacity style={styles.smallBtn} onPress={() => completeWorkOrder(wo.id)}>
                  <Text style={styles.btnText}>Submit for Verification</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  card: { backgroundColor: "#111827", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#1f2937" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  title: { color: "#f8fafc", fontSize: 16, fontWeight: "700", marginBottom: 6 },
  subtitle: { color: "#94a3b8", fontSize: 13, marginBottom: 10 },
  input: { backgroundColor: "#0b1120", color: "#f8fafc", borderWidth: 1, borderColor: "#334155", borderRadius: 8, padding: 10, marginBottom: 10 },
  primaryBtn: { backgroundColor: "#0f766e", borderRadius: 8, padding: 11, alignItems: "center" },
  secondaryBtn: { backgroundColor: "#1d4ed8", borderRadius: 8, padding: 10, alignItems: "center" },
  smallBtn: { backgroundColor: "#0f766e", borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  btnText: { color: "#ffffff", fontWeight: "700", fontSize: 13 },
  notice: { backgroundColor: "#064e3b", borderRadius: 8, padding: 10 },
  noticeText: { color: "#a7f3d0", fontSize: 13 },
  woRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: "#1f2937" },
  rowText: { color: "#cbd5e1", fontSize: 13, flex: 1, marginRight: 8 },
});
