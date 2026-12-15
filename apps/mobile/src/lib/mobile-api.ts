import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  OfflineActionType,
  OfflineMutationQueue,
  SyncBatchResponseItem,
} from "@facility360/mobile-sdk";

const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export const mobileOfflineQueue = new OfflineMutationQueue({
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
});

const REFRESH_STORAGE_KEY = "f360_mobile_refresh_token";
let inflightMobileRefresh: Promise<string | null> | null = null;
let onTokenUpdated: ((accessToken: string) => void) | null = null;

export async function setMobileRefreshToken(refreshToken: string | null) {
  if (refreshToken) await AsyncStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
  else await AsyncStorage.removeItem(REFRESH_STORAGE_KEY);
}

export function registerMobileTokenListener(cb: ((accessToken: string) => void) | null) {
  onTokenUpdated = cb;
}

async function refreshMobileToken(): Promise<string | null> {
  if (inflightMobileRefresh) return inflightMobileRefresh;
  inflightMobileRefresh = (async () => {
    try {
      const rt = await AsyncStorage.getItem(REFRESH_STORAGE_KEY);
      if (!rt) return null;
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) return null;
      const json = await res.json().catch(() => ({}));
      const data = json?.data ?? json;
      if (!data?.accessToken) return null;
      if (data.refreshToken) {
        await AsyncStorage.setItem(REFRESH_STORAGE_KEY, data.refreshToken);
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
  if (res.status === 401 && options.token && path !== "/auth/refresh" && path !== "/auth/login") {
    const freshToken = await refreshMobileToken();
    if (freshToken) {
      res = await send(freshToken);
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message ?? json?.message ?? `HTTP ${res.status}`);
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
    ...flushRes,
  };
}
