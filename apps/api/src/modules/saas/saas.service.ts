import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { computeSubscriptionAmountInr, roundInr } from "@facility360/billing";
import { OrgStatus, Prisma, SubscriptionStatus } from "@facility360/database";
import {
  ActivateAddonInput,
  CreateCheckoutInput,
  CreateSupportTicketInput,
  ReplySupportTicketInput,
  UpdateWhiteLabelInput,
  VerifyPaymentInput,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";
import { nextDocumentNumber } from "../../common/doc-number";
import { EntitlementService } from "./entitlement.service";
import { createRazorpayOrder, fetchRazorpayPayment } from "./razorpay.client";
import {
  computeHmacSha256Hex,
  getRazorpayKeySecret,
  getRazorpayWebhookSecret,
  verifyHmacSha256Signature,
} from "./razorpay-signature.helper";

@Injectable()
export class SaasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlementService: EntitlementService
  ) {}

  async listPlansAndAddons() {
    const [plans, addons] = await Promise.all([
      this.prisma.client.subscriptionPlan.findMany({
        where: { isActive: true, isPublic: true },
        include: { features: true },
        orderBy: { basePriceInr: "asc" },
      }),
      this.prisma.client.subscriptionAddon.findMany({
        where: { isActive: true },
        orderBy: { monthlyPriceInr: "asc" },
      }),
    ]);
    return { plans, addons };
  }

  async getCurrentSubscriptionOverview(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const [entitlementCtx, usage, transactions, org] = await Promise.all([
      this.entitlementService.getEntitlementContext(tenantId),
      this.entitlementService.getUsageSnapshot(tenantId),
      this.prisma.withTenant(tenantId, (tx) =>
        tx.subscriptionPaymentTransaction.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
          take: 25,
        })
      ),
      this.prisma.withTenant(tenantId, (tx) =>
        tx.organisation.findFirst({
          where: { id: tenantId },
          select: { id: true, name: true, slug: true, status: true, brandingJson: true },
        })
      ),
    ]);

    const whiteLabelEval = await this.entitlementService.evaluateFeature(tenantId, "mod_white_label");
    const propertyLimitEval = await this.entitlementService.evaluateFeature(
      tenantId,
      "mod_properties",
      usage.propertiesCount
    );
    const userLimitEval = await this.entitlementService.evaluateFeature(
      tenantId,
      "max_users",
      usage.membersCount
    );

    return {
      organisation: org,
      subscription: entitlementCtx.subscription,
      effectiveStatus: entitlementCtx.effectiveStatus,
      isExpiredReadOnly:
        entitlementCtx.effectiveStatus === "EXPIRED" ||
        entitlementCtx.effectiveStatus === "SUSPENDED_READONLY" ||
        entitlementCtx.effectiveStatus === "CANCELLED" ||
        entitlementCtx.effectiveStatus === "PAST_DUE",
      addons: entitlementCtx.tenantAddons,
      usage,
      entitlements: {
        mod_properties: propertyLimitEval,
        max_users: userLimitEval,
        mod_white_label: whiteLabelEval,
        overrides: entitlementCtx.overrides,
      },
      transactions,
    };
  }

  async createCheckoutOrder(ctx: ServerAuthContext, dto: CreateCheckoutInput) {
    const tenantId = requireTenantId(ctx);
    const plan = await this.prisma.client.subscriptionPlan.findFirst({
      where: { id: dto.planId, isActive: true },
    });
    if (!plan) {
      throw new NotFoundException("Subscription plan not found.");
    }

    const pricing = computeSubscriptionAmountInr(Number(plan.basePriceInr), dto.billingCycle);
    const amountPaise = Math.round(pricing.totalInr * 100);

    // D08: create a genuine Razorpay order — never fabricate gateway IDs
    const razorpayOrder = await createRazorpayOrder({
      amountPaise,
      currency: "INR",
      receipt: `f360-${plan.code}-${Date.now()}`,
    });
    if (
      razorpayOrder.currency !== "INR" ||
      razorpayOrder.amount !== amountPaise
    ) {
      throw new BadRequestException({
        code: "GATEWAY_AMOUNT_MISMATCH",
        message: "Razorpay order amount/currency does not match the subscription invoice.",
      });
    }
    const gatewayOrderId = razorpayOrder.id;

    const txRecord = await this.prisma.withTenant(tenantId, async (tx) => {
      const created = await tx.subscriptionPaymentTransaction.create({
        data: {
          tenantId,
          planId: plan.id,
          billingCycle: dto.billingCycle,
          gateway: "RAZORPAY",
          gatewayOrderId,
          subtotalInr: pricing.subtotalInr,
          gstInr: pricing.gstInr,
          amountInr: pricing.totalInr,
          status: "PENDING",
          createdById: ctx.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "SUBSCRIPTION_CHECKOUT_INITIATED",
          entityType: "subscription_payment_transactions",
          entityId: created.id,
          metadata: {
            planCode: plan.code,
            billingCycle: dto.billingCycle,
            amountInr: pricing.totalInr,
            gatewayOrderId,
          },
        },
      });

      return created;
    });

    // Note: sandboxSignaturePreview is only populated when explicit non-prod dev mode is active
    const devPreviewPaymentId =
      process.env.NODE_ENV !== "production" ? `pay_demo_${Date.now()}` : undefined;
    const devPreviewSignature =
      devPreviewPaymentId !== undefined
        ? computeHmacSha256Hex(`${gatewayOrderId}|${devPreviewPaymentId}`, getRazorpayKeySecret())
        : undefined;

    return {
      transaction: txRecord,
      plan,
      pricing,
      razorpayOrder: {
        id: razorpayOrder.id,
        currency: razorpayOrder.currency,
        amountPaise: razorpayOrder.amount,
      },
      keyId: process.env.RAZORPAY_KEY_ID ?? undefined,
      ...(devPreviewPaymentId ? { devPreviewPaymentId, devPreviewSignature } : {}),
    };
  }

  async verifyCheckoutPayment(ctx: ServerAuthContext, dto: VerifyPaymentInput) {
    const tenantId = requireTenantId(ctx);
    const payload = `${dto.gatewayOrderId}|${dto.gatewayPaymentId}`;
    const valid = verifyHmacSha256Signature(payload, dto.gatewaySignature, getRazorpayKeySecret());
    if (!valid) {
      throw new BadRequestException({
        code: "INVALID_PAYMENT_SIGNATURE",
        message: "Razorpay checkout signature verification failed.",
      });
    }

    // Verify the payment entity server-side before touching the database
    const razorpayPayment = await fetchRazorpayPayment(dto.gatewayPaymentId);
    if (razorpayPayment.order_id !== dto.gatewayOrderId) {
      throw new BadRequestException({
        code: "PAYMENT_ORDER_MISMATCH",
        message: "Payment does not belong to this order.",
      });
    }
    if (razorpayPayment.status !== "captured") {
      throw new BadRequestException({
        code: "PAYMENT_NOT_CAPTURED",
        message: `Payment status is ${razorpayPayment.status}, expected captured.`,
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const paymentTx = await tx.subscriptionPaymentTransaction.findFirst({
        where: { tenantId, gatewayOrderId: dto.gatewayOrderId },
      });
      if (!paymentTx) {
        throw new NotFoundException("Payment transaction order not found for tenant.");
      }

      const expectedPaise = Math.round(Number(paymentTx.amountInr) * 100);
      if (razorpayPayment.amount !== expectedPaise || razorpayPayment.currency !== "INR") {
        throw new BadRequestException({
          code: "PAYMENT_AMOUNT_MISMATCH",
          message: "Payment amount or currency does not match the subscription invoice.",
        });
      }

      if (paymentTx.status === "CAPTURED") {
        return { transaction: paymentTx, idempotent: true };
      }

      const updatedTx = await tx.subscriptionPaymentTransaction.update({
        where: { id: paymentTx.id },
        data: {
          gatewayPaymentId: dto.gatewayPaymentId,
          gatewaySignature: dto.gatewaySignature,
          status: "CAPTURED",
          paidAt: new Date(),
        },
      });

      if (paymentTx.planId) {
        const periodDays = paymentTx.billingCycle === "ANNUAL" ? 365 : 30;
        const now = new Date();
        const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

        const existingSub = await tx.organisationSubscription.findFirst({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
        });
        if (existingSub) {
          await tx.organisationSubscription.update({
            where: { id: existingSub.id },
            data: {
              planId: paymentTx.planId,
              status: SubscriptionStatus.ACTIVE,
              currentPeriodStart: now,
              currentPeriodEnd: periodEnd,
              cancelAtPeriodEnd: false,
            },
          });
        } else {
          await tx.organisationSubscription.create({
            data: {
              tenantId,
              planId: paymentTx.planId,
              status: SubscriptionStatus.ACTIVE,
              currentPeriodStart: now,
              currentPeriodEnd: periodEnd,
            },
          });
        }

        await tx.organisation.update({
          where: { id: tenantId },
          data: { status: OrgStatus.ACTIVE },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "SUBSCRIPTION_PAYMENT_VERIFIED",
          entityType: "subscription_payment_transactions",
          entityId: updatedTx.id,
          metadata: {
            gatewayOrderId: dto.gatewayOrderId,
            gatewayPaymentId: dto.gatewayPaymentId,
            amountInr: Number(updatedTx.amountInr),
          },
        },
      });

      return { transaction: updatedTx, idempotent: false };
    });
  }

  async activateAddon(ctx: ServerAuthContext, dto: ActivateAddonInput) {
    const tenantId = requireTenantId(ctx);
    const entitlementCtx = await this.entitlementService.getEntitlementContext(tenantId);
    if (
      !entitlementCtx.effectiveStatus ||
      ["EXPIRED", "SUSPENDED_READONLY", "CANCELLED", "PAST_DUE"].includes(
        entitlementCtx.effectiveStatus
      )
    ) {
      throw new BadRequestException("Renew an active subscription before purchasing add-ons.");
    }

    const addon = await this.prisma.client.subscriptionAddon.findUnique({
      where: { code: dto.addonCode },
    });
    if (!addon || !addon.isActive) {
      throw new NotFoundException(`Subscription add-on ${dto.addonCode} not found.`);
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const record = await tx.tenantSubscriptionAddon.upsert({
        where: { tenantId_addonId: { tenantId, addonId: addon.id } },
        update: {
          quantity: dto.quantity,
          monthlyPriceInr: roundInr(Number(addon.monthlyPriceInr) * dto.quantity),
          status: "ACTIVE",
        },
        create: {
          tenantId,
          addonId: addon.id,
          quantity: dto.quantity,
          monthlyPriceInr: roundInr(Number(addon.monthlyPriceInr) * dto.quantity),
          status: "ACTIVE",
        },
        include: { addon: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "SUBSCRIPTION_ADDON_ACTIVATED",
          entityType: "tenant_subscription_addons",
          entityId: record.id,
          metadata: { addonCode: addon.code, quantity: dto.quantity },
        },
      });

      return record;
    });
  }

  async deactivateAddon(ctx: ServerAuthContext, addonCode: string) {
    const tenantId = requireTenantId(ctx);
    const addon = await this.prisma.client.subscriptionAddon.findUnique({
      where: { code: addonCode },
    });
    if (!addon) {
      return { deactivated: false };
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const deleted = await tx.tenantSubscriptionAddon.deleteMany({
        where: { tenantId, addonId: addon.id },
      });
      return { deactivated: deleted.count > 0 };
    });
  }

  async updateWhiteLabelBranding(ctx: ServerAuthContext, dto: UpdateWhiteLabelInput) {
    const tenantId = requireTenantId(ctx);
    await this.entitlementService.assertEntitlement(tenantId, "mod_white_label");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const updated = await tx.organisation.update({
        where: { id: tenantId },
        data: {
          brandingJson: dto as unknown as Prisma.InputJsonValue,
          updatedBy: ctx.userId,
        },
        select: { id: true, name: true, slug: true, brandingJson: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "WHITE_LABEL_BRANDING_UPDATED",
          entityType: "organisations",
          entityId: tenantId,
          metadata: { logoText: dto.logoText, primaryColor: dto.primaryColor },
        },
      });

      return updated;
    });
  }

  async recordCurrentUsageSnapshot(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const snapshot = await this.entitlementService.getUsageSnapshot(tenantId);

    const metrics = [
      { metricKey: "properties_active", metricValue: snapshot.propertiesCount },
      { metricKey: "members_active", metricValue: snapshot.membersCount },
      { metricKey: "work_orders_total", metricValue: snapshot.workOrdersCount },
      { metricKey: "invoices_total", metricValue: snapshot.invoicesCount },
    ];

    await this.prisma.withTenant(tenantId, async (tx) => {
      for (const m of metrics) {
        await tx.usageRecord.create({
          data: {
            tenantId,
            metricKey: m.metricKey,
            metricValue: m.metricValue,
            periodLabel: snapshot.periodLabel,
          },
        });
      }
    });

    return snapshot;
  }

  async handleRazorpayWebhook(
    rawPayload: string,
    signatureHeader: string | undefined,
    body: {
      id?: string;
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            currency?: string;
            error_description?: string;
          };
        };
      };
    }
  ) {
    if (!signatureHeader) {
      throw new UnauthorizedException("Missing X-Razorpay-Signature header.");
    }

    const valid = verifyHmacSha256Signature(
      rawPayload,
      signatureHeader,
      getRazorpayWebhookSecret()
    );
    if (!valid) {
      throw new UnauthorizedException("Invalid Razorpay webhook signature.");
    }

    const gatewayEventId = body.id;
    const eventType = body.event;
    if (!gatewayEventId || !eventType) {
      throw new BadRequestException("Webhook payload requires id and event.");
    }

    return this.prisma.withPlatform(async (tx) => {
      const existingEvent = await tx.paymentWebhookEvent.findUnique({
        where: { gatewayEventId },
      });
      if (existingEvent) {
        return { processed: true, deduplicated: true, gatewayEventId };
      }

      const paymentEntity = body.payload?.payment?.entity;
      const refundEntity = (
        body.payload as { refund?: { entity?: { id?: string; payment_id?: string; amount?: number; currency?: string; status?: string } } } | undefined
      )?.refund?.entity;
      let resolvedTenantId: string | null = null;

      if (eventType === "refund.processed" || eventType === "payment.refunded") {
        const targetPaymentId = refundEntity?.payment_id ?? paymentEntity?.id;
        const targetOrderId = paymentEntity?.order_id;
        const orderTx = targetOrderId
          ? await tx.subscriptionPaymentTransaction.findUnique({
              where: { gatewayOrderId: targetOrderId },
            })
          : targetPaymentId
            ? await tx.subscriptionPaymentTransaction.findFirst({
                where: { gatewayPaymentId: targetPaymentId },
              })
            : null;

        if (orderTx) {
          resolvedTenantId = orderTx.tenantId;
          const expectedPaise = Math.round(Number(orderTx.amountInr) * 100);
          const refundAmount = refundEntity?.amount ?? paymentEntity?.amount;
          const refundCurrency = refundEntity?.currency ?? paymentEntity?.currency;
          const validRefund =
            typeof refundAmount === "number" &&
            refundAmount > 0 &&
            refundAmount <= expectedPaise &&
            refundCurrency === "INR";

          if (!validRefund) {
            await tx.paymentWebhookEvent.create({
              data: {
                gateway: "RAZORPAY",
                gatewayEventId,
                eventType: `${eventType}:INVALID_REFUND`,
                tenantId: orderTx.tenantId,
                payloadJson: body as unknown as Prisma.InputJsonValue,
              },
            });
            return {
              processed: true,
              deduplicated: false,
              gatewayEventId,
              eventType,
              warning: "Invalid refund amount/currency — state unchanged.",
            };
          }

          if (orderTx.status === "CAPTURED") {
            await tx.subscriptionPaymentTransaction.update({
              where: { id: orderTx.id },
              data: {
                status: "REFUNDED",
                failureReason: "Refunded via gateway webhook",
              },
            });
            const existingSub = await tx.organisationSubscription.findFirst({
              where: { tenantId: orderTx.tenantId },
              orderBy: { createdAt: "desc" },
            });
            if (existingSub) {
              await tx.organisationSubscription.update({
                where: { id: existingSub.id },
                data: { status: SubscriptionStatus.PAST_DUE },
              });
            }
          }
        }
      } else if (paymentEntity?.order_id) {
        const orderTx = await tx.subscriptionPaymentTransaction.findUnique({
          where: { gatewayOrderId: paymentEntity.order_id },
        });
        if (orderTx) {
          resolvedTenantId = orderTx.tenantId;

          // Verify the gateway-reported amount and currency against our records
          const expectedPaise = Math.round(Number(orderTx.amountInr) * 100);
          const amountMatches =
            typeof paymentEntity.amount === "number" &&
            paymentEntity.amount === expectedPaise &&
            paymentEntity.currency === "INR";

          if (!amountMatches) {
            await tx.paymentWebhookEvent.create({
              data: {
                gateway: "RAZORPAY",
                gatewayEventId,
                eventType: `${eventType}:AMOUNT_MISMATCH`,
                tenantId: orderTx.tenantId,
                payloadJson: body as unknown as Prisma.InputJsonValue,
              },
            });
            return {
              processed: true,
              deduplicated: false,
              gatewayEventId,
              eventType,
              warning: "Payment amount/currency mismatch or missing — state unchanged.",
            };
          }

          if (eventType === "payment.captured" || eventType === "subscription.charged") {
            const gatewayStatus = (paymentEntity as { status?: string }).status;
            if (gatewayStatus && gatewayStatus !== "captured") {
              await tx.paymentWebhookEvent.create({
                data: {
                  gateway: "RAZORPAY",
                  gatewayEventId,
                  eventType: `${eventType}:STATUS_MISMATCH`,
                  tenantId: orderTx.tenantId,
                  payloadJson: body as unknown as Prisma.InputJsonValue,
                },
              });
              return {
                processed: true,
                deduplicated: false,
                gatewayEventId,
                eventType,
                warning: `Unexpected gateway payment status "${gatewayStatus}" — state unchanged.`,
              };
            }
            // Idempotent: only transition out of PENDING/FAILED states
            if (orderTx.status !== "CAPTURED" && orderTx.status !== "REFUNDED") {
              await tx.subscriptionPaymentTransaction.update({
                where: { id: orderTx.id },
                data: {
                  gatewayPaymentId: paymentEntity.id ?? orderTx.gatewayPaymentId,
                  status: "CAPTURED",
                  paidAt: new Date(),
                },
              });

              if (orderTx.planId) {
                const days = orderTx.billingCycle === "ANNUAL" ? 365 : 30;
                const now = new Date();
                const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
                const existingSub = await tx.organisationSubscription.findFirst({
                  where: { tenantId: orderTx.tenantId },
                  orderBy: { createdAt: "desc" },
                });
                if (existingSub) {
                  await tx.organisationSubscription.update({
                    where: { id: existingSub.id },
                    data: {
                      planId: orderTx.planId,
                      status: SubscriptionStatus.ACTIVE,
                      currentPeriodStart: now,
                      currentPeriodEnd: periodEnd,
                    },
                  });
                } else {
                  await tx.organisationSubscription.create({
                    data: {
                      tenantId: orderTx.tenantId,
                      planId: orderTx.planId,
                      status: SubscriptionStatus.ACTIVE,
                      currentPeriodStart: now,
                      currentPeriodEnd: periodEnd,
                    },
                  });
                }
              }
            }
          } else if (eventType === "payment.failed" || eventType === "subscription.halted") {
            // Idempotent: never downgrade a CAPTURED or REFUNDED transaction
            if (orderTx.status !== "CAPTURED" && orderTx.status !== "REFUNDED") {
              await tx.subscriptionPaymentTransaction.update({
                where: { id: orderTx.id },
                data: {
                  status: "FAILED",
                  failureReason: paymentEntity.error_description ?? "Payment gateway declined transaction",
                },
              });
            }
            const existingSub = await tx.organisationSubscription.findFirst({
              where: { tenantId: orderTx.tenantId },
              orderBy: { createdAt: "desc" },
            });
            if (existingSub) {
              await tx.organisationSubscription.update({
                where: { id: existingSub.id },
                data: { status: SubscriptionStatus.PAST_DUE },
              });
            }
          }
        }
      }

      await tx.paymentWebhookEvent.create({
        data: {
          gateway: "RAZORPAY",
          gatewayEventId,
          eventType,
          tenantId: resolvedTenantId,
          payloadJson: body as unknown as Prisma.InputJsonValue,
        },
      });

      return { processed: true, deduplicated: false, gatewayEventId, eventType };
    });
  }

  // Tenant Support Desk
  async listSupportTickets(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.supportTicket.findMany({
        where: { tenantId },
        include: { comments: { orderBy: { createdAt: "asc" } } },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createSupportTicket(ctx: ServerAuthContext, dto: CreateSupportTicketInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticketNumber = await nextDocumentNumber(tx, tenantId, "SUP");
      const ticket = await tx.supportTicket.create({
        data: {
          tenantId,
          ticketNumber,
          subject: dto.subject,
          category: dto.category,
          priority: dto.priority,
          description: dto.description,
          status: "OPEN",
          createdById: ctx.userId,
        },
        include: { comments: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "SUPPORT_TICKET_CREATED",
          entityType: "support_tickets",
          entityId: ticket.id,
          metadata: { ticketNumber, category: dto.category, priority: dto.priority },
        },
      });

      return ticket;
    });
  }

  async addSupportComment(
    ctx: ServerAuthContext,
    ticketId: string,
    dto: ReplySupportTicketInput
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.supportTicket.findFirst({
        where: { id: ticketId, tenantId },
      });
      if (!ticket) {
        throw new NotFoundException("Support ticket not found.");
      }

      return tx.supportTicketComment.create({
        data: {
          tenantId,
          ticketId: ticket.id,
          authorId: ctx.userId,
          isStaffReply: false,
          message: dto.message,
        },
      });
    });
  }
}
