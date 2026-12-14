import {
  BadGatewayException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  getRazorpayKeyId,
  getRazorpayKeySecret,
} from "./razorpay-signature.helper";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status: string;
}

export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  error_description?: string;
}

function authHeader(): string {
  return `Basic ${Buffer.from(`${getRazorpayKeyId()}:${getRazorpayKeySecret()}`).toString("base64")}`;
}

function isConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

/**
 * Create a real Razorpay order. Fails safely when gateway credentials are
 * absent — a locally fabricated order id is never returned.
 */
export async function createRazorpayOrder(input: {
  amountPaise: number;
  currency: string;
  receipt: string;
}): Promise<RazorpayOrder> {
  if (!isConfigured()) {
    throw new ServiceUnavailableException({
      code: "PAYMENTS_NOT_CONFIGURED",
      message: "Razorpay credentials are not configured (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).",
    });
  }

  const res = await fetch(`${RAZORPAY_API_BASE}/orders`, {
    method: "POST",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new BadGatewayException({
      code: "RAZORPAY_ORDER_FAILED",
      message: `Razorpay order creation failed (HTTP ${res.status}).`,
      detail: detail.slice(0, 300),
    });
  }

  return (await res.json()) as RazorpayOrder;
}

/** Fetch a payment entity from Razorpay for server-side verification. */
export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPayment> {
  if (!isConfigured()) {
    throw new ServiceUnavailableException({
      code: "PAYMENTS_NOT_CONFIGURED",
      message: "Razorpay credentials are not configured.",
    });
  }

  const res = await fetch(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: authHeader() },
  });

  if (!res.ok) {
    throw new BadGatewayException({
      code: "RAZORPAY_PAYMENT_LOOKUP_FAILED",
      message: `Razorpay payment lookup failed (HTTP ${res.status}).`,
    });
  }

  return (await res.json()) as RazorpayPayment;
}
