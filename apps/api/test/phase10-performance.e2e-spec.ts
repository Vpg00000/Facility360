import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";

describe("Phase 10 Performance & Concurrency Load Verification (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("handles 25 concurrent RLS-isolated dashboard, ERP P&L, and operational queries within latency SLA with zero failures", async () => {
    const loginRes = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "owner@uvg.example", password: "Facility360@Demo!" })
      .expect(200);
    const token = loginRes.body.data.accessToken as string;

    const endpoints = [
      "/api/v1/properties/dashboard",
      "/api/v1/finance/profitability",
      "/api/v1/work-orders",
      "/api/v1/notifications",
      "/api/v1/subscriptions/current",
    ];

    const start = Date.now();
    const calls = Array.from({ length: 25 }, (_, i) =>
      request(app.getHttpServer())
        .get(endpoints[i % endpoints.length])
        .set("Authorization", `Bearer ${token}`)
        .expect(200)
    );

    const responses = await Promise.all(calls);
    const elapsedMs = Date.now() - start;

    expect(responses).toHaveLength(25);
    expect(responses.every((r) => r.body.success === true)).toBe(true);
    expect(elapsedMs).toBeLessThan(5000);
  });
});
