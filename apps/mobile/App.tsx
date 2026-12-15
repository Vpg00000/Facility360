import React, { useEffect, useState } from "react";
import { Linking, SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as LocalAuthentication from "expo-local-authentication";
import { MobileExperience, parseDeepLink, resolveMobileExperience } from "@facility360/mobile-sdk";
import {
  mobileOfflineQueue,
  mobileRequest,
  registerMobileTokenListener,
  setMobileRefreshToken,
} from "./src/lib/mobile-api";
import { CustomerScreen } from "./src/screens/CustomerScreen";
import { WorkforceScreen } from "./src/screens/WorkforceScreen";

interface BootstrapResponse {
  userId: string;
  email: string;
  tenantId: string;
  roles: string[];
  experience: MobileExperience;
  appVariant: "CUSTOMER" | "WORKFORCE";
  tabs: string[];
  properties: Array<{ id: string; name: string; code: string; category: string }>;
}

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [selectedPropIdx, setSelectedPropIdx] = useState(0);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshQueueCount = async () => {
    const items = await mobileOfflineQueue.list();
    setPendingOfflineCount(items.filter((i) => i.status === "PENDING").length);
  };

  useEffect(() => {
    void refreshQueueCount();
    registerMobileTokenListener((next) => setToken(next));
    const sub = Linking.addEventListener("url", ({ url }) => {
      const parsed = parseDeepLink(url);
      setDeepLinkNotice(`Deep link opened: ${parsed.target} ${parsed.entityId ?? ""}`);
    });
    return () => {
      sub.remove();
      registerMobileTokenListener(null);
    };
  }, []);

  const handleLogin = async () => {
    setError(null);
    try {
      // Biometric is a convenience pre-check only — the password below is the
      // actual authentication. A biometric error or cancellation must NEVER be
      // treated as success; we surface it and fall back to password sign-in.
      const bioSupported = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      if (bioSupported) {
        const bioResult = await LocalAuthentication.authenticateAsync({
          promptMessage: "Unlock FACILITY360",
          fallbackLabel: "Use Password",
        }).catch(() => null);
        if (bioResult === null) {
          setError("Biometric check failed — continuing with password sign-in.");
        } else if (!bioResult.success) {
          setError("Biometric authentication was not completed — continuing with password sign-in.");
        }
      }

      const loginRes = await mobileRequest<{
        accessToken: string;
        refreshToken?: string;
        organisations: Array<{ id: string }>;
      }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });

      await setMobileRefreshToken(loginRes.refreshToken ?? null);

      const activeTenant = loginRes.organisations[0]?.id ?? null;
      const boot = await mobileRequest<BootstrapResponse>("/mobile/bootstrap", {
        token: loginRes.accessToken,
        tenantId: activeTenant,
      });

      setToken(loginRes.accessToken);
      setTenantId(activeTenant);
      setBootstrap(boot);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    }
  };

  if (!token || !tenantId || !bootstrap) {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar style="light" />
        <View style={styles.loginCard}>
          <Text style={styles.brand}>FACILITY360 MOBILE</Text>
          <Text style={styles.subtitle}>One Maintainable Codebase • Role-Adaptive</Text>
          {error && <Text style={styles.errorText}>{error}</Text>}
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            placeholder="Email"
            placeholderTextColor="#64748b"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            secureTextEntry
            placeholder="Password"
            placeholderTextColor="#64748b"
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleLogin}>
            <Text style={styles.btnText}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const resolved = resolveMobileExperience(bootstrap.roles);
  const activeProperty = bootstrap.properties[selectedPropIdx] ?? bootstrap.properties[0];

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>{resolved.appVariant} • {resolved.experience}</Text>
          <Text style={styles.subtitle}>{bootstrap.email} • Offline Queue: {pendingOfflineCount}</Text>
        </View>
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={() => {
            setToken(null);
            setBootstrap(null);
          }}
        >
          <Text style={styles.btnText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      {deepLinkNotice && (
        <View style={styles.deepLinkBanner}>
          <Text style={styles.chipText}>{deepLinkNotice}</Text>
        </View>
      )}

      {bootstrap.properties.length > 1 && (
        <View style={styles.quickRow}>
          {bootstrap.properties.map((p, idx) => (
            <TouchableOpacity
              key={p.id}
              style={[styles.presetChip, idx === selectedPropIdx && styles.activeChip]}
              onPress={() => setSelectedPropIdx(idx)}
            >
              <Text style={styles.chipText}>{p.code}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {activeProperty ? (
        resolved.appVariant === "CUSTOMER" ? (
          <CustomerScreen
            token={token}
            tenantId={tenantId}
            property={activeProperty}
            isOfficeUser={resolved.experience === "OFFICE_EMPLOYEE"}
          />
        ) : (
          <WorkforceScreen
            token={token}
            tenantId={tenantId}
            property={activeProperty}
            experience={resolved.experience}
            onQueueChanged={refreshQueueCount}
          />
        )
      ) : (
        <View style={styles.loginCard}>
          <Text style={styles.subtitle}>No assigned properties for this account.</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#020617" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: "#1e293b" },
  loginCard: { margin: 20, padding: 20, backgroundColor: "#0f172a", borderRadius: 14, borderWidth: 1, borderColor: "#1e293b" },
  brand: { color: "#14b8a6", fontSize: 16, fontWeight: "800" },
  subtitle: { color: "#94a3b8", fontSize: 12, marginTop: 2, marginBottom: 10 },
  input: { backgroundColor: "#020617", color: "#f8fafc", borderWidth: 1, borderColor: "#334155", borderRadius: 8, padding: 12, marginBottom: 10 },
  primaryBtn: { backgroundColor: "#0f766e", borderRadius: 8, padding: 13, alignItems: "center", marginTop: 4 },
  logoutBtn: { backgroundColor: "#334155", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  btnText: { color: "#ffffff", fontWeight: "700", fontSize: 13 },
  quickRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 14, marginTop: 10 },
  presetChip: { backgroundColor: "#1e293b", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  activeChip: { backgroundColor: "#0f766e" },
  chipText: { color: "#e2e8f0", fontSize: 12 },
  deepLinkBanner: { backgroundColor: "#1e3a8a", padding: 8, marginHorizontal: 14, borderRadius: 8, marginTop: 8 },
  errorText: { color: "#fca5a5", marginBottom: 8, fontSize: 13 },
});
