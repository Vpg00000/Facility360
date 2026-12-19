import React, { useEffect, useState } from "react";
import { Linking, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as LocalAuthentication from "expo-local-authentication";
import { MobileExperience, parseDeepLink, resolveMobileExperience } from "@facility360/mobile-sdk";
import {
  getMobileActiveTenant,
  MobileApiError,
  mobileLogout,
  mobileLogoutAll,
  mobileOfflineQueue,
  mobileRequest,
  refreshMobileToken,
  registerMobileTokenListener,
  setMobileActiveTenant,
  setMobileRefreshToken,
} from "./src/lib/mobile-api";
import { CustomerScreen } from "./src/screens/CustomerScreen";
import { WorkforceScreen } from "./src/screens/WorkforceScreen";
import { MOBILE_THEME } from "./src/lib/theme";

interface OrgSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
}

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

type AuthView = "LOGIN" | "MFA" | "FORGOT" | "ACTIVATE" | "ORG_PICKER";

export default function App() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);

  const [authView, setAuthView] = useState<AuthView>("LOGIN");
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [activationToken, setActivationToken] = useState("");
  const [activationPwd, setActivationPwd] = useState("");
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [token, setToken] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [organisations, setOrganisations] = useState<OrgSummary[]>([]);
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [selectedPropIdx, setSelectedPropIdx] = useState(0);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshQueueCount = async () => {
    const items = await mobileOfflineQueue.list();
    setPendingOfflineCount(items.filter((i) => i.status === "PENDING").length);
  };

  const enterOrganisation = async (accessToken: string, orgId: string) => {
    const switched = await mobileRequest<{ accessToken: string; refreshToken?: string; activeTenantId: string }>(
      "/auth/switch-organisation",
      {
        method: "POST",
        token: accessToken,
        body: { tenantId: orgId },
      }
    );
    if (switched.refreshToken) {
      await setMobileRefreshToken(switched.refreshToken);
    }
    await setMobileActiveTenant(switched.activeTenantId);
    const boot = await mobileRequest<BootstrapResponse>("/mobile/bootstrap", {
      token: switched.accessToken,
      tenantId: switched.activeTenantId,
    });
    setToken(switched.accessToken);
    setTenantId(switched.activeTenantId);
    setBootstrap(boot);
    setSelectedPropIdx(0);
  };

  const restoreExistingSession = async () => {
    try {
      const restoredAccess = await refreshMobileToken();
      if (!restoredAccess) return;
      const savedTenant = await getMobileActiveTenant();
      const me = await mobileRequest<{
        activeTenantId: string | null;
        organisations: OrgSummary[];
      }>("/auth/me", { token: restoredAccess, tenantId: savedTenant });

      setOrganisations(me.organisations);
      const chosenTenant =
        (savedTenant && me.organisations.find((o) => o.id === savedTenant)?.id) ||
        me.activeTenantId ||
        (me.organisations.length === 1 ? me.organisations[0].id : null);

      if (!chosenTenant && me.organisations.length > 1) {
        setToken(restoredAccess);
        setAuthView("ORG_PICKER");
        return;
      }
      if (chosenTenant) {
        const boot = await mobileRequest<BootstrapResponse>("/mobile/bootstrap", {
          token: restoredAccess,
          tenantId: chosenTenant,
        });
        setToken(restoredAccess);
        setTenantId(chosenTenant);
        setBootstrap(boot);
      }
    } catch {
      await setMobileRefreshToken(null);
    } finally {
      setRestoring(false);
    }
  };

  useEffect(() => {
    void refreshQueueCount();
    void restoreExistingSession();
    registerMobileTokenListener((next) => {
      if (!next) {
        setToken(null);
        setBootstrap(null);
        setTenantId(null);
        setAuthView("LOGIN");
      } else {
        setToken(next);
      }
    });
    const sub = Linking.addEventListener("url", ({ url }) => {
      const parsed = parseDeepLink(url);
      setDeepLinkNotice(`Deep link opened: ${parsed.target} ${parsed.entityId ?? ""}`);
    });
    return () => {
      sub.remove();
      registerMobileTokenListener(null);
    };
  }, []);

  const handleAuthResponse = async (loginRes: {
    accessToken: string;
    refreshToken?: string;
    activeTenantId?: string | null;
    organisations: OrgSummary[];
  }) => {
    await setMobileRefreshToken(loginRes.refreshToken ?? null);
    setOrganisations(loginRes.organisations);

    if (loginRes.organisations.length > 1 && !loginRes.activeTenantId) {
      setToken(loginRes.accessToken);
      setAuthView("ORG_PICKER");
      return;
    }

    const activeTenant = loginRes.activeTenantId ?? loginRes.organisations[0]?.id ?? null;
    if (!activeTenant) {
      setError("No active organisation membership found for this account.");
      return;
    }
    await setMobileActiveTenant(activeTenant);
    const boot = await mobileRequest<BootstrapResponse>("/mobile/bootstrap", {
      token: loginRes.accessToken,
      tenantId: activeTenant,
    });
    setToken(loginRes.accessToken);
    setTenantId(activeTenant);
    setBootstrap(boot);
  };

  const handleLogin = async () => {
    setError(null);
    setAuthNotice(null);
    try {
      const bioSupported = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      if (bioSupported) {
        const bioResult = await LocalAuthentication.authenticateAsync({
          promptMessage: "Unlock FACILITY360",
          fallbackLabel: "Use Password",
        }).catch(() => null);
        if (bioResult === null || !bioResult.success) {
          setAuthNotice("Continuing with password verification.");
        }
      }

      const loginRes = await mobileRequest<{
        accessToken: string;
        refreshToken?: string;
        activeTenantId?: string | null;
        organisations: OrgSummary[];
      }>("/auth/login", {
        method: "POST",
        body: { identifier: identifier.trim(), password, deviceName: "FACILITY360 Mobile" },
      });
      await handleAuthResponse(loginRes);
    } catch (err) {
      if (err instanceof MobileApiError && err.code === "MFA_REQUIRED") {
        const details = err.details as { challengeToken?: string } | undefined;
        if (details?.challengeToken) {
          setMfaChallengeToken(details.challengeToken);
          setAuthView("MFA");
          return;
        }
      }
      setError(err instanceof Error ? err.message : "Login failed");
    }
  };

  const handleVerifyMfa = async () => {
    if (!mfaChallengeToken) return;
    setError(null);
    try {
      const res = await mobileRequest<{
        accessToken: string;
        refreshToken?: string;
        activeTenantId?: string | null;
        organisations: OrgSummary[];
      }>("/auth/mfa/challenge", {
        method: "POST",
        body: { challengeToken: mfaChallengeToken, code: mfaCode.trim(), deviceName: "FACILITY360 Mobile" },
      });
      await handleAuthResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA failed");
    }
  };

  const handleSignOut = async (allDevices = false) => {
    if (allDevices) await mobileLogoutAll(token);
    else await mobileLogout(token);
    setToken(null);
    setTenantId(null);
    setBootstrap(null);
    setOrganisations([]);
    setMfaChallengeToken(null);
    setMfaCode("");
    setAuthView("LOGIN");
  };

  if (restoring) {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar style="light" />
        <View style={styles.loginCard}>
          <Text style={styles.brand}>FACILITY360 MOBILE</Text>
          <Text style={styles.subtitle}>Restoring secure session…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (authView === "ORG_PICKER" && token && !bootstrap) {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar style="light" />
        <ScrollView contentContainerStyle={styles.loginCard}>
          <Text style={styles.brand}>Select Organisation</Text>
          <Text style={styles.subtitle}>Choose which organisation workspace to open.</Text>
          {error && <Text style={styles.errorText}>{error}</Text>}
          {organisations.map((org) => (
            <TouchableOpacity
              key={org.id}
              style={styles.orgRow}
              onPress={() => void enterOrganisation(token, org.id).catch((e) => setError(e.message))}
            >
              <Text style={styles.btnText}>{org.name}</Text>
              <Text style={styles.subtitle}>{org.status}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.logoutBtn} onPress={() => void handleSignOut(false)}>
            <Text style={styles.btnText}>Cancel &amp; Sign Out</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!token || !tenantId || !bootstrap) {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar style="light" />
        <View style={styles.loginCard}>
          <Text style={styles.brand}>FACILITY360 MOBILE</Text>
          <Text style={styles.subtitle}>Secure Multi-Tenant Workforce &amp; Resident App</Text>
          {error && <Text style={styles.errorText}>{error}</Text>}
          {authNotice && <Text style={styles.noticeText}>{authNotice}</Text>}

          {authView === "MFA" ? (
            <>
              <Text style={styles.subtitle}>Enter 6-digit authenticator code or recovery code:</Text>
              <TextInput
                style={styles.input}
                placeholder="123456 or A1B2-C3D4-E5F6"
                placeholderTextColor="#64748b"
                value={mfaCode}
                onChangeText={setMfaCode}
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={handleVerifyMfa}>
                <Text style={styles.btnText}>Verify MFA</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.linkBtn} onPress={() => { setAuthView("LOGIN"); setMfaChallengeToken(null); }}>
                <Text style={styles.linkText}>Back to Sign In</Text>
              </TouchableOpacity>
            </>
          ) : authView === "FORGOT" ? (
            <>
              <TextInput
                style={styles.input}
                autoCapitalize="none"
                placeholder="Registered Email or Phone"
                placeholderTextColor="#64748b"
                value={forgotIdentifier}
                onChangeText={setForgotIdentifier}
              />
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={async () => {
                  setError(null);
                  try {
                    const res = await mobileRequest<{ message: string }>("/auth/forgot-password", {
                      method: "POST",
                      body: { identifier: forgotIdentifier.trim() },
                    });
                    setAuthNotice(res.message);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Failed");
                  }
                }}
              >
                <Text style={styles.btnText}>Send Reset Link</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.linkBtn} onPress={() => setAuthView("LOGIN")}>
                <Text style={styles.linkText}>Back to Sign In</Text>
              </TouchableOpacity>
            </>
          ) : authView === "ACTIVATE" ? (
            <>
              <TextInput
                style={styles.input}
                autoCapitalize="none"
                placeholder="Activation Token"
                placeholderTextColor="#64748b"
                value={activationToken}
                onChangeText={setActivationToken}
              />
              <TextInput
                style={styles.input}
                secureTextEntry
                placeholder="Create Password (10+ chars)"
                placeholderTextColor="#64748b"
                value={activationPwd}
                onChangeText={setActivationPwd}
              />
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={async () => {
                  setError(null);
                  try {
                    await mobileRequest("/auth/activation/complete", {
                      method: "POST",
                      body: { token: activationToken.trim(), password: activationPwd, consentAccepted: true },
                    });
                    setAuthNotice("Account activated! Sign in with your new password.");
                    setAuthView("LOGIN");
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Activation failed");
                  }
                }}
              >
                <Text style={styles.btnText}>Activate Account</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.linkBtn} onPress={() => setAuthView("LOGIN")}>
                <Text style={styles.linkText}>Back to Sign In</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                autoCapitalize="none"
                placeholder="Email or Phone (+91...)"
                placeholderTextColor="#64748b"
                value={identifier}
                onChangeText={setIdentifier}
              />
              <TextInput
                style={styles.input}
                secureTextEntry={!showPwd}
                placeholder="Password"
                placeholderTextColor="#64748b"
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity style={styles.linkBtn} onPress={() => setShowPwd((s) => !s)}>
                <Text style={styles.linkText}>{showPwd ? "Hide Password" : "Show Password"}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryBtn} onPress={handleLogin}>
                <Text style={styles.btnText}>Sign In</Text>
              </TouchableOpacity>
              <View style={styles.quickRow}>
                <TouchableOpacity onPress={() => { setError(null); setAuthView("FORGOT"); }}>
                  <Text style={styles.linkText}>Forgot Password?</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { setError(null); setAuthView("ACTIVATE"); }}>
                  <Text style={styles.linkText}>Activate Account</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const resolved = resolveMobileExperience(bootstrap.roles);
  const activeProperty = bootstrap.properties[selectedPropIdx] ?? bootstrap.properties[0];
  const activeOrg = organisations.find((o) => o.id === tenantId);

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>
            {activeOrg ? `${activeOrg.name} • ` : ""}
            {resolved.experience}
          </Text>
          <Text style={styles.subtitle}>{bootstrap.email} • Offline Queue: {pendingOfflineCount}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {organisations.length > 1 && (
            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={() => {
                setBootstrap(null);
                setAuthView("ORG_PICKER");
              }}
            >
              <Text style={styles.btnText}>Switch Org</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.logoutBtn} onPress={() => void handleSignOut(false)}>
            <Text style={styles.btnText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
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
  screen: { flex: 1, backgroundColor: MOBILE_THEME.colors.bg },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: MOBILE_THEME.colors.border },
  loginCard: { margin: 20, padding: 20, backgroundColor: MOBILE_THEME.colors.card, borderRadius: MOBILE_THEME.radius.lg, borderWidth: 1, borderColor: MOBILE_THEME.colors.border, maxWidth: 520, alignSelf: "center", width: "92%" },
  orgRow: { backgroundColor: MOBILE_THEME.colors.bgElevated, padding: 12, borderRadius: MOBILE_THEME.radius.sm, marginBottom: 8, minHeight: MOBILE_THEME.touchMinHeight, justifyContent: "center" },
  brand: { color: MOBILE_THEME.colors.accent, fontSize: 16, fontWeight: "800", letterSpacing: 1.2 },
  subtitle: { color: MOBILE_THEME.colors.textMuted, fontSize: 12, marginTop: 2, marginBottom: 10 },
  input: { backgroundColor: MOBILE_THEME.colors.bg, color: MOBILE_THEME.colors.text, borderWidth: 1, borderColor: MOBILE_THEME.colors.border, borderRadius: MOBILE_THEME.radius.sm, padding: 12, marginBottom: 10, minHeight: MOBILE_THEME.touchMinHeight },
  primaryBtn: { backgroundColor: MOBILE_THEME.colors.primary, borderRadius: MOBILE_THEME.radius.sm, padding: 13, alignItems: "center", justifyContent: "center", marginTop: 4, minHeight: MOBILE_THEME.touchMinHeight },
  logoutBtn: { backgroundColor: MOBILE_THEME.colors.bgElevated, borderRadius: MOBILE_THEME.radius.sm, paddingHorizontal: 12, paddingVertical: 8, alignItems: "center", justifyContent: "center", minHeight: 38, borderWidth: 1, borderColor: MOBILE_THEME.colors.border },
  linkBtn: { paddingVertical: 8, minHeight: 36, justifyContent: "center" },
  linkText: { color: MOBILE_THEME.colors.accent, fontSize: 12, fontWeight: "600" },
  btnText: { color: "#ffffff", fontWeight: "700", fontSize: 13 },
  quickRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, paddingHorizontal: 4, marginTop: 10 },
  presetChip: { backgroundColor: MOBILE_THEME.colors.bgElevated, paddingHorizontal: 12, paddingVertical: 8, borderRadius: MOBILE_THEME.radius.pill },
  activeChip: { backgroundColor: MOBILE_THEME.colors.primary },
  chipText: { color: MOBILE_THEME.colors.text, fontSize: 12 },
  deepLinkBanner: { backgroundColor: MOBILE_THEME.colors.secondary, padding: 10, marginHorizontal: 14, borderRadius: MOBILE_THEME.radius.sm, marginTop: 8 },
  errorText: { color: "#fca5a5", marginBottom: 8, fontSize: 13 },
  noticeText: { color: "#6ee7b7", marginBottom: 8, fontSize: 13 },
});
