import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { roundInr } from "@facility360/billing";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertScopedPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";
import { createRazorpayOrder, fetchRazorpayPayment } from "../saas/razorpay.client";
import { getRazorpayKeyId, getRazorpayKeySecret, verifyHmacSha256Signature } from "../saas/razorpay-signature.helper";

@Injectable()
export class PaymentsReceivablesService {
  constructor(private readonly prisma: PrismaService) {}

  async listPayments(ctx: ServerAuthContext, status?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.customerPayment.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx), ...(status ? { status } : {}) },
        include: { allocations: true, receipts: true, refunds: true },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async declareManualPayment(
    ctx: ServerAuthContext,
    body: {
      invoiceId?: string;
      clientId?: string;
      propertyId?: string;
      unitId?: string;
      payerName: string;
      paymentMethod: "BANK_TRANSFER" | "CASH" | "CHEQUE" | "UPI_MANUAL";
      amountInr: number;
      manualReference?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    if (body.amountInr <= 0) throw new BadRequestException("Payment amount must be positive.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      if (body.invoiceId) {
        const inv = await tx.invoice.findFirst({ where: { id: body.invoiceId, tenantId } });
        if (!inv) throw new NotFoundException("Invoice not found in tenant.");
      }

      const paymentNumber = await nextDocumentNumber(tx, tenantId, "PAY");
      // Manual reference is stored ONLY as supporting evidence; status stays PENDING
      return tx.customerPayment.create({
        data: {
          tenantId,
          paymentNumber,
          invoiceId: body.invoiceId,
          clientId: body.clientId,
          propertyId: body.propertyId,
          unitId: body.unitId,
          payerUserId: ctx.userId,
          payerName: body.payerName,
          paymentMethod: body.paymentMethod,
          amountInr: roundInr(body.amountInr),
          status: "PENDING",
          settlementStatus: "UNSETTLED",
          manualReference: body.manualReference?.trim() || null,
          submittedById: ctx.userId,
        },
      });
    });
  }

  async verifyManualPayment(
    ctx: ServerAuthContext,
    paymentId: string,
    body: { approved: boolean; rejectionReason?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.approved && !body.rejectionReason?.trim()) {
      throw new BadRequestException("Rejection reason is required when rejecting a payment declaration.");
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM customer_payments WHERE id = ${paymentId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const payment = await tx.customerPayment.findFirst({ where: { id: paymentId, tenantId } });
      if (!payment) throw new NotFoundException("Customer payment not found.");
      if (payment.status !== "PENDING") {
        throw new ConflictException(`Payment is already in status ${payment.status}.`);
      }
      if (payment.submittedById === ctx.userId) {
        throw new ForbiddenException("Segregation of duties: submitter cannot verify their own manual payment declaration.");
      }

      if (!body.approved) {
        return tx.customerPayment.update({
          where: { id: payment.id },
          data: {
            status: "FAILED",
            verifiedById: ctx.userId,
            verifiedAt: new Date(),
            rejectionReason: body.rejectionReason,
          },
        });
      }

      const confirmed = await tx.customerPayment.update({
        where: { id: payment.id },
        data: {
          status: "CONFIRMED",
          verifiedById: ctx.userId,
          verifiedAt: new Date(),
          confirmedAt: new Date(),
        },
      });

      const receiptNumber = await nextDocumentNumber(tx, tenantId, "RCPT");
      await tx.financeReceipt.create({
        data: {
          tenantId,
          receiptNumber,
          paymentId: payment.id,
          invoiceId: payment.invoiceId,
          payerName: payment.payerName,
          amountInr: payment.amountInr,
          currency: payment.currency,
          issuedById: ctx.userId,
        },
      });

      // Balanced double-entry journal: Cash/Bank Dr -> Accounts Receivable Cr
      const entryNumber = await nextDocumentNumber(tx, tenantId, "JE");
      const amount = Number(payment.amountInr);
      await tx.journalEntry.create({
        data: {
          tenantId,
          entryNumber,
          entryDate: new Date(),
          referenceType: "CUSTOMER_PAYMENT",
          referenceId: payment.id,
          narration: `Confirmed ${payment.paymentMethod} payment ${payment.paymentNumber}`,
          status: "POSTED",
          approvedById: ctx.userId,
          approvedAt: new Date(),
          postedAt: new Date(),
          totalDebitInr: amount,
          totalCreditInr: amount,
          createdById: ctx.userId,
          lines: {
            create: [
              {
                tenantId,
                accountCode: payment.paymentMethod === "CASH" ? "1001" : "1010",
                accountName: payment.paymentMethod === "CASH" ? "Cash in Hand" : "Bank Account - Operating",
                debitInr: amount,
                creditInr: 0,
              },
              {
                tenantId,
                accountCode: "1200",
                accountName: "Accounts Receivable",
                debitInr: 0,
                creditInr: amount,
              },
            ],
          },
        },
      });

      return confirmed;
    });
  }

  async initiateGatewayPayment(
    ctx: ServerAuthContext,
    body: { invoiceId: string; payerName: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const invoice = await tx.invoice.findFirst({ where: { id: body.invoiceId, tenantId } });
      if (!invoice) throw new NotFoundException("Invoice not found.");
      if (!["ISSUED"].includes(invoice.status)) {
        throw new BadRequestException(`Invoice status ${invoice.status} is not payable.`);
      }
      const outstanding = roundInr(Number(invoice.totalInr) - Number(invoice.paidInr));
      if (outstanding <= 0) throw new BadRequestException("Invoice has zero outstanding balance.");

      const amountPaise = Math.round(outstanding * 100);
      const paymentNumber = await nextDocumentNumber(tx, tenantId, "PAY");

      const rzpOrder = await createRazorpayOrder({
        amountPaise,
        currency: "INR",
        receipt: paymentNumber,
      });

      const payment = await tx.customerPayment.create({
        data: {
          tenantId,
          paymentNumber,
          invoiceId: invoice.id,
          clientId: invoice.clientId,
          propertyId: invoice.propertyId,
          payerUserId: ctx.userId,
          payerName: body.payerName,
          paymentMethod: "RAZORPAY",
          gatewayProvider: "RAZORPAY",
          gatewayOrderId: rzpOrder.id,
          amountInr: outstanding,
          status: "CREATED",
          settlementStatus: "UNSETTLED",
          submittedById: ctx.userId,
        },
      });

      return {
        payment,
        gatewayKeyId: getRazorpayKeyId(),
        razorpayOrder: { id: rzpOrder.id, amountPaise: rzpOrder.amount, currency: rzpOrder.currency },
      };
    });
  }

  async verifyGatewayPayment(
    ctx: ServerAuthContext,
    paymentId: string,
    body: { gatewayOrderId: string; gatewayPaymentId: string; gatewaySignature: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const sigPayload = `${body.gatewayOrderId}|${body.gatewayPaymentId}`;
    if (!verifyHmacSha256Signature(sigPayload, body.gatewaySignature, getRazorpayKeySecret())) {
      throw new BadRequestException({ code: "INVALID_PAYMENT_SIGNATURE", message: "Payment signature verification failed." });
    }

    const rzpPayment = await fetchRazorpayPayment(body.gatewayPaymentId);
    if (rzpPayment.order_id !== body.gatewayOrderId || rzpPayment.status !== "captured") {
      throw new BadRequestException({ code: "PAYMENT_NOT_CAPTURED", message: "Gateway payment is not captured for this order." });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM customer_payments WHERE id = ${paymentId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;
      const payment = await tx.customerPayment.findFirst({ where: { id: paymentId, tenantId } });
      if (!payment) throw new NotFoundException("Payment not found.");
      if (payment.gatewayOrderId !== body.gatewayOrderId) {
        throw new BadRequestException("Gateway order mismatch.");
      }
      const expectedPaise = Math.round(Number(payment.amountInr) * 100);
      if (rzpPayment.amount !== expectedPaise || rzpPayment.currency !== "INR") {
        throw new BadRequestException("Gateway payment amount/currency mismatch.");
      }
      if (payment.status === "CONFIRMED") return payment;

      const confirmed = await tx.customerPayment.update({
        where: { id: payment.id },
        data: {
          status: "CONFIRMED",
          gatewayPaymentId: body.gatewayPaymentId,
          verifiedById: ctx.userId,
          verifiedAt: new Date(),
          confirmedAt: new Date(),
        },
      });

      const receiptNumber = await nextDocumentNumber(tx, tenantId, "RCPT");
      await tx.financeReceipt.create({
        data: {
          tenantId,
          receiptNumber,
          paymentId: payment.id,
          invoiceId: payment.invoiceId,
          payerName: payment.payerName,
          amountInr: payment.amountInr,
          currency: payment.currency,
          issuedById: ctx.userId,
        },
      });
      return confirmed;
    });
  }

  async allocatePaymentToInvoice(
    ctx: ServerAuthContext,
    paymentId: string,
    body: { invoiceId: string; amountInr: number }
  ) {
    const tenantId = requireTenantId(ctx);
    if (body.amountInr <= 0) throw new BadRequestException("Allocation amount must be positive.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM customer_payments WHERE id = ${paymentId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;
      await tx.$executeRaw`SELECT id FROM invoices WHERE id = ${body.invoiceId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const [payment, invoice] = await Promise.all([
        tx.customerPayment.findFirst({ where: { id: paymentId, tenantId } }),
        tx.invoice.findFirst({ where: { id: body.invoiceId, tenantId } }),
      ]);
      if (!payment) throw new NotFoundException("Payment not found.");
      if (!invoice) throw new NotFoundException("Invoice not found.");
      if (payment.status !== "CONFIRMED") {
        throw new BadRequestException("Only CONFIRMED payments can be allocated to invoices.");
      }

      const unallocated = roundInr(Number(payment.amountInr) - Number(payment.allocatedInr));
      const invRemaining = roundInr(Number(invoice.totalInr) - Number(invoice.paidInr));
      if (body.amountInr > unallocated) {
        throw new BadRequestException(`Allocation exceeds available unallocated payment (₹${unallocated}).`);
      }
      if (body.amountInr > invRemaining) {
        throw new BadRequestException(`Allocation exceeds remaining invoice balance (₹${invRemaining}).`);
      }

      const allocation = await tx.paymentAllocation.create({
        data: {
          tenantId,
          paymentId,
          invoiceId: body.invoiceId,
          amountInr: roundInr(body.amountInr),
          allocatedById: ctx.userId,
        },
      });

      const newPaid = roundInr(Number(invoice.paidInr) + body.amountInr);
      const nextInvoiceStatus = newPaid >= Number(invoice.totalInr) ? "PAID" : "ISSUED";

      await tx.customerPayment.update({
        where: { id: paymentId },
        data: { allocatedInr: roundInr(Number(payment.allocatedInr) + body.amountInr) },
      });

      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidInr: newPaid,
          allocatedInr: newPaid,
          status: nextInvoiceStatus,
        },
      });

      return allocation;
    });
  }

  async listReceipts(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.financeReceipt.findMany({
        where: { tenantId },
        include: { payment: { select: { paymentNumber: true, paymentMethod: true, status: true } } },
        orderBy: { issuedAt: "desc" },
      })
    );
  }

  async listRefunds(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.financeRefund.findMany({
        where: { tenantId },
        include: { payment: { select: { paymentNumber: true, amountInr: true } } },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async requestRefund(
    ctx: ServerAuthContext,
    paymentId: string,
    body: { requestedAmountInr: number; reason: string }
  ) {
    const tenantId = requireTenantId(ctx);
    if (body.requestedAmountInr <= 0) throw new BadRequestException("Refund amount must be positive.");
    if (!body.reason?.trim()) throw new BadRequestException("Refund reason is required.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const payment = await tx.customerPayment.findFirst({
        where: { id: paymentId, tenantId },
        include: { refunds: true },
      });
      if (!payment) throw new NotFoundException("Payment not found.");
      if (!["CONFIRMED", "PARTIALLY_REFUNDED"].includes(payment.status)) {
        throw new BadRequestException("Refunds can only be requested against confirmed payments.");
      }

      const alreadyRefunded = payment.refunds
        .filter((r) => ["COMPLETED", "APPROVED", "PROCESSING"].includes(r.status))
        .reduce((s, r) => s + Number(r.approvedAmountInr ?? r.requestedAmountInr), 0);
      const refundable = roundInr(Number(payment.amountInr) - alreadyRefunded);

      if (body.requestedAmountInr > refundable) {
        throw new BadRequestException(`Requested refund exceeds refundable balance (₹${refundable}).`);
      }

      const refundNumber = await nextDocumentNumber(tx, tenantId, "REF");
      return tx.financeRefund.create({
        data: {
          tenantId,
          refundNumber,
          paymentId,
          invoiceId: payment.invoiceId,
          requestedAmountInr: roundInr(body.requestedAmountInr),
          reason: body.reason,
          status: "REQUESTED",
          requestedById: ctx.userId,
        },
      });
    });
  }

  async completeRefund(
    ctx: ServerAuthContext,
    refundId: string,
    body: { gatewayRefundId?: string; approvedAmountInr?: number }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const refund = await tx.financeRefund.findFirst({
        where: { id: refundId, tenantId },
        include: { payment: true },
      });
      if (!refund) throw new NotFoundException("Refund not found.");
      if (!["REQUESTED", "APPROVED", "PROCESSING"].includes(refund.status)) {
        throw new ConflictException(`Refund cannot be completed from status ${refund.status}.`);
      }

      const finalAmount = roundInr(body.approvedAmountInr ?? Number(refund.requestedAmountInr));
      const updated = await tx.financeRefund.update({
        where: { id: refundId },
        data: {
          status: "COMPLETED",
          approvedAmountInr: finalAmount,
          gatewayRefundId: body.gatewayRefundId,
          approvedById: ctx.userId,
          completedAt: new Date(),
        },
      });

      const totalCompleted = await tx.financeRefund.aggregate({
        where: { tenantId, paymentId: refund.paymentId, status: "COMPLETED" },
        _sum: { approvedAmountInr: true },
      });
      const refundedSum = Number(totalCompleted._sum.approvedAmountInr ?? 0);
      await tx.customerPayment.update({
        where: { id: refund.paymentId },
        data: {
          status: refundedSum >= Number(refund.payment.amountInr) ? "REFUNDED" : "PARTIALLY_REFUNDED",
        },
      });

      return updated;
    });
  }

  async getReceivablesAgeing(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const invoices = await tx.invoice.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx), status: { in: ["ISSUED"] } },
        select: { id: true, invoiceNumber: true, customerName: true, totalInr: true, paidInr: true, dueDate: true, issuedAt: true },
      });

      const now = Date.now();
      const buckets = { current: 0, days1To30: 0, days31To60: 0, days61To90: 0, days90Plus: 0, totalOutstanding: 0 };

      const items = invoices.map((inv) => {
        const outstanding = roundInr(Number(inv.totalInr) - Number(inv.paidInr));
        const refDate = inv.dueDate ?? inv.issuedAt ?? new Date();
        const daysPastDue = Math.max(0, Math.floor((now - refDate.getTime()) / 86400000));
        buckets.totalOutstanding = roundInr(buckets.totalOutstanding + outstanding);
        if (daysPastDue === 0) buckets.current = roundInr(buckets.current + outstanding);
        else if (daysPastDue <= 30) buckets.days1To30 = roundInr(buckets.days1To30 + outstanding);
        else if (daysPastDue <= 60) buckets.days31To60 = roundInr(buckets.days31To60 + outstanding);
        else if (daysPastDue <= 90) buckets.days61To90 = roundInr(buckets.days61To90 + outstanding);
        else buckets.days90Plus = roundInr(buckets.days90Plus + outstanding);

        return { ...inv, outstandingInr: outstanding, daysPastDue };
      });

      return { buckets, items };
    });
  }
}
