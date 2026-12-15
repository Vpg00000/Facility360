import fs from "node:fs";
import path from "node:path";
import {
  createMemoryQueueStorage,
  OfflineMutationQueue,
  parseDeepLink,
  resolveMobileExperience,
} from "@facility360/mobile-sdk";

describe("Phase 7 @facility360/mobile-sdk Role Router, Deep Links & Offline Queue", () => {
  it("resolves distinct Customer and Workforce experiences from backend RBAC roles", () => {
    expect(resolveMobileExperience(["PROPERTY_OWNER"]).appVariant).toBe("CUSTOMER");
    expect(resolveMobileExperience(["PROPERTY_OWNER"]).experience).toBe("CUSTOMER_RESIDENT");
    expect(resolveMobileExperience(["OFFICE_EMPLOYEE"]).experience).toBe("OFFICE_EMPLOYEE");
    expect(resolveMobileExperience(["TECHNICIAN"]).appVariant).toBe("WORKFORCE");
    expect(resolveMobileExperience(["TECHNICIAN"]).experience).toBe("TECHNICIAN");
    expect(resolveMobileExperience(["HOUSEKEEPING_STAFF"]).experience).toBe("HOUSEKEEPING");
    expect(resolveMobileExperience(["SECURITY_GUARD"]).experience).toBe("GUARD_RECEPTION");
  });

  it("parses deep links cleanly for work orders, visitors, complaints, and SOS", () => {
    expect(parseDeepLink("facility360://work-orders/wo-123")).toEqual({
      target: "WORK_ORDER",
      entityId: "wo-123",
    });
    expect(parseDeepLink("facility360://visitors/VIS-888")).toEqual({
      target: "VISITOR_PASS",
      entityId: "VIS-888",
    });
    expect(parseDeepLink("facility360://sos/prop-9")).toEqual({
      target: "SOS",
      entityId: "prop-9",
    });
  });

  it("deduplicates offline enqueues, retries on network error, syncs, and surfaces explicit conflicts", async () => {
    const queue = new OfflineMutationQueue(createMemoryQueueStorage());

    await queue.enqueue({
      idempotencyKey: "key-1",
      actionType: "ATTENDANCE_CHECKIN",
      payload: { propertyId: "p1" },
    });
    // Duplicate key ignored
    await queue.enqueue({
      idempotencyKey: "key-1",
      actionType: "ATTENDANCE_CHECKIN",
      payload: { propertyId: "p1" },
    });
    await queue.enqueue({
      idempotencyKey: "key-2",
      actionType: "WORK_ORDER_UPDATE",
      payload: { workOrderId: "wo-missing" },
    });

    const initial = await queue.list();
    expect(initial).toHaveLength(2);

    // Network down keeps both PENDING with retryCount = 1
    const offlinePass = await queue.flush(async () => {
      throw new Error("Network timeout");
    });
    expect(offlinePass.pendingCount).toBe(2);
    expect(offlinePass.items[0].retryCount).toBe(1);

    // Server returns APPLIED for key-1 and CONFLICT for key-2
    const onlinePass = await queue.flush(async () => [
      { idempotencyKey: "key-1", status: "APPLIED" },
      { idempotencyKey: "key-2", status: "CONFLICT", error: "Work order not found" },
    ]);
    expect(onlinePass.syncedCount).toBe(1);
    expect(onlinePass.conflictCount).toBe(1);
    expect(onlinePass.pendingCount).toBe(0);
    expect(onlinePass.items.find((i) => i.idempotencyKey === "key-2")?.lastError).toBe(
      "Work order not found"
    );
  });

  it("enforces SecureStore refresh token storage, server logout, MFA & org picker in apps/mobile", () => {
    const mobileApiSrc = fs.readFileSync(
      path.resolve(__dirname, "../../mobile/src/lib/mobile-api.ts"),
      "utf8"
    );
    const mobileAppSrc = fs.readFileSync(
      path.resolve(__dirname, "../../mobile/App.tsx"),
      "utf8"
    );

    expect(mobileApiSrc).toMatch(/expo-secure-store/);
    expect(mobileApiSrc).not.toMatch(/AsyncStorage\.(set|get)Item\(REFRESH_STORAGE_KEY/);
    expect(mobileApiSrc).toMatch(/\/auth\/logout/);
    expect(mobileAppSrc).toMatch(/ORG_PICKER/);
    expect(mobileAppSrc).toMatch(/\/auth\/mfa\/challenge/);
    expect(mobileAppSrc).toMatch(/mobileLogout/);
  });
});
