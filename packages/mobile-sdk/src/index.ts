export type MobileExperience =
  | "CUSTOMER_RESIDENT"
  | "OFFICE_EMPLOYEE"
  | "TECHNICIAN"
  | "HOUSEKEEPING"
  | "GUARD_RECEPTION"
  | "SUPERVISOR";

export type OfflineActionType =
  | "WORK_ORDER_UPDATE"
  | "WORK_ORDER_CHECKLIST"
  | "METER_READING_SUBMIT"
  | "ATTENDANCE_CHECKIN"
  | "HOUSEKEEPING_LOG"
  | "PATROL_SCAN";

export interface OfflineMutationItem {
  idempotencyKey: string;
  actionType: OfflineActionType;
  payload: Record<string, unknown>;
  clientTimestamp: string;
  status: "PENDING" | "CONFLICT" | "SYNCED";
  retryCount: number;
  lastError?: string;
}

export interface QueueStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface SyncBatchResponseItem {
  idempotencyKey: string;
  status: "APPLIED" | "DEDUPLICATED" | "CONFLICT" | "ERROR";
  result?: unknown;
  error?: string;
}

export function createMemoryQueueStorage(): QueueStorageAdapter {
  const store = new Map<string, string>();
  return {
    async getItem(key) {
      return store.get(key) ?? null;
    },
    async setItem(key, value) {
      store.set(key, value);
    },
  };
}

export function resolveMobileExperience(roles: readonly string[]): {
  experience: MobileExperience;
  appVariant: "CUSTOMER" | "WORKFORCE";
  tabs: string[];
} {
  if (
    roles.includes("SECURITY_GUARD") ||
    roles.includes("SECURITY_SUPERVISOR") ||
    roles.includes("RECEPTIONIST")
  ) {
    return {
      experience: "GUARD_RECEPTION",
      appVariant: "WORKFORCE",
      tabs: ["Gate Passes", "QR Patrol", "Deliveries", "SOS"],
    };
  }
  if (roles.includes("HOUSEKEEPING_STAFF")) {
    return {
      experience: "HOUSEKEEPING",
      appVariant: "WORKFORCE",
      tabs: ["My Zones", "Checklists", "Attendance", "Offline Sync"],
    };
  }
  if (
    roles.includes("TECHNICIAN") ||
    roles.includes("CONTRACTOR") ||
    roles.includes("DRIVER") ||
    roles.includes("ELECTRICIAN") ||
    roles.includes("PLUMBER") ||
    roles.includes("HVAC_TECHNICIAN") ||
    roles.includes("STOREKEEPER")
  ) {
    return {
      experience: "TECHNICIAN",
      appVariant: "WORKFORCE",
      tabs: ["Work Orders", "QR Asset", "Attendance", "Offline Sync"],
    };
  }
  if (
    roles.includes("SITE_SUPERVISOR") ||
    roles.includes("PROPERTY_MANAGER") ||
    roles.includes("FACILITY_MANAGER")
  ) {
    return {
      experience: "SUPERVISOR",
      appVariant: "WORKFORCE",
      tabs: ["Work Orders", "HK Verify", "SOS", "Offline Sync"],
    };
  }
  if (roles.includes("OFFICE_EMPLOYEE") || roles.includes("OFFICE_ADMIN")) {
    return {
      experience: "OFFICE_EMPLOYEE",
      appVariant: "CUSTOMER",
      tabs: ["My Office", "Desks & Rooms", "Visitors", "Requests", "SOS"],
    };
  }
  return {
    experience: "CUSTOMER_RESIDENT",
    appVariant: "CUSTOMER",
    tabs: ["My Home", "Visitors", "Complaints", "Events & Amenities", "SOS"],
  };
}

export function parseDeepLink(url: string): {
  target: "WORK_ORDER" | "VISITOR_PASS" | "COMPLAINT" | "SOS" | "HOME";
  entityId?: string;
} {
  const cleaned = url.replace(/^facility360:\/\//i, "").replace(/^\/+/, "");
  const [segment, id] = cleaned.split("/");
  if (segment === "work-orders" && id) return { target: "WORK_ORDER", entityId: id };
  if (segment === "visitors" && id) return { target: "VISITOR_PASS", entityId: id };
  if (segment === "complaints" && id) return { target: "COMPLAINT", entityId: id };
  if (segment === "sos" && id) return { target: "SOS", entityId: id };
  return { target: "HOME" };
}

export class OfflineMutationQueue {
  private readonly storageKey: string;

  constructor(
    private readonly storage: QueueStorageAdapter,
    storageKey = "facility360_offline_mutations_v1"
  ) {
    this.storageKey = storageKey;
  }

  async list(): Promise<OfflineMutationItem[]> {
    const raw = await this.storage.getItem(this.storageKey);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private async save(items: OfflineMutationItem[]): Promise<void> {
    await this.storage.setItem(this.storageKey, JSON.stringify(items));
  }

  async enqueue(params: {
    idempotencyKey: string;
    actionType: OfflineActionType;
    payload: Record<string, unknown>;
    clientTimestamp?: string;
  }): Promise<OfflineMutationItem[]> {
    const items = await this.list();
    if (items.some((i) => i.idempotencyKey === params.idempotencyKey)) {
      return items;
    }

    const next: OfflineMutationItem[] = [
      ...items,
      {
        idempotencyKey: params.idempotencyKey,
        actionType: params.actionType,
        payload: params.payload,
        clientTimestamp: params.clientTimestamp ?? new Date().toISOString(),
        status: "PENDING",
        retryCount: 0,
      },
    ];
    await this.save(next);
    return next;
  }

  async flush(
    sendBatch: (
      mutations: Array<{
        idempotencyKey: string;
        actionType: OfflineActionType;
        payload: Record<string, unknown>;
        clientTimestamp: string;
      }>
    ) => Promise<SyncBatchResponseItem[]>
  ): Promise<{
    syncedCount: number;
    conflictCount: number;
    pendingCount: number;
    items: OfflineMutationItem[];
  }> {
    const items = await this.list();
    const pending = items.filter((i) => i.status === "PENDING");
    if (pending.length === 0) {
      return {
        syncedCount: items.filter((i) => i.status === "SYNCED").length,
        conflictCount: items.filter((i) => i.status === "CONFLICT").length,
        pendingCount: 0,
        items,
      };
    }

    let results: SyncBatchResponseItem[];
    try {
      results = await sendBatch(
        pending.map((p) => ({
          idempotencyKey: p.idempotencyKey,
          actionType: p.actionType,
          payload: p.payload,
          clientTimestamp: p.clientTimestamp,
        }))
      );
    } catch (err) {
      const incremented = items.map((i) =>
        i.status === "PENDING"
          ? {
              ...i,
              retryCount: i.retryCount + 1,
              lastError: err instanceof Error ? err.message : "Network unavailable",
            }
          : i
      );
      await this.save(incremented);
      return {
        syncedCount: incremented.filter((i) => i.status === "SYNCED").length,
        conflictCount: incremented.filter((i) => i.status === "CONFLICT").length,
        pendingCount: incremented.filter((i) => i.status === "PENDING").length,
        items: incremented,
      };
    }

    const resultByKey = new Map(results.map((r) => [r.idempotencyKey, r]));
    const updated = items.map((item) => {
      const res = resultByKey.get(item.idempotencyKey);
      if (!res) return item;
      if (res.status === "APPLIED" || res.status === "DEDUPLICATED") {
        return { ...item, status: "SYNCED" as const, lastError: undefined };
      }
      if (res.status === "CONFLICT" || res.status === "ERROR") {
        return {
          ...item,
          status: "CONFLICT" as const,
          lastError: res.error ?? "Server rejected mutation",
        };
      }
      return item;
    });

    await this.save(updated);
    return {
      syncedCount: updated.filter((i) => i.status === "SYNCED").length,
      conflictCount: updated.filter((i) => i.status === "CONFLICT").length,
      pendingCount: updated.filter((i) => i.status === "PENDING").length,
      items: updated,
    };
  }
}
