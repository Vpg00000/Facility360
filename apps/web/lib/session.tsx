"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest, refreshAccessToken } from "./api";
import { SupportedLocale, translateUi } from "./i18n";

export interface SessionOrgBranding {
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  portalTitle?: string;
  logoUrl?: string;
  supportEmail?: string;
  footerText?: string;
}

export interface SessionOrg {
  id: string;
  name: string;
  displayName?: string | null;
  slug: string;
  orgType?: string;
  status: string;
  kycStatus?: string;
  brandingJson?: SessionOrgBranding | null;
  defaultLocale?: string;
  defaultCurrency?: string;
  defaultTimezone?: string;
  dateFormat?: string;
  timeFormat?: string;
  numberFormat?: string;
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  displayName?: string;
  isPlatformUser: boolean;
  mfaEnabled?: boolean;
  emailVerified?: boolean;
  phone?: string | null;
  phoneVerified?: boolean;
  passwordChangedAt?: string | null;
  status?: string;
}

export interface MePayload {
  user: SessionUser;
  currentSessionId?: string | null;
  activeTenantId: string | null;
  activePropertyId: string | null;
  roles: string[];
  permissions: string[];
  allowedPropertyIds: string[] | null;
  organisations: SessionOrg[];
}

interface SessionContextValue {
  token: string | null;
  tenantId: string | null;
  me: MePayload | null;
  loading: boolean;
  theme: "dark" | "light";
  locale: SupportedLocale;
  toggleTheme: () => void;
  setLocale: (next: SupportedLocale) => void;
  t: (key: string) => string;
  setSessionTokens: (accessToken: string, _refreshToken?: string | null, tenantId?: string | null) => void;
  switchTenant: (tenantId: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  // Access tokens remain strictly in-memory; long-lived refresh tokens stay in HttpOnly cookies.
  const [token, setToken] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [me, setMe] = useState<MePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [locale, setLocaleState] = useState<SupportedLocale>("en-IN");

  useEffect(() => {
    // Clean up any legacy pre-Prompt-03 localStorage credentials
    localStorage.removeItem("f360_access_token");
    localStorage.removeItem("f360_refresh_token");

    const savedTenant = localStorage.getItem("f360_tenant_id");
    const savedTheme = (localStorage.getItem("f360_theme") as "dark" | "light") || "dark";
    const savedLocale = (localStorage.getItem("f360_locale") as SupportedLocale) || "en-IN";
    setTheme(savedTheme);
    setLocaleState(savedLocale);
    document.documentElement.setAttribute("data-theme", savedTheme);
    if (savedTenant) setTenantId(savedTenant);

    let mounted = true;
    void refreshAccessToken().then((fresh) => {
      if (!mounted) return;
      if (fresh) {
        setToken(fresh);
      } else {
        setLoading(false);
      }
    });

    const onRefreshed = (ev: Event) => {
      const detail = (ev as CustomEvent<{ accessToken: string }>).detail;
      if (detail?.accessToken) setToken(detail.accessToken);
    };
    const onExpired = () => {
      setToken(null);
      setMe(null);
      setLoading(false);
    };
    window.addEventListener("f360:tokens-refreshed", onRefreshed);
    window.addEventListener("f360:session-expired", onExpired);
    return () => {
      mounted = false;
      window.removeEventListener("f360:tokens-refreshed", onRefreshed);
      window.removeEventListener("f360:session-expired", onExpired);
    };
  }, []);

  const refreshMe = async () => {
    if (!token) {
      setMe(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<MePayload>("/auth/me", {
        token,
        tenantId,
      });
      setMe(data);
      if (!tenantId && data.activeTenantId) {
        setTenantId(data.activeTenantId);
        localStorage.setItem("f360_tenant_id", data.activeTenantId);
      }
    } catch {
      localStorage.removeItem("f360_tenant_id");
      setToken(null);
      setTenantId(null);
      setMe(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      void refreshMe();
    }
  }, [token, tenantId]);

  const setSessionTokens = (
    accessToken: string,
    _refreshToken?: string | null,
    nextTenantId?: string | null
  ) => {
    if (nextTenantId) {
      localStorage.setItem("f360_tenant_id", nextTenantId);
      setTenantId(nextTenantId);
    } else {
      localStorage.removeItem("f360_tenant_id");
      setTenantId(null);
    }
    setToken(accessToken);
  };

  const switchTenant = async (nextTenantId: string) => {
    if (token) {
      try {
        const res = await apiRequest<{
          accessToken: string;
          activeTenantId: string;
        }>("/auth/switch-organisation", {
          method: "POST",
          token,
          tenantId,
          body: { tenantId: nextTenantId },
        });
        localStorage.setItem("f360_tenant_id", res.activeTenantId);
        setToken(res.accessToken);
        setTenantId(res.activeTenantId);
        return;
      } catch (err) {
        localStorage.setItem("f360_tenant_id", nextTenantId);
        setTenantId(nextTenantId);
        throw err;
      }
    }
    localStorage.setItem("f360_tenant_id", nextTenantId);
    setTenantId(nextTenantId);
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("f360_theme", next);
    document.documentElement.setAttribute("data-theme", next);
  };

  const setLocale = (next: SupportedLocale) => {
    setLocaleState(next);
    localStorage.setItem("f360_locale", next);
    if (token) {
      void apiRequest("/notifications/locale", {
        method: "PATCH",
        token,
        tenantId,
        body: { preferredLocale: next },
      }).catch(() => undefined);
    }
  };

  const t = (key: string) => translateUi(locale, key);

  const clearClientAuth = () => {
    localStorage.removeItem("f360_access_token");
    localStorage.removeItem("f360_refresh_token");
    localStorage.removeItem("f360_tenant_id");
    setToken(null);
    setTenantId(null);
    setMe(null);
  };

  const logout = async () => {
    if (token) {
      await apiRequest("/auth/logout", {
        method: "POST",
        token,
        body: {},
      }).catch(() => undefined);
    }
    clearClientAuth();
  };

  const logoutAll = async () => {
    if (token) {
      await apiRequest("/auth/logout-all", {
        method: "POST",
        token,
        body: {},
      }).catch(() => undefined);
    }
    clearClientAuth();
  };

  return (
    <SessionContext.Provider
      value={{
        token,
        tenantId,
        me,
        loading,
        theme,
        locale,
        toggleTheme,
        setLocale,
        t,
        setSessionTokens,
        switchTenant,
        logout,
        logoutAll,
        refreshMe,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used inside SessionProvider");
  }
  return ctx;
}
