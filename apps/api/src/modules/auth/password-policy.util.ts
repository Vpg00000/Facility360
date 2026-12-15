import argon2 from "argon2";
import { BadRequestException } from "@nestjs/common";

const COMMON_WEAK_PASSWORDS = new Set([
  "password",
  "password123",
  "password1234",
  "1234567890",
  "0123456789",
  "qwerty12345",
  "qwertyuiop",
  "admin12345",
  "administrator",
  "letmein123",
  "welcome123",
  "facility360",
  "facility360123",
  "iloveyou123",
  "passw0rd123",
  "changeme123",
  "trustno123",
]);

export const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.trim().replace(/[^\d+]/g, "");
}

export function validatePasswordStrength(password: string): void {
  if (!password || password.length < 10 || password.length > 128) {
    throw new BadRequestException({
      code: "WEAK_PASSWORD",
      message: "Password or passphrase must be between 10 and 128 characters.",
    });
  }
  const lowered = password.toLowerCase().trim();
  if (COMMON_WEAK_PASSWORDS.has(lowered)) {
    throw new BadRequestException({
      code: "COMPROMISED_PASSWORD",
      message: "This password is too common or known to be compromised. Choose a stronger password or passphrase.",
    });
  }
  if (/^(.)\1+$/.test(password)) {
    throw new BadRequestException({
      code: "WEAK_PASSWORD",
      message: "Password cannot consist of a single repeated character.",
    });
  }
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string, candidate: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, candidate);
  } catch {
    return false;
  }
}

export function needsPasswordRehash(hash: string): boolean {
  try {
    return argon2.needsRehash(hash, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}
