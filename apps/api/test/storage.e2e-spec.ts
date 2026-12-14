/**
 * FACILITY360 — Media Storage E2E (requires S3/MinIO)
 *
 * Exercises the real upload pipeline: presign -> PUT to object storage ->
 * confirm (byte-level signature verification) -> signed GET.
 *
 * The suite is skipped unless S3_BUCKET/S3_ACCESS_KEY/S3_SECRET_KEY are set.
 * Point S3_ENDPOINT at a MinIO instance (e.g. http://localhost:9000) for
 * local/CI runs; against AWS S3 omit S3_ENDPOINT.
 */

import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";

const S3_CONFIGURED = Boolean(
  process.env.S3_BUCKET && process.env.S3_ACCESS_KEY && process.env.S3_SECRET_KEY
);

// 1x1 transparent PNG
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

describe("Media Storage E2E", () => {
  let app: INestApplication;

  beforeAll(async () => {
    if (!S3_CONFIGURED) return;
    const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = ref.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  const sessionCache = new Map<string, { token: string; tenantId: string }>();
  async function login(email: string, password = "Facility360@Demo!") {
    const cached = sessionCache.get(email);
    if (cached) return cached;
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    const d = res.body.data;
    const session = { token: d.accessToken, tenantId: d.organisations[0].id as string };
    sessionCache.set(email, session);
    return session;
  }

  async function presign(
    token: string,
    tenantId: string,
    mimeType: string,
    sizeBytes: number
  ) {
    const res = await request(app.getHttpServer())
      .post("/api/v1/storage/presign")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        category: "FEED_IMAGE",
        fileName: "test.png",
        mimeType,
        sizeBytes,
      })
      .expect(201);
    return res.body.data as {
      uploadToken: string;
      objectKey: string;
      presignedUrl: string;
      expiresAt: string;
    };
  }

  async function putToStorage(url: string, body: Buffer, mimeType: string) {
    const res = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": mimeType },
      body: new Uint8Array(body),
    });
    if (!res.ok) throw new Error(`PUT failed: ${res.status}`);
  }

  (S3_CONFIGURED ? describe : describe.skip)("with S3 configured", () => {
    it("presign -> PUT -> confirm -> signed GET round-trip", async () => {
      const pm = await login("pm@uvg.example");

      const pre = await presign(pm.token, pm.tenantId, "image/png", PNG_1PX.length);
      expect(pre.objectKey).toMatch(/^tenants\//);
      expect(pre.presignedUrl).toBeTruthy();

      await putToStorage(pre.presignedUrl, PNG_1PX, "image/png");

      const confirm = await request(app.getHttpServer())
        .post("/api/v1/storage/confirm")
        .set("Authorization", `Bearer ${pm.token}`)
        .set("X-Tenant-Id", pm.tenantId)
        .send({ objectKey: pre.objectKey, entityType: "pending" })
        .expect(201);
      expect(confirm.body.data.isConfirmed).toBe(true);
      expect(confirm.body.data.mimeType).toBe("image/png");

      // Signed GET returns the stored bytes
      const urlRes = await request(app.getHttpServer())
        .get(`/api/v1/storage/url?key=${encodeURIComponent(pre.objectKey)}`)
        .set("Authorization", `Bearer ${pm.token}`)
        .set("X-Tenant-Id", pm.tenantId)
        .expect(200);
      const signedGet = await fetch(urlRes.body.data.url ?? urlRes.body.data.presignedUrl ?? urlRes.body.data);
      expect(signedGet.ok).toBe(true);
      const bytes = Buffer.from(await signedGet.arrayBuffer());
      expect(bytes.equals(PNG_1PX)).toBe(true);
    });

    it("rejects content whose bytes do not match the declared type", async () => {
      const pm = await login("pm@uvg.example");
      const fake = Buffer.from("<html><body>not an image</body></html>");

      const pre = await presign(pm.token, pm.tenantId, "image/png", fake.length);
      // PUT with the authorised content type (S3 stores what we send)
      await putToStorage(pre.presignedUrl, fake, "image/png");

      const res = await request(app.getHttpServer())
        .post("/api/v1/storage/confirm")
        .set("Authorization", `Bearer ${pm.token}`)
        .set("X-Tenant-Id", pm.tenantId)
        .send({ objectKey: pre.objectKey, entityType: "pending" });

      expect(res.status).toBe(403);
      expect(res.body.error?.code).toBe("SIGNATURE_MISMATCH");
    });

    it("confirm is idempotent — second confirm returns the same attachment", async () => {
      const pm = await login("pm@uvg.example");
      const pre = await presign(pm.token, pm.tenantId, "image/png", PNG_1PX.length);
      await putToStorage(pre.presignedUrl, PNG_1PX, "image/png");

      const first = await request(app.getHttpServer())
        .post("/api/v1/storage/confirm")
        .set("Authorization", `Bearer ${pm.token}`)
        .set("X-Tenant-Id", pm.tenantId)
        .send({ objectKey: pre.objectKey, entityType: "pending" })
        .expect(201);

      const second = await request(app.getHttpServer())
        .post("/api/v1/storage/confirm")
        .set("Authorization", `Bearer ${pm.token}`)
        .set("X-Tenant-Id", pm.tenantId)
        .send({ objectKey: pre.objectKey, entityType: "pending" })
        .expect(201);

      expect(second.body.data.id).toBe(first.body.data.id);
    });

    it("unattached media is not readable by other users", async () => {
      const pm = await login("pm@uvg.example");
      const resident = await login("resident@uvg.example");

      const pre = await presign(pm.token, pm.tenantId, "image/png", PNG_1PX.length);
      await putToStorage(pre.presignedUrl, PNG_1PX, "image/png");
      await request(app.getHttpServer())
        .post("/api/v1/storage/confirm")
        .set("Authorization", `Bearer ${pm.token}`)
        .set("X-Tenant-Id", pm.tenantId)
        .send({ objectKey: pre.objectKey, entityType: "pending" })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/storage/url?key=${encodeURIComponent(pre.objectKey)}`)
        .set("Authorization", `Bearer ${resident.token}`)
        .set("X-Tenant-Id", resident.tenantId);
      expect([403, 404]).toContain(res.status);
    });
  });
});
