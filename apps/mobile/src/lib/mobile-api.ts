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

export async function mobileRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    tenantId?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  if (options.tenantId) headers["x-tenant-id"] = options.tenantId;

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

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
