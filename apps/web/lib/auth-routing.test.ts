import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolvePostLoginRoute } from "./auth-routing";

describe("Authentication routing & token storage hardening", () => {
  it("routes each role category cleanly via centralized resolvePostLoginRoute", () => {
    expect(resolvePostLoginRoute({ isPlatformUser: true, roles: ["ORG_OWNER"] })).toBe("/super-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["ORG_OWNER"] })).toBe("/org-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["ORG_DIRECTOR"] })).toBe("/org-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["ORG_GM"] })).toBe("/org-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["ORG_HR_MANAGER"] })).toBe("/org-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["PROPERTY_MANAGER"] })).toBe("/property-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["FACILITY_MANAGER"] })).toBe("/property-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["RECEPTIONIST"] })).toBe("/property-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["COMMITTEE_MEMBER"] })).toBe("/property-admin");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["TECHNICIAN"] })).toBe("/workforce");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["STOREKEEPER"] })).toBe("/workforce");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["CONTRACTOR"] })).toBe("/workforce");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["RESIDENT"] })).toBe("/portal");
    expect(resolvePostLoginRoute({ isPlatformUser: false, roles: ["TENANT"] })).toBe("/portal");
  });

  it("never stores access or refresh tokens in browser localStorage", () => {
    const sessionSrc = fs.readFileSync(path.resolve(__dirname, "session.tsx"), "utf8");
    const apiSrc = fs.readFileSync(path.resolve(__dirname, "api.ts"), "utf8");
    const loginSrc = fs.readFileSync(path.resolve(__dirname, "../app/login/page.tsx"), "utf8");

    expect(sessionSrc).not.toMatch(/localStorage\.setItem\(["']f360_(access|refresh)_token/);
    expect(apiSrc).not.toMatch(/localStorage\.(get|set)Item\(["']f360_(access|refresh)_token/);
    expect(apiSrc).toMatch(/credentials:\s*["']include["']/);
    expect(loginSrc).not.toMatch(/DEMO_ACCOUNTS/);
    expect(loginSrc).not.toMatch(/Facility360@Demo!/);
  });
});
