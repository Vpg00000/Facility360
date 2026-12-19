import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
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
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [scannerMode, setScannerMode] = useState<"VISITOR" | "PATROL" | "ASSET" | null>(null);
  const [scannedAsset, setScannedAsset] = useState<{ id: string; assetCode: string | null; name: string; category: string; locationLabel: string; lifecycleStatus: string } | null>(null);
  const [scanCooldown, setScanCooldown] = useState(false);

  const [visitorQr, setVisitorQr] = useState("");
  const [patrolQr, setPatrolQr] = useState("");
  const [signatureName, setSignatureName] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [workOrders, setWorkOrders] = useState<Array<{ id: string; woNumber: string; title: string; status: string }>>([]);
  const [zones, setZones] = useState<Array<{ id: string; name: string; floorLabel: string }>>([]);
  const [hkTasks, setHkTasks] = useState<Array<{ id: string; zoneId: string; status: string; rejectionReason?: string | null }>>([]);
  const [rosterCount, setRosterCount] = useState<number>(0);
  const [docUtilSummary, setDocUtilSummary] = useState<{ docsPending: number; metersActive: number }>({ docsPending: 0, metersActive: 0 });
  const [unreadAlerts, setUnreadAlerts] = useState<number>(0);

  // Maintenance (technician) state
  const [checklistItems, setChecklistItems] = useState<Array<{ step: string; done: boolean }>>([]);
  const [checklistStep, setChecklistStep] = useState("");
  const [activeWorkOrderId, setActiveWorkOrderId] = useState("");
  const [meterReadingValue, setMeterReadingValue] = useState("");
  const [meterId, setMeterId] = useState("");
  const [dispatchId, setDispatchId] = useState("");
  const [maintenanceMsg, setMaintenanceMsg] = useState<string | null>(null);

  // Guard Operations data
  const [gates, setGates] = useState<Array<{ id: string; name: string; code: string; status: string }>>([]);
  const [shifts, setShifts] = useState<Array<{ id: string; shiftType: string; status: string }>>([]);
  const [hierarchyCount, setHierarchyCount] = useState(0);
  const [spaceCount, setSpaceCount] = useState(0);
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [deliveryCompany, setDeliveryCompany] = useState("");
  const [handoverNotes, setHandoverNotes] = useState("");
  const [incidentDesc, setIncidentDesc] = useState("");
  const [itemLookupCode, setItemLookupCode] = useState("");
  const [itemLookupResult, setItemLookupResult] = useState<string | null>(null);
  const [activePermits, setActivePermits] = useState<Array<{ id: string; permitNumber: string; permitType: string; status: string }>>([]);

  const isSecurityExperience =
    experience === "GUARD_RECEPTION" || experience === "SUPERVISOR";

  const loadTasks = async () => {
    const [woRes, hkRes, hkTaskRes, ssRes, gRes, sRes] = await Promise.all([
      mobileRequest<Array<{ id: string; woNumber: string; title: string; status: string }>>(
        `/work-orders?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; name: string; floorLabel: string }>>(
        `/housekeeping/zones?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string; zoneId: string; status: string; rejectionReason?: string | null }>>(
        `/housekeeping/tasks?propertyId=${property.id}`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<{ upcomingRoster?: Array<{ id: string }> }>(
        `/workforce-ops/self-service`,
        { token, tenantId }
      ).catch(() => ({ upcomingRoster: [] })),
      isSecurityExperience
        ? mobileRequest<Array<{ id: string; name: string; code: string; status: string }>>(
            `/security/gates?propertyId=${property.id}`,
            { token, tenantId }
          ).catch(() => [])
        : Promise.resolve([]),
      isSecurityExperience
        ? mobileRequest<Array<{ id: string; shiftType: string; status: string }>>(
            `/security/shifts?propertyId=${property.id}`,
            { token, tenantId }
          ).catch(() => [])
        : Promise.resolve([]),
    ]);
    setWorkOrders(woRes);
    setZones(hkRes);
    setHkTasks(hkTaskRes);
    setRosterCount(ssRes?.upcomingRoster?.length ?? 0);
    setGates(gRes);
    setShifts(sRes);
    const ptwRes = await mobileRequest<Array<{ id: string; permitNumber: string; permitType: string; status: string }>>(
      `/enterprise/permits?propertyId=${property.id}`,
      { token, tenantId }
    ).catch(() => []);
    setActivePermits(ptwRes);
    const [docSum, utilSum] = await Promise.all([
      mobileRequest<{ pendingReview?: number }>("/documents/summary", { token, tenantId }).catch(() => null),
      mobileRequest<{ meters?: number }>(`/utilities/summary?propertyId=${property.id}`, { token, tenantId }).catch(() => null),
    ]);
    setDocUtilSummary({ docsPending: docSum?.pendingReview ?? 0, metersActive: utilSum?.meters ?? 0 });
    const unreadRes = await mobileRequest<{ unread?: number }>("/communication/unread-count", { token, tenantId }).catch(() => null);
    setUnreadAlerts(unreadRes?.unread ?? 0);
    const [hRes, spRes] = await Promise.all([
      mobileRequest<{ nodes?: Array<{ id: string }>; structureNodes?: Array<{ id: string }> } | Array<{ id: string }>>(
        `/properties/universal/${property.id}/hierarchy`,
        { token, tenantId }
      ).catch(() => []),
      mobileRequest<Array<{ id: string }>>(`/properties/universal/${property.id}/spaces`, { token, tenantId }).catch(() => []),
    ]);
    const hList = Array.isArray(hRes) ? hRes : (hRes.nodes ?? hRes.structureNodes ?? []);
    setHierarchyCount(hList.length);
    setSpaceCount(spRes.length);
    if (!activeWorkOrderId && woRes.length > 0) setActiveWorkOrderId(woRes[0].id);
  };

  useEffect(() => {
    void loadTasks();
  }, [property.id, isSecurityExperience]);

  const checkInGeoAttendance = async () => {
    try {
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

  // =========================================================================
  // MAINTENANCE — TECHNICIAN MOBILE WORKFLOW
  // =========================================================================

  const submitMaintenanceChecklist = async (workOrderId: string) => {
    try {
      if (checklistItems.length === 0) {
        setMaintenanceMsg("Add at least one checklist step before submitting.");
        return;
      }
      const res = await enqueueOrSyncAction({
        token,
        tenantId,
        actionType: "WORK_ORDER_CHECKLIST",
        forceOffline: offlineSim,
        payload: {
          workOrderId,
          items: checklistItems,
        },
      });
      await onQueueChanged();
      setMaintenanceMsg(
        res.queuedOffline
          ? "Checklist submission queued offline."
          : "Checklist submitted. Awaiting supervisor verification."
      );
      setChecklistItems([]);
    } catch (err) {
      setMaintenanceMsg(err instanceof Error ? err.message : "Checklist submit failed");
    }
  };

  const submitMeterReadingMobile = async () => {
    if (!meterId.trim() || !meterReadingValue.trim()) {
      setMaintenanceMsg("Enter meter ID and reading value.");
      return;
    }
    const value = Number(meterReadingValue);
    if (!Number.isFinite(value) || value < 0) {
      setMaintenanceMsg("Enter a valid non-negative reading value.");
      return;
    }
    try {
      const res = await enqueueOrSyncAction({
        token,
        tenantId,
        actionType: "METER_READING_SUBMIT",
        forceOffline: offlineSim,
        payload: {
          meterId,
          readingValue: value,
          readingAt: new Date().toISOString(),
          source: "MANUAL",
        },
      });
      await onQueueChanged();
      setMeterReadingValue("");
      setMeterId("");
      setMaintenanceMsg(res.queuedOffline ? "Meter reading queued offline." : "Meter reading submitted.");
    } catch (err) {
      setMaintenanceMsg(err instanceof Error ? err.message : "Meter reading submit failed");
    }
  };

  const respondToDispatchMobile = async (action: "ACCEPT" | "DECLINE") => {
    if (!dispatchId.trim()) {
      setMaintenanceMsg("Enter dispatch ID to respond.");
      return;
    }
    try {
      await mobileRequest(`/work-orders/dispatch/${dispatchId}/respond`, {
        method: "PATCH",
        token,
        tenantId,
        body: { action, declineReason: action === "DECLINE" ? "Declined via mobile" : undefined },
      });
      setDispatchId("");
      setMaintenanceMsg(`Dispatch ${action.toLowerCase()}ed.`);
      await loadTasks();
    } catch (err) {
      setMaintenanceMsg(err instanceof Error ? err.message : "Dispatch response failed");
    }
  };

  const addChecklistStep = () => {
    if (!checklistStep.trim()) return;
    setChecklistItems([...checklistItems, { step: checklistStep.trim(), done: false }]);
    setChecklistStep("");
  };

  const toggleChecklistStep = (i: number) => {
    setChecklistItems(checklistItems.map((item, idx) => (idx === i ? { ...item, done: !item.done } : item)));
  };

  // =========================================================================
  // SECURITY VISITOR / PATROL / INCIDENT
  // =========================================================================

  const verifyVisitorPassToken = async (qrToken: string, action: "CHECK_IN" | "CHECK_OUT" = "CHECK_IN") => {
    const cleaned = qrToken.trim();
    if (!cleaned) return;
    try {
      const res = await mobileRequest<{ pass?: { visitorName: string; status: string } }>(
        "/security/passes/scan",
        {
          method: "POST",
          token,
          tenantId,
          body: {
            qrToken: cleaned,
            propertyId: property.id,
            gateId: gates[0]?.id,
            action,
          },
        }
      );
      setVisitorQr("");
      setScannerMode(null);
      setStatusMsg(
        `${res.pass?.visitorName ?? "Visitor"}: ${action === "CHECK_IN" ? "Checked In" : "Checked Out"}`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Visitor QR verification failed");
    }
  };

  const scanPatrolCheckpointToken = async (qrToken: string) => {
    const cleaned = qrToken.trim();
    if (!cleaned) return;
    try {
      if (offlineSim || cleaned.startsWith("F360-PTL-")) {
        const res = await enqueueOrSyncAction({
          token,
          tenantId,
          actionType: "PATROL_SCAN",
          forceOffline: offlineSim,
          payload: {
            qrToken: cleaned,
            notes: "QR Patrol scan verified on guard mobile",
          },
        });
        await onQueueChanged();
        setStatusMsg(res.queuedOffline ? "Patrol scan queued offline." : "Patrol scan synced.");
      } else {
        const idempotencyKey = `pat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        await mobileRequest("/security/patrols/checkpoints/scan", {
          method: "POST",
          token,
          tenantId,
          body: {
            qrToken: cleaned,
            status: "COMPLETED",
            offlineCaptured: false,
            localTimestamp: new Date().toISOString(),
            idempotencyKey,
          },
        });
        setStatusMsg(`Patrol checkpoint verified: ${cleaned}`);
      }
      setPatrolQr("");
      setScannerMode(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Patrol scan failed");
    }
  };

  const openCameraScanner = async (mode: "VISITOR" | "PATROL" | "ASSET") => {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        setStatusMsg("Camera permission denied — use Policy-Permitted Manual Token Fallback below.");
        return;
      }
    }
    setScannerMode(mode);
  };

  const lookupAssetQrToken = async (qrToken: string) => {
    try {
      const asset = await mobileRequest<{ id: string; assetCode: string | null; name: string; category: string; locationLabel: string; lifecycleStatus: string }>(
        `/assets/qr/${encodeURIComponent(qrToken.trim())}`,
        { token, tenantId }
      );
      setScannedAsset(asset);
      setStatusMsg(`Asset verified: ${asset.assetCode ?? asset.name} (${asset.lifecycleStatus})`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Asset QR lookup failed");
    }
  };

  const handleBarcodeScanned = async (data: string) => {
    if (scanCooldown || !scannerMode) return;
    setScanCooldown(true);
    try {
      if (scannerMode === "VISITOR") {
        await verifyVisitorPassToken(data, "CHECK_IN");
      } else if (scannerMode === "PATROL") {
        await scanPatrolCheckpointToken(data);
      } else if (scannerMode === "ASSET") {
        await lookupAssetQrToken(data);
      }
    } finally {
      setTimeout(() => setScanCooldown(false), 1500);
    }
  };

  const logWalkIn = async () => {
    if (!walkInName.trim() || walkInPhone.trim().length < 7) {
      setStatusMsg("Enter walk-in visitor name and valid phone.");
      return;
    }
    if (!gates[0]?.id) {
      setStatusMsg("No configured gate found for this property.");
      return;
    }
    try {
      await mobileRequest("/security/walk-ins", {
        method: "POST",
        token,
        tenantId,
        body: {
          propertyId: property.id,
          gateId: gates[0].id,
          visitorName: walkInName.trim(),
          visitorPhone: walkInPhone.trim(),
          purpose: "Gate Walk-In",
        },
      });
      setWalkInName("");
      setWalkInPhone("");
      setStatusMsg("Walk-in visitor logged (pending host approval).");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Walk-in registration failed");
    }
  };

  const logDelivery = async () => {
    if (!deliveryCompany.trim()) return;
    try {
      await mobileRequest("/security/deliveries", {
        method: "POST",
        token,
        tenantId,
        body: {
          propertyId: property.id,
          gateId: gates[0]?.id,
          deliveryCategory: "COURIER",
          deliveryCompany: deliveryCompany.trim(),
        },
      });
      setDeliveryCompany("");
      setStatusMsg("Delivery logged at security gate.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Delivery log failed");
    }
  };

  const submitHandover = async () => {
    if (!shifts[0]?.id) {
      setStatusMsg("No assigned shift found to close with handover.");
      return;
    }
    try {
      await mobileRequest("/security/handovers", {
        method: "POST",
        token,
        tenantId,
        body: {
          propertyId: property.id,
          gateId: gates[0]?.id,
          shiftId: shifts[0].id,
          notes: handoverNotes.trim() || "Standard shift handover logged via mobile.",
        },
      });
      setHandoverNotes("");
      setStatusMsg("Shift handover log submitted with live open-item snapshot.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Handover failed");
    }
  };

  const reportIncidentAndSos = async (isSos: boolean) => {
    try {
      if (isSos) {
        await mobileRequest("/security/emergencies/sos", {
          method: "POST",
          token,
          tenantId,
          body: {
            propertyId: property.id,
            emergencyType: "SECURITY_THREAT",
            locationLabel: gates[0]?.name ?? property.name,
            message: "Guard Mobile SOS Panic Alert triggered",
            priority: "CRITICAL",
          },
        });
        setStatusMsg("SOS Emergency Alert dispatched to Control Room!");
      } else {
        if (incidentDesc.trim().length < 5) {
          setStatusMsg("Enter at least 5 characters describing the incident.");
          return;
        }
        await mobileRequest("/security/incidents", {
          method: "POST",
          token,
          tenantId,
          body: {
            propertyId: property.id,
            incidentCategory: "SUSPICIOUS_ACTIVITY",
            priority: "HIGH",
            description: incidentDesc.trim(),
          },
        });
        setIncidentDesc("");
        setStatusMsg("Security incident reported.");
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Action failed");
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

      {scannerMode && (
        <View style={styles.card}>
          <Text style={styles.title}>
            Live Camera QR Scanner ({scannerMode === "VISITOR" ? "Visitor Pass" : scannerMode === "ASSET" ? "Asset QR" : "Patrol Checkpoint"})
          </Text>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={(event) => void handleBarcodeScanned(event.data)}
          />
          <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 10 }]} onPress={() => setScannerMode(null)}>
            <Text style={styles.btnText}>Close Camera Scanner</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.title}>Property Structure &amp; Spaces</Text>
        <Text style={styles.subtitle}>
          {property.name} ({property.code}) • {hierarchyCount} hierarchy nodes • {spaceCount} spaces
        </Text>
      </View>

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

      {isSecurityExperience ? (
        <>
          <View style={styles.card}>
            <Text style={styles.title}>Gate QR Verification &amp; Patrol Scanner</Text>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={() => void openCameraScanner("VISITOR")}>
                <Text style={styles.btnText}>Camera Scan Visitor QR</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => void openCameraScanner("PATROL")}>
                <Text style={styles.btnText}>Camera Scan Patrol QR</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.subtitle}>Manual Token Fallback (Policy Permitted Only)</Text>
            <TextInput
              style={styles.input}
              placeholder="Visitor QR Token (F360P-...)"
              placeholderTextColor="#64748b"
              value={visitorQr}
              onChangeText={setVisitorQr}
            />
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={() => void verifyVisitorPassToken(visitorQr, "CHECK_IN")}>
                <Text style={styles.btnText}>Check-In Pass</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => void verifyVisitorPassToken(visitorQr, "CHECK_OUT")}>
                <Text style={styles.btnText}>Check-Out Pass</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              placeholder="Patrol Checkpoint QR (F360CP-...)"
              placeholderTextColor="#64748b"
              value={patrolQr}
              onChangeText={setPatrolQr}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={() => void scanPatrolCheckpointToken(patrolQr)}>
              <Text style={styles.btnText}>Submit Patrol Checkpoint</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Walk-In &amp; Delivery Gate Log</Text>
            <TextInput
              style={styles.input}
              placeholder="Walk-In Visitor Name"
              placeholderTextColor="#64748b"
              value={walkInName}
              onChangeText={setWalkInName}
            />
            <TextInput
              style={styles.input}
              placeholder="Walk-In Mobile"
              placeholderTextColor="#64748b"
              keyboardType="phone-pad"
              value={walkInPhone}
              onChangeText={setWalkInPhone}
            />
            <TouchableOpacity style={[styles.primaryBtn, { marginBottom: 10 }]} onPress={logWalkIn}>
              <Text style={styles.btnText}>Register Walk-In (Needs Host Approval)</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.input}
              placeholder="Courier / Delivery Brand"
              placeholderTextColor="#64748b"
              value={deliveryCompany}
              onChangeText={setDeliveryCompany}
            />
            <TouchableOpacity style={styles.secondaryBtn} onPress={logDelivery}>
              <Text style={styles.btnText}>Log Incoming Delivery</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Shift Handover, Incident &amp; Guard SOS</Text>
            <TextInput
              style={styles.input}
              placeholder="Shift Handover Notes"
              placeholderTextColor="#64748b"
              value={handoverNotes}
              onChangeText={setHandoverNotes}
            />
            <TouchableOpacity style={[styles.secondaryBtn, { marginBottom: 10 }]} onPress={submitHandover}>
              <Text style={styles.btnText}>Submit Shift Handover ({shifts.length} shifts)</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.input}
              placeholder="Incident description..."
              placeholderTextColor="#64748b"
              value={incidentDesc}
              onChangeText={setIncidentDesc}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={() => void reportIncidentAndSos(false)}>
                <Text style={styles.btnText}>Report Incident</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.sosBtn, { flex: 1 }]} onPress={() => void reportIncidentAndSos(true)}>
                <Text style={styles.btnText}>TRIGGER SOS</Text>
              </TouchableOpacity>
            </View>
          </View>
        </>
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
              <View style={styles.card}>
                <Text style={styles.title}>Technician Maintenance Actions</Text>
                <Text style={styles.subtitle}>Submit checklist steps, meter readings, and dispatch responses.</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Checklist step description"
                  placeholderTextColor="#64748b"
                  value={checklistStep}
                  onChangeText={setChecklistStep}
                />
                <View style={{ flexDirection: "row", gap: 6, marginBottom: 8 }}>
                  <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={addChecklistStep}>
                    <Text style={styles.btnText}>Add Step</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={() => submitMaintenanceChecklist(activeWorkOrderId)}>
                    <Text style={styles.btnText}>Submit Checklist</Text>
                  </TouchableOpacity>
                </View>
                {checklistItems.map((item, i) => (
                  <View key={i} style={styles.woRow}>
                    <TouchableOpacity onPress={() => toggleChecklistStep(i)}>
                      <Text style={item.done ? styles.rowDoneText : styles.rowText}>{item.step}</Text>
                    </TouchableOpacity>
                  </View>
                ))}
                <TextInput
                  style={styles.input}
                  placeholder="Meter ID (e.g. MTR-001)"
                  placeholderTextColor="#64748b"
                  value={meterId}
                  onChangeText={setMeterId}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Reading value"
                  placeholderTextColor="#64748b"
                  keyboardType="numeric"
                  value={meterReadingValue}
                  onChangeText={setMeterReadingValue}
                />
                <TouchableOpacity style={[styles.primaryBtn, { marginBottom: 10 }]} onPress={submitMeterReadingMobile}>
                  <Text style={styles.btnText}>Submit Meter Reading</Text>
                </TouchableOpacity>
                <TextInput
                  style={styles.input}
                  placeholder="Dispatch ID to accept/decline"
                  placeholderTextColor="#64748b"
                  value={dispatchId}
                  onChangeText={setDispatchId}
                />
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={() => respondToDispatchMobile("ACCEPT")}>
                    <Text style={styles.btnText}>Accept Dispatch</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => respondToDispatchMobile("DECLINE")}>
                    <Text style={styles.btnText}>Decline Dispatch</Text>
                  </TouchableOpacity>
                </View>
                {maintenanceMsg && (
                  <View style={styles.notice}>
                    <Text style={styles.noticeText}>{maintenanceMsg}</Text>
                  </View>
                )}
              </View>
            </View>
          )}

      <View style={styles.card}>
        <Text style={styles.title}>Asset QR Scanner &amp; Lookup</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => void openCameraScanner("ASSET")}>
          <Text style={styles.btnText}>Scan Asset QR with Camera</Text>
        </TouchableOpacity>
        {scannedAsset && (
          <View style={[styles.notice, { marginTop: 8 }]}>
            <Text style={styles.noticeText}>
              {scannedAsset.assetCode ?? scannedAsset.id} · {scannedAsset.name} · {scannedAsset.locationLabel} ({scannedAsset.lifecycleStatus})
            </Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Storekeeper Inventory Lookup</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter SKU or Barcode"
          placeholderTextColor="#64748b"
          value={itemLookupCode}
          onChangeText={setItemLookupCode}
        />
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={async () => {
            if (!itemLookupCode.trim()) return;
            try {
              const item = await mobileRequest<{ sku: string; name: string; uom: string; balances?: Array<{ quantity: string; store?: { name: string } }> }>(
                `/procurement/items/lookup?code=${encodeURIComponent(itemLookupCode.trim())}`,
                { token, tenantId }
              );
              const balText = (item.balances ?? [])
                .map((b) => `${b.store?.name ?? "Store"}: ${b.quantity} ${item.uom}`)
                .join(", ");
              setItemLookupResult(`${item.sku} — ${item.name} (${balText || "0 stock"})`);
            } catch (err) {
              setItemLookupResult(err instanceof Error ? err.message : "Item lookup failed");
            }
          }}
        >
          <Text style={styles.btnText}>Lookup Inventory Item</Text>
        </TouchableOpacity>
        {itemLookupResult && (
          <View style={[styles.notice, { marginTop: 8 }]}>
            <Text style={styles.noticeText}>{itemLookupResult}</Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>HR Self-Service &amp; Housekeeping Tasks</Text>
        <Text style={styles.subtitle}>Upcoming Rostered Shifts: {rosterCount} · Assigned HK Tasks: {hkTasks.length} · Permits: {activePermits.length}</Text>
        {activePermits.slice(0, 3).map((p) => (
          <View key={p.id} style={styles.woRow}>
            <Text style={styles.rowText}>PTW {p.permitNumber} ({p.permitType}) — {p.status}</Text>
          </View>
        ))}
        {hkTasks.slice(0, 5).map((t) => (
          <View key={t.id} style={styles.woRow}>
            <Text style={styles.rowText}>{t.status}{t.rejectionReason ? ` — Rework: ${t.rejectionReason}` : ""}</Text>
          </View>
        ))}
        <View style={styles.woRow}>
          <Text style={styles.rowText}>Docs Pending Review: {docUtilSummary.docsPending} · Active Utility Meters: {docUtilSummary.metersActive} · Unread Alerts: {unreadAlerts}</Text>
        </View>
      </View>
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
  camera: { height: 220, borderRadius: 10, overflow: "hidden" },
  primaryBtn: { backgroundColor: "#0f766e", borderRadius: 8, padding: 11, alignItems: "center" },
  secondaryBtn: { backgroundColor: "#1d4ed8", borderRadius: 8, padding: 10, alignItems: "center" },
  sosBtn: { backgroundColor: "#b91c1c", borderRadius: 8, padding: 11, alignItems: "center" },
  smallBtn: { backgroundColor: "#0f766e", borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  btnText: { color: "#ffffff", fontWeight: "700", fontSize: 13 },
  notice: { backgroundColor: "#064e3b", borderRadius: 8, padding: 10 },
  noticeText: { color: "#a7f3d0", fontSize: 13 },
  woRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: "#1f2937" },
  rowText: { color: "#cbd5e1", fontSize: 13, flex: 1, marginRight: 8 },
  rowDoneText: { color: "#a7f3d0", fontSize: 13, flex: 1, marginRight: 8, textDecorationLine: "line-through" },
});
