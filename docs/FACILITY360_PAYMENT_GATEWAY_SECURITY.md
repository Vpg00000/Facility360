# FACILITY360 — Payment Gateway Security

- **Razorpay Signature & Raw Body:** `apps/api/src/main.ts` enables `rawBody: true`; `SubscriptionsController.razorpayWebhook` verifies `x-razorpay-signature` against raw bytes using `crypto.timingSafeEqual`.
- **Production Secret Fail-Closed:** `razorpay-signature.helper.ts` throws in `NODE_ENV=production` if `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, or `RAZORPAY_WEBHOOK_SECRET` are missing.
- **No Manual PAID Shortcuts:** `amenities.service.ts` and `community.service.ts` reject unverified reference shortcuts (`PAYMENT_GATEWAY_REQUIRED`); `apps/web/app/portal/page.tsx` routes manual declarations to `/finance/payments/manual-declare` (`PENDING` until verified).
- **Gateway Verification:** `PaymentsReceivablesService.verifyGatewayPayment` checks HMAC signature + `fetchRazorpayPayment` (`status === "captured"`, exact amount, `INR` currency).
