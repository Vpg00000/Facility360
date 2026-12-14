/**
 * FACILITY360 — Task Centre calendar input validation E2E
 */

import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";

describe("Task Centre — calendar query validation", () => {
  let app: INestApplication;
  let token = "";
  let tenantId = "";

  beforeAll(async () => {
    const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = ref.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();

    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "pm@uvg.example", password: "Facility360@Demo!" })
      .expect(200);
    token = res.body.data.accessToken;
    tenantId = res.body.data.organisations[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (q: string) =>
    request(app.getHttpServer())
      .get(`/api/v1/tasks/calendar?${q}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId);

  it("rejects non-numeric days", async () => {
    await get("days=abc").expect(400);
  });

  it("rejects zero, negative and over-max days", async () => {
    await get("days=0").expect(400);
    await get("days=-5").expect(400);
    await get("days=91").expect(400);
    await get("days=1.5").expect(400);
  });

  it("accepts valid integer days and default", async () => {
    const ok = await get("days=30").expect(200);
    expect(ok.body.data.items).toBeInstanceOf(Array);
    const def = await get("").expect(200);
    expect(def.body.data.items).toBeInstanceOf(Array);
  });

  it("rejects unauthenticated requests", async () => {
    await request(app.getHttpServer()).get("/api/v1/tasks/calendar?days=30").expect(401);
  });
});
