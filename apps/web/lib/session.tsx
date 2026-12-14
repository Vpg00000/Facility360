"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "./api";

export interface SessionOrg {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  isPlatformUser: boolean;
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
  toggleTheme: () => void;
  setSessionTokens: (accessToken: string, refreshToken: string, tenantId?: string | null) => void;
  switchTenant: (tenantId: string) => void;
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

  useEffect(() => {
    const savedToken = localStorage.getItem("f360_access_token");
    const savedRefresh = localStorage.getItem("f360_refresh_token");
    const savedTenant = localStorage.getItem("f360_tenant_id");
    const savedTheme = (localStorage.getItem("f360_theme") as "dark" | "light") || "dark";
    setTheme(savedTheme);
    document.documentElement.setAttribute("data-theme", savedTheme);

    if (savedToken) {
      setToken(savedToken);
      setRefreshToken(savedRefresh);
      setTenantId(savedTenant);
    } else {
      setLoading(false);
    }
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

  const switchTenant = (nextTenantId: string) => {
    localStorage.setItem("f360_tenant_id", nextTenantId);
    setTenantId(nextTenantId);
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("f360_theme", next);
    document.documentElement.setAttribute("data-theme", next);
  };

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
        toggleTheme,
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
