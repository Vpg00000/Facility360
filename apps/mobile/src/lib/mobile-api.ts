import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import {
  OfflineActionType,
  OfflineMutationQueue,
  SyncBatchResponseItem,
} from "@facility360/mobile-sdk";

const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

// Offline business mutation queue stays in AsyncStorage cleanly separated from secrets.
export const mobileOfflineQueue = new OfflineMutationQueue({
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
});

const REFRESH_STORAGE_KEY = "f360_mobile_refresh_token";
const ACTIVE_TENANT_KEY = "f360_mobile_active_tenant";

// Fallback volatile in-memory map ONLY when SecureStore hardware/web is unavailable.
const volatileMemoryStore = new Map<string, string>();
let inflightMobileRefresh: Promise<string | null> | null = null;
let onTokenUpdated: ((accessToken: string | null) => void) | null = null;

export class MobileApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

async function secureSet(key: string, value: string | null): Promise<void> {
  const available = await SecureStore.isAvailableAsync().catch(() => false);
  if (value === null) {
    volatileMemoryStore.delete(key);
    if (available) await SecureStore.deleteItemAsync(key).catch(() => undefined);
    return;
  }
  if (available) {
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } else {
    volatileMemoryStore.set(key, value);
  }
}

async function secureGet(key: string): Promise<string | null> {
  const available = await SecureStore.isAvailableAsync().catch(() => false);
  if (available) {
    return SecureStore.getItemAsync(key).catch(() => null);
  }
  return volatileMemoryStore.get(key) ?? null;
}

export async function setMobileRefreshToken(refreshToken: string | null) {
  await secureSet(REFRESH_STORAGE_KEY, refreshToken);
}

export async function getMobileRefreshToken(): Promise<string | null> {
  return secureGet(REFRESH_STORAGE_KEY);
}

export async function setMobileActiveTenant(tenantId: string | null) {
  await secureSet(ACTIVE_TENANT_KEY, tenantId);
}

export async function getMobileActiveTenant(): Promise<string | null> {
  return secureGet(ACTIVE_TENANT_KEY);
}

export function registerMobileTokenListener(cb: ((accessToken: string | null) => void) | null) {
  onTokenUpdated = cb;
}

export async function refreshMobileToken(): Promise<string | null> {
  if (inflightMobileRefresh) return inflightMobileRefresh;
  inflightMobileRefresh = (async () => {
    try {
      const rt = await getMobileRefreshToken();
      if (!rt) return null;
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) {
        await setMobileRefreshToken(null);
        onTokenUpdated?.(null);
        return null;
      }
      const json = await res.json().catch(() => ({}));
      const data = json?.data ?? json;
      if (!data?.accessToken) return null;
      if (data.refreshToken) {
        await setMobileRefreshToken(data.refreshToken);
      }
      onTokenUpdated?.(data.accessToken as string);
      return data.accessToken as string;
    } catch {
      return null;
    } finally {
      inflightMobileRefresh = null;
    }
  })();
  return inflightMobileRefresh;
}

export async function mobileLogout(accessToken: string | null): Promise<void> {
  const rt = await getMobileRefreshToken();
  if (accessToken) {
    await fetch(`${API_BASE}/auth/logout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(rt ? { refreshToken: rt } : {}),
    }).catch(() => undefined);
  }
  await setMobileRefreshToken(null);
  await setMobileActiveTenant(null);
}

export async function mobileLogoutAll(accessToken: string | null): Promise<void> {
  if (accessToken) {
    await fetch(`${API_BASE}/auth/logout-all`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({}),
    }).catch(() => undefined);
  }
  await setMobileRefreshToken(null);
  await setMobileActiveTenant(null);
}

export async function mobileRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    tenantId?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const send = async (bearer?: string | null) => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (bearer) headers["Authorization"] = `Bearer ${bearer}`;
    if (options.tenantId) headers["x-tenant-id"] = options.tenantId;

    return fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  };

  let res = await send(options.token);
  if (
    res.status === 401 &&
    options.token &&
    path !== "/auth/refresh" &&
    path !== "/auth/login" &&
    path !== "/auth/mfa/challenge"
  ) {
    const freshToken = await refreshMobileToken();
    if (freshToken) {
      res = await send(freshToken);
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new MobileApiError(
      json?.error?.code ?? "REQUEST_FAILED",
      json?.error?.message ?? json?.message ?? `HTTP ${res.status}`,
      res.status,
      json?.error?.details
    );
  }
  return (json.data ?? json) as T;
}

export async function enqueueOrSyncAction(params: {
  token: string;
  tenantId: string;
  actionType: OfflineActionType;
  payload: Record<string, unknown>;
  forceOffline?: boolean;
}) {
  const idempotencyKey = `mob_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  await mobileOfflineQueue.enqueue({
    idempotencyKey,
    actionType: params.actionType,
    payload: params.payload,
  });

  if (params.forceOffline) {
    const items = await mobileOfflineQueue.list();
    return {
      queuedOffline: true,
      pendingCount: items.filter((i) => i.status === "PENDING").length,
    };
  }

  const flushRes = await mobileOfflineQueue.flush(async (mutations) =>
    mobileRequest<SyncBatchResponseItem[]>("/mobile/sync/batch", {
      method: "POST",
      token: params.token,
      tenantId: params.tenantId,
      body: { mutations },
    })
  );
  return {
    queuedOffline: flushRes.pendingCount > 0,
    pendingCount: flushRes.pendingCount,
    syncedCount: flushRes.syncedCount,
    conflictCount: flushRes.conflictCount,
  };
}
