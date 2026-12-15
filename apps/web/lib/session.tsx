"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "./api";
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
  isPlatformUser: boolean;
  mfaEnabled?: boolean;
}

export interface MePayload {
  user: SessionUser;
  activeTenantId: string | null;
  activePropertyId: string | null;
  roles: string[];
  permissions: string[];
  allowedPropertyIds: string[] | null;
  organisations: SessionOrg[];
}

interface SessionContextValue {
  token: string | null;
  refreshToken: string | null;
  tenantId: string | null;
  me: MePayload | null;
  loading: boolean;
  theme: "dark" | "light";
  locale: SupportedLocale;
  toggleTheme: () => void;
  setLocale: (next: SupportedLocale) => void;
  t: (key: string) => string;
  setSessionTokens: (accessToken: string, refreshToken: string, tenantId?: string | null) => void;
  switchTenant: (tenantId: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [me, setMe] = useState<MePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [locale, setLocaleState] = useState<SupportedLocale>("en-IN");

  useEffect(() => {
    const savedToken = localStorage.getItem("f360_access_token");
    const savedRefresh = localStorage.getItem("f360_refresh_token");
    const savedTenant = localStorage.getItem("f360_tenant_id");
    const savedTheme = (localStorage.getItem("f360_theme") as "dark" | "light") || "dark";
    const savedLocale = (localStorage.getItem("f360_locale") as SupportedLocale) || "en-IN";
    setTheme(savedTheme);
    setLocaleState(savedLocale);
    document.documentElement.setAttribute("data-theme", savedTheme);

    if (savedToken) {
      setToken(savedToken);
      setRefreshToken(savedRefresh);
      setTenantId(savedTenant);
    } else {
      setLoading(false);
    }

    const onRefreshed = (ev: Event) => {
      const detail = (ev as CustomEvent<{ accessToken: string; refreshToken: string }>).detail;
      if (detail?.accessToken) setToken(detail.accessToken);
      if (detail?.refreshToken) setRefreshToken(detail.refreshToken);
    };
    window.addEventListener("f360:tokens-refreshed", onRefreshed);
    return () => window.removeEventListener("f360:tokens-refreshed", onRefreshed);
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
      localStorage.removeItem("f360_access_token");
      localStorage.removeItem("f360_refresh_token");
      localStorage.removeItem("f360_tenant_id");
      setToken(null);
      setRefreshToken(null);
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
    newRefreshToken: string,
    nextTenantId?: string | null
  ) => {
    localStorage.setItem("f360_access_token", accessToken);
    localStorage.setItem("f360_refresh_token", newRefreshToken);
    if (nextTenantId) {
      localStorage.setItem("f360_tenant_id", nextTenantId);
      setTenantId(nextTenantId);
    } else {
      localStorage.removeItem("f360_tenant_id");
      setTenantId(null);
    }
    setToken(accessToken);
    setRefreshToken(newRefreshToken);
  };

  const switchTenant = async (nextTenantId: string) => {
    if (token) {
      try {
        const res = await apiRequest<{
          accessToken: string;
          refreshToken: string;
          activeTenantId: string;
        }>("/auth/switch-organisation", {
          method: "POST",
          token,
          tenantId,
          body: { tenantId: nextTenantId },
        });
        localStorage.setItem("f360_access_token", res.accessToken);
        localStorage.setItem("f360_refresh_token", res.refreshToken);
        localStorage.setItem("f360_tenant_id", res.activeTenantId);
        setToken(res.accessToken);
        setRefreshToken(res.refreshToken);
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

  const logout = async () => {
    if (token && refreshToken) {
      await apiRequest("/auth/logout", {
        method: "POST",
        token,
        body: { refreshToken },
      }).catch(() => undefined);
    }
    localStorage.removeItem("f360_access_token");
    localStorage.removeItem("f360_refresh_token");
    localStorage.removeItem("f360_tenant_id");
    setToken(null);
    setRefreshToken(null);
    setTenantId(null);
    setMe(null);
  };

  return (
    <SessionContext.Provider
      value={{
        token,
        refreshToken,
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
