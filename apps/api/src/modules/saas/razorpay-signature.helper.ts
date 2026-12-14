import * as crypto from "node:crypto";

export function getRazorpayKeySecret(): string {
  return process.env.RAZORPAY_KEY_SECRET ?? "facility360_dev_razorpay_secret";
}

export function getRazorpayWebhookSecret(): string {
  return process.env.RAZORPAY_WEBHOOK_SECRET ?? "facility360_dev_webhook_secret";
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
