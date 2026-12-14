import * as crypto from "node:crypto";

/**
 * Razorpay credentials.
 *
 * Production never falls back to embedded development secrets: missing
 * configuration is a hard failure. Non-production environments may use the
 * documented dev fallbacks so local development works without live keys.
 */
function requireEnv(name: string, devFallback: string): string {
  const value = process.env[name];
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return devFallback;
}

export function getRazorpayKeyId(): string {
  return requireEnv("RAZORPAY_KEY_ID", "rzp_test_dev_key_id");
}

export function getRazorpayKeySecret(): string {
  return requireEnv("RAZORPAY_KEY_SECRET", "facility360_dev_razorpay_secret");
}

export function getRazorpayWebhookSecret(): string {
  return requireEnv("RAZORPAY_WEBHOOK_SECRET", "facility360_dev_webhook_secret");
}

export function computeHmacSha256Hex(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

export function verifyHmacSha256Signature(
  payload: string,
  providedHex: string,
  secret: string
): boolean {
  if (!providedHex || !/^[0-9a-fA-F]+$/.test(providedHex)) {
    return false;
  }
  const expectedHex = computeHmacSha256Hex(payload, secret);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const providedBuf = Buffer.from(providedHex.toLowerCase(), "hex");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
