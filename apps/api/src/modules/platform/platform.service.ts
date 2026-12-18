import { BadRequestException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import {
  DomainVerificationStatus,
  KycDocumentStatus,
  OrgStatus,
  SubscriptionStatus,
  SupportTicketStatus,
  UserStatus,
} from "@facility360/database";
import {
  PlatformLifecycleTransitionInput,
  ReviewKycDocumentInput,
  UpdateSupportTicketInput,
  UpdateTenantSubscriptionInput,
  UpsertEntitlementOverrideInput,
  UpsertPlanInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { AuditService } from "../audit/audit.service";
import { AuthorizationService } from "../auth/authorization.service";
import { SessionSecurityService } from "../auth/session-security.service";
import { StorageService } from "../storage/storage.service";

@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly storageService?: StorageService,
    @Optional() private readonly sessionSecurity?: SessionSecurityService,
    @Optional() private readonly authorizationService?: AuthorizationService
  ) {}

  async getDashboard() {
    return this.prisma.withPlatform(async (tx) => {
      const [
        totalOrganisations,
        activeOrganisations,
        trialOrganisations,
        pendingOrganisations,
        suspendedOrganisations,
        totalProperties,
        totalUsers,
        activeSubscriptions,
        plans,
        openSupportTickets,
        capturedPaymentsAgg,
      ] = await Promise.all([
        tx.organisation.count({ where: { deletedAt: null } }),
        tx.organisation.count({ where: { status: OrgStatus.ACTIVE, deletedAt: null } }),
        tx.organisation.count({ where: { status: OrgStatus.TRIAL, deletedAt: null } }),
        tx.organisation.count({
          where: { status: OrgStatus.PENDING_APPROVAL, deletedAt: null },
        }),
        tx.organisation.count({ where: { status: OrgStatus.SUSPENDED, deletedAt: null } }),
        tx.property.count({ where: { deletedAt: null } }),
        tx.user.count({ where: { deletedAt: null } }),
        tx.organisationSubscription.findMany({
          where: { status: "ACTIVE" },
          include: { plan: true },
        }),
        tx.subscriptionPlan.count({ where: { isActive: true } }),
        tx.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] } } }),
        tx.subscriptionPaymentTransaction.aggregate({
          where: { status: "CAPTURED" },
          _sum: { amountInr: true },
        }),
      ]);

      const mrrInr = activeSubscriptions.reduce(
        (sum, sub) => sum + Number(sub.plan.basePriceInr),
        0
      );

      return {
        kpis: {
          totalOrganisations,
          activeOrganisations,
          trialOrganisations,
          pendingOrganisations,
          suspendedOrganisations,
          totalProperties,
          totalUsers,
          activePlans: plans,
          mrrInr,
          arrInr: mrrInr * 12,
          openSupportTickets,
          collectedSaaSRevenueInr: Number(capturedPaymentsAgg._sum.amountInr ?? 0),
        },
      };
    });
  }

  async listOrganisations() {
    return this.prisma.withPlatform(async (tx) =>
      tx.organisation.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: { properties: true, members: true },
          },
          subscriptions: {
            take: 1,
            orderBy: { createdAt: "desc" },
            include: { plan: true },
          },
          entitlements: true,
        },
      })
    );
  }

  async updateOrganisationStatus(
    organisationId: string,
    status: OrgStatus,
    actorId: string
  ) {
    const updated = await this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({
        where: { id: organisationId },
      });
      if (!org) {
        throw new NotFoundException({
          code: "ORGANISATION_NOT_FOUND",
          message: "Organisation not found",
        });
      }
      return tx.organisation.update({
        where: { id: organisationId },
        data: { status, updatedBy: actorId },
      });
    });

    await this.auditService.record({
      tenantId: updated.id,
      actorId,
      action: `ORGANISATION_STATUS_${status}`,
      entityType: "Organisation",
      entityId: updated.id,
      metadata: { status },
    });

    return updated;
  }

  async listPlans() {
    return this.prisma.client.subscriptionPlan.findMany({
      include: { features: true },
      orderBy: { basePriceInr: "asc" },
    });
  }

  async listAddons() {
    return this.prisma.client.subscriptionAddon.findMany({
      orderBy: { monthlyPriceInr: "asc" },
    });
  }

  async upsertPlan(input: UpsertPlanInput, actorId: string) {
    const plan = await this.prisma.withPlatform(async (tx) => {
      const upserted = await tx.subscriptionPlan.upsert({
        where: { code: input.code.toUpperCase() },
        update: {
          name: input.name,
          description: input.description,
          billingCycle: input.billingCycle,
          basePriceInr: input.basePriceInr,
          isPublic: input.isPublic,
        },
        create: {
          code: input.code.toUpperCase(),
          name: input.name,
          description: input.description,
          billingCycle: input.billingCycle,
          basePriceInr: input.basePriceInr,
          isPublic: input.isPublic,
          isActive: true,
        },
      });

      for (const feat of input.features) {
        await tx.planFeature.upsert({
          where: { planId_featureKey: { planId: upserted.id, featureKey: feat.featureKey } },
          update: { isEnabled: feat.isEnabled, limitValue: feat.limitValue },
          create: {
            planId: upserted.id,
            featureKey: feat.featureKey,
            isEnabled: feat.isEnabled,
            limitValue: feat.limitValue,
          },
        });
      }

      return tx.subscriptionPlan.findUnique({
        where: { id: upserted.id },
        include: { features: true },
      });
    });

    await this.auditService.record({
      actorId,
      action: "PLATFORM_PLAN_UPSERTED",
      entityType: "SubscriptionPlan",
      entityId: plan?.id,
      metadata: { code: input.code, basePriceInr: input.basePriceInr },
    });

    return plan;
  }

  async updateTenantSubscription(
    organisationId: string,
    input: UpdateTenantSubscriptionInput,
    actorId: string
  ) {
    const sub = await this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({ where: { id: organisationId } });
      if (!org) {
        throw new NotFoundException("Organisation not found");
      }

      const now = new Date();
      const periodEnd = new Date(now.getTime() + input.periodDays * 24 * 60 * 60 * 1000);
      const existing = await tx.organisationSubscription.findFirst({
        where: { tenantId: organisationId },
        orderBy: { createdAt: "desc" },
      });

      const targetPlanId = input.planId ?? existing?.planId;
      if (!targetPlanId) {
        throw new NotFoundException("Target subscription plan not found");
      }

      const updatedSub = existing
        ? await tx.organisationSubscription.update({
            where: { id: existing.id },
            data: {
              planId: targetPlanId,
              status: input.status as SubscriptionStatus,
              currentPeriodStart: now,
              currentPeriodEnd:
                input.status === "SUSPENDED_READONLY" ? new Date(now.getTime() - 1000) : periodEnd,
            },
            include: { plan: true },
          })
        : await tx.organisationSubscription.create({
            data: {
              tenantId: organisationId,
              planId: targetPlanId,
              status: input.status as SubscriptionStatus,
              currentPeriodStart: now,
              currentPeriodEnd:
                input.status === "SUSPENDED_READONLY" ? new Date(now.getTime() - 1000) : periodEnd,
            },
            include: { plan: true },
          });

      if (input.status === "TRIAL") {
        await tx.organisation.update({
          where: { id: organisationId },
          data: { status: OrgStatus.TRIAL, updatedBy: actorId },
        });
      } else if (input.status === "ACTIVE") {
        await tx.organisation.update({
          where: { id: organisationId },
          data: { status: OrgStatus.ACTIVE, updatedBy: actorId },
        });
      }

      return updatedSub;
    });

    await this.auditService.record({
      tenantId: organisationId,
      actorId,
      action: "PLATFORM_SUBSCRIPTION_UPDATED",
      entityType: "OrganisationSubscription",
      entityId: sub.id,
      metadata: { status: input.status, periodDays: input.periodDays },
    });

    return sub;
  }

  async upsertEntitlementOverride(
    organisationId: string,
    input: UpsertEntitlementOverrideInput,
    actorId: string
  ) {
    const override = await this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({ where: { id: organisationId } });
      if (!org) {
        throw new NotFoundException("Organisation not found");
      }

      return tx.featureEntitlement.upsert({
        where: { tenantId_featureKey: { tenantId: organisationId, featureKey: input.featureKey } },
        update: {
          isEnabled: input.isEnabled,
          limitValue: input.limitValue,
          effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
        },
        create: {
          tenantId: organisationId,
          featureKey: input.featureKey,
          isEnabled: input.isEnabled,
          limitValue: input.limitValue,
          effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
        },
      });
    });

    await this.auditService.record({
      tenantId: organisationId,
      actorId,
      action: "PLATFORM_ENTITLEMENT_OVERRIDDEN",
      entityType: "FeatureEntitlement",
      entityId: override.id,
      metadata: {
        featureKey: input.featureKey,
        isEnabled: input.isEnabled,
        limitValue: input.limitValue,
      },
    });

    return override;
  }

  async listSupportTickets() {
    return this.prisma.withPlatform((tx) =>
      tx.supportTicket.findMany({
        include: {
          organisation: { select: { id: true, name: true, slug: true } },
          comments: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async getSupportTicket(ticketId: string) {
    return this.prisma.withPlatform(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({
        where: { id: ticketId },
        include: {
          organisation: { select: { id: true, name: true, slug: true } },
          comments: { orderBy: { createdAt: "asc" } },
        },
      });
      if (!ticket) {
        throw new NotFoundException("Support ticket not found");
      }
      return ticket;
    });
  }

  async addSupportTicketComment(ticketId: string, message: string, actorId: string) {
    return this.prisma.withPlatform(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId } });
      if (!ticket) {
        throw new NotFoundException("Support ticket not found");
      }
      return tx.supportTicketComment.create({
        data: {
          tenantId: ticket.tenantId,
          ticketId: ticket.id,
          authorId: actorId,
          isStaffReply: true,
          message: message.trim(),
        },
      });
    });
  }

  async updateSupportTicket(
    ticketId: string,
    input: UpdateSupportTicketInput,
    actorId: string
  ) {
    const updated = await this.prisma.withPlatform(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId } });
      if (!ticket) {
        throw new NotFoundException("Support ticket not found");
      }
      const next = await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: input.status as SupportTicketStatus,
          resolutionNotes: input.resolutionNotes ?? ticket.resolutionNotes,
          resolvedAt:
            input.status === "RESOLVED" || input.status === "CLOSED" ? new Date() : ticket.resolvedAt,
        },
        include: { organisation: { select: { id: true, name: true } }, comments: true },
      });

      if (input.resolutionNotes) {
        await tx.supportTicketComment.create({
          data: {
            tenantId: ticket.tenantId,
            ticketId: ticket.id,
            authorId: actorId,
            isStaffReply: true,
            message: input.resolutionNotes,
          },
        });
      }
      return next;
    });

    await this.auditService.record({
      tenantId: updated.tenantId,
      actorId,
      action: "PLATFORM_SUPPORT_TICKET_UPDATED",
      entityType: "support_tickets",
      entityId: updated.id,
      metadata: { status: input.status },
    });

    return updated;
  }

  async getOrganisationDetail(organisationId: string) {
    return this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({
        where: { id: organisationId },
        include: {
          subscriptions: {
            orderBy: { createdAt: "desc" },
            include: { plan: true },
          },
          entitlements: true,
          domains: {
            orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
            select: {
              id: true,
              domain: true,
              domainType: true,
              verificationStatus: true,
              sslStatus: true,
              isPrimary: true,
              verifiedAt: true,
              activatedAt: true,
              lastError: true,
            },
          },
          kycDocuments: {
            where: { deletedAt: null },
            orderBy: { createdAt: "desc" },
          },
          lifecycleEvents: {
            orderBy: { createdAt: "desc" },
            take: 30,
          },
          _count: {
            select: {
              properties: true,
              members: true,
              businessUnits: true,
              branches: true,
              orgDepartments: true,
              clients: true,
            },
          },
        },
      });
      if (!org) throw new NotFoundException("Organisation not found");
      return {
        ...org,
        kycDocuments: org.kycDocuments.map((d) => ({
          ...d,
          sizeBytes: Number(d.sizeBytes),
        })),
      };
    });
  }

  async listOnboardingApplications() {
    return this.prisma.withPlatform(async (tx) =>
      tx.organisation.findMany({
        where: {
          status: {
            in: [
              OrgStatus.PENDING_VERIFICATION,
              OrgStatus.UNDER_REVIEW,
              OrgStatus.ACTION_REQUIRED,
              OrgStatus.PENDING_APPROVAL,
              OrgStatus.CLOSURE_REQUESTED,
            ],
          },
        },
        include: {
          kycDocuments: {
            where: { deletedAt: null },
            select: { id: true, docType: true, status: true, title: true, createdAt: true },
          },
          _count: { select: { members: true, properties: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async transitionOrganisationLifecycle(
    organisationId: string,
    input: PlatformLifecycleTransitionInput,
    actorId: string
  ) {
    const result = await this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({ where: { id: organisationId } });
      if (!org) throw new NotFoundException("Organisation not found");

      let nextStatus: OrgStatus;
      let nextKycStatus = org.kycStatus;
      let verifiedAt = org.verifiedAt;
      let verifiedBy = org.verifiedBy;
      let closedAt = org.closedAt;

      switch (input.action) {
        case "APPROVE":
          nextStatus = input.activateTrialDays ? OrgStatus.TRIAL : OrgStatus.ACTIVE;
          nextKycStatus = "VERIFIED";
          verifiedAt = new Date();
          verifiedBy = actorId;
          await tx.tenantDomain.updateMany({
            where: {
              tenantId: organisationId,
              domainType: "TENANT_SUBDOMAIN",
              verificationStatus: { not: DomainVerificationStatus.DISABLED },
            },
            data: {
              verificationStatus: DomainVerificationStatus.ACTIVE,
              activatedAt: new Date(),
            },
          });
          if (input.activateTrialDays) {
            const existingSub = await tx.organisationSubscription.findFirst({
              where: { tenantId: organisationId },
              orderBy: { createdAt: "desc" },
            });
            if (existingSub) {
              await tx.organisationSubscription.update({
                where: { id: existingSub.id },
                data: {
                  status: SubscriptionStatus.TRIAL,
                  currentPeriodStart: new Date(),
                  currentPeriodEnd: new Date(
                    Date.now() + input.activateTrialDays * 24 * 60 * 60 * 1000
                  ),
                },
              });
            }
          }
          break;
        case "REQUEST_INFO":
          nextStatus = OrgStatus.ACTION_REQUIRED;
          nextKycStatus = "ACTION_REQUIRED";
          break;
        case "REJECT":
          nextStatus = OrgStatus.REJECTED;
          nextKycStatus = "REJECTED";
          break;
        case "SUSPEND":
          nextStatus = OrgStatus.SUSPENDED;
          break;
        case "REACTIVATE":
          if (org.status === OrgStatus.CLOSED) {
            throw new BadRequestException("Closed organisations cannot be automatically reactivated");
          }
          nextStatus = OrgStatus.ACTIVE;
          break;
        case "CLOSE":
          nextStatus = OrgStatus.CLOSED;
          closedAt = new Date();
          await tx.tenantDomain.updateMany({
            where: { tenantId: organisationId },
            data: {
              verificationStatus: DomainVerificationStatus.DISABLED,
              deactivatedAt: new Date(),
            },
          });
          break;
      }

      const updated = await tx.organisation.update({
        where: { id: organisationId },
        data: {
          status: nextStatus,
          kycStatus: nextKycStatus,
          verifiedAt,
          verifiedBy,
          closedAt,
          updatedBy: actorId,
        },
      });

      await tx.organisationLifecycleEvent.create({
        data: {
          tenantId: organisationId,
          fromStatus: org.status,
          toStatus: nextStatus,
          actorId,
          reason: input.reason ?? `Platform ${input.action.toLowerCase()}`,
          referenceCode: input.referenceCode ?? null,
        },
      });

      return { fromStatus: org.status, updated };
    });

    await this.authorizationService?.invalidateTenantAccess(organisationId);

    await this.auditService.record({
      tenantId: organisationId,
      actorId,
      action: `PLATFORM_ORG_${input.action}`,
      entityType: "Organisation",
      entityId: organisationId,
      metadata: {
        fromStatus: result.fromStatus,
        toStatus: result.updated.status,
        reason: input.reason,
        referenceCode: input.referenceCode,
      },
    });

    return result.updated;
  }

  async reviewKycDocument(
    docId: string,
    input: ReviewKycDocumentInput,
    actorId: string
  ) {
    const updated = await this.prisma.withPlatform(async (tx) => {
      const existing = await tx.organisationKycDocument.findUnique({ where: { id: docId } });
      if (!existing || existing.deletedAt) throw new NotFoundException("KYC document not found");

      const doc = await tx.organisationKycDocument.update({
        where: { id: docId },
        data: {
          status: input.status as KycDocumentStatus,
          reviewedBy: actorId,
          reviewedAt: new Date(),
          reviewNotes: input.reviewNotes ?? null,
          rejectionReason: input.rejectionReason ?? null,
        },
      });

      const allDocs = await tx.organisationKycDocument.findMany({
        where: { tenantId: existing.tenantId, deletedAt: null },
      });
      const anyRejected = allDocs.some((d) => d.status === "REJECTED");
      const anyActionRequired = allDocs.some((d) => d.status === "ACTION_REQUIRED");
      const allApproved =
        allDocs.length > 0 && allDocs.every((d) => d.status === "APPROVED");

      await tx.organisation.update({
        where: { id: existing.tenantId },
        data: {
          kycStatus: anyRejected
            ? "REJECTED"
            : anyActionRequired
              ? "ACTION_REQUIRED"
              : allApproved
                ? "VERIFIED"
                : "PENDING_REVIEW",
          updatedBy: actorId,
        },
      });

      return doc;
    });

    await this.auditService.record({
      tenantId: updated.tenantId,
      actorId,
      action: "PLATFORM_KYC_DOCUMENT_REVIEWED",
      entityType: "OrganisationKycDocument",
      entityId: updated.id,
      metadata: { status: updated.status, reviewNotes: input.reviewNotes },
    });

    return { ...updated, sizeBytes: Number(updated.sizeBytes) };
  }

  async getKycDocumentDownloadUrlForPlatform(docId: string, actorId: string) {
    const doc = await this.prisma.withPlatform((tx) =>
      tx.organisationKycDocument.findUnique({ where: { id: docId } })
    );
    if (!doc || doc.deletedAt) throw new NotFoundException("KYC document not found");
    if (!doc.objectKey || !this.storageService) {
      throw new BadRequestException("No stored file is attached to this KYC document");
    }

    const signed = await this.storageService.createShortLivedDownloadUrl(doc.objectKey, 300);

    await this.auditService.record({
      tenantId: doc.tenantId,
      actorId,
      action: "PLATFORM_KYC_DOCUMENT_VIEWED",
      entityType: "OrganisationKycDocument",
      entityId: doc.id,
      metadata: { fileName: doc.fileName },
    });

    return signed;
  }

  async listUsers(limit = 50) {
    return this.prisma.withPlatform((tx) =>
      tx.user.findMany({
        where: { deletedAt: null },
        take: Math.min(limit, 200),
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          phone: true,
          status: true,
          isPlatformUser: true,
          mfaEnabled: true,
          emailVerified: true,
          phoneVerified: true,
          failedLoginCount: true,
          lockedUntil: true,
          lastLoginAt: true,
          createdAt: true,
          profile: { select: { fullName: true } },
        },
      })
    );
  }

  async updateUserAccountState(
    userId: string,
    action: "LOCK" | "UNLOCK" | "SUSPEND" | "REACTIVATE",
    actorId: string,
    reason?: string
  ) {
    const updated = await this.prisma.withPlatform(async (tx) => {
      const target = await tx.user.findUnique({ where: { id: userId } });
      if (!target || target.deletedAt) throw new NotFoundException("User not found");
      if (target.id === actorId && (action === "LOCK" || action === "SUSPEND")) {
        throw new BadRequestException("Cannot lock or suspend your own active platform account");
      }

      const data =
        action === "LOCK"
          ? { status: UserStatus.LOCKED, lockedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000), suspensionReason: reason ?? null }
          : action === "UNLOCK"
            ? { status: UserStatus.ACTIVE, lockedUntil: null, failedLoginCount: 0 }
            : action === "SUSPEND"
              ? { status: UserStatus.SUSPENDED, suspendedAt: new Date(), suspensionReason: reason ?? null }
              : { status: UserStatus.ACTIVE, suspendedAt: null, suspensionReason: null, lockedUntil: null, failedLoginCount: 0 };

      return tx.user.update({
        where: { id: userId },
        data,
        select: { id: true, email: true, status: true, lockedUntil: true, suspendedAt: true },
      });
    });

    if ((action === "LOCK" || action === "SUSPEND") && this.sessionSecurity) {
      await this.sessionSecurity.revokeAllUserSessions(userId, `PLATFORM_${action}`);
    }
    await this.authorizationService?.invalidateUserAccess(userId);

    await this.auditService.record({
      actorId,
      action: `PLATFORM_USER_${action}`,
      entityType: "User",
      entityId: userId,
      metadata: { reason, status: updated.status },
    });

    return updated;
  }

  async revokeAllUserSessionsForPlatform(userId: string, actorId: string) {
    if (!this.sessionSecurity) return { revokedCount: 0 };
    const res = await this.sessionSecurity.revokeAllUserSessions(userId, "PLATFORM_FORCE_LOGOUT");
    await this.auditService.record({
      actorId,
      action: "PLATFORM_USER_SESSIONS_REVOKED",
      entityType: "User",
      entityId: userId,
      metadata: { revokedCount: res.revokedCount },
    });
    return res;
  }

  async listPlatformRoles() {
    return this.prisma.withPlatform((tx) =>
      tx.role.findMany({
        where: { tenantId: null, tier: "PLATFORM" },
        include: {
          rolePermissions: { include: { permission: true } },
          _count: { select: { assignments: { where: { isActive: true, revokedAt: null } } } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async listRecentAuditLogs(limit = 50) {
    return this.prisma.withPlatform((tx) =>
      tx.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: Math.min(limit, 200),
      })
    );
  }
}
