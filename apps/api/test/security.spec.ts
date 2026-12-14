import {
  hasAllPermissions,
  hasAnyPermission,
  PERMISSIONS,
} from "@facility360/permissions";
import {
  computeTotp,
  decryptSecret,
  encryptSecret,
  generateBase32Secret,
  verifyTotp,
} from "../src/modules/auth/totp.util";

describe("RBAC Permissions & TOTP Security Unit Tests", () => {
  it("validates hasAllPermissions and hasAnyPermission accurately", () => {
    const granted = [PERMISSIONS.PROPERTY_READ, PERMISSIONS.COMPLAINT_CREATE];
    expect(hasAllPermissions(granted, [PERMISSIONS.PROPERTY_READ])).toBe(true);
    expect(
      hasAllPermissions(granted, [
        PERMISSIONS.PROPERTY_READ,
        PERMISSIONS.PROPERTY_CREATE,
      ])
    ).toBe(false);
    expect(
      hasAnyPermission(granted, [
        PERMISSIONS.FINANCE_VIEW,
        PERMISSIONS.COMPLAINT_CREATE,
      ])
    ).toBe(true);
    expect(hasAllPermissions(granted, [])).toBe(true);
  });

  it("generates, encrypts, decrypts, and verifies TOTP codes", () => {
    const key =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const secret = generateBase32Secret();
    const encrypted = encryptSecret(secret, key);
    expect(encrypted).not.toContain(secret);

    const decrypted = decryptSecret(encrypted, key);
    expect(decrypted).toBe(secret);

    const code = computeTotp(decrypted);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotp(decrypted, code)).toBe(true);
    expect(verifyTotp(decrypted, "000000")).toBe(false);
  });
});
