import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  KycDocumentType,
  OrgStatus,
  OrgType,
  Prisma,
  RoleTier,
  ScopeType,
  SubscriptionStatus,
  UserStatus,
} from "@facility360/database";
import {
  AssignMemberRoleInput,
  CreateBusinessUnitInput,
  CreateCustomRoleInput,
  CreateKycDocumentInput,
  CreateOrganisationBranchInput,
  CreateOrganisationDepartmentInput,
  InviteMemberInput,
  RequestOrganisationClosureInput,
  RESERVED_TENANT_SLUGS,
  UpdateBusinessUnitInput,
  UpdateMemberStatusInput,
  UpdateOrganisationBranchInput,
  UpdateOrganisationDepartmentInput,
  UpdateOrganisationProfileInput,
} from "@facility360/validation";
import { ORGANISATION_TYPE_CATALOGUE } from "@facility360/shared-types";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { AuthorizationService } from "../auth/authorization.service";
import { EntitlementService } from "../saas/entitlement.service";
import { StorageService } from "../storage/storage.service";
import { TenantDomainService } from "./tenant-domain.service";

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly entitlementService: EntitlementService,
    @Optional() private readonly domainService?: TenantDomainService,
    @Optional() private readonly storageService?: StorageService,
    @Optional() private readonly authorizationService?: AuthorizationService
  ) {}

  private requireTenantId(ctx: ServerAuthContext): string {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException({
        code: "TENANT_CONTEXT_REQUIRED",
        message: "Active organisation context is required",
      });
    }
    return ctx.activeTenantId;
  }

  async getCurrentOrganisation(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.organisation.findUnique({
        where: { id: tenantId },
        include: {
          subscriptions: {
            take: 1,
            orderBy: { createdAt: "desc" },
            include: { plan: { include: { features: true } } },
          },
          domains: {
            orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
            select: {
              id: true,
              domain: true,
              domainType: true,
              verificationStatus: true,
              sslStatus: true,
              isPrimary: true,
            },
          },
          _count: {
            select: {
              members: true,
              properties: true,
              clients: true,
              businessUnits: true,
              branches: true,
              orgDepartments: true,
            },
          },
        },
      })
    );
  }

  async createAdditionalOrganisation(
    ctx: ServerAuthContext,
    input: {
      organisationName: string;
      slug: string;
      orgType: OrgType;
      gstin?: string;
      displayName?: string;
      submitForReview?: boolean;
    }
  ) {
    const slug = input.slug.toLowerCase().trim();
    if (!slug || RESERVED_TENANT_SLUGS.has(slug)) {
      throw new BadRequestException({
        code: "RESERVED_SLUG",
        message: "This tenant slug is reserved",
      });
    }

    const org = await this.prisma.withPlatform(async (tx) => {
      const existingOrg = await tx.organisation.findUnique({ where: { slug } });
      if (existingOrg) {
        throw new ConflictException({
          code: "ORG_SLUG_TAKEN",
          message: "An organisation with this slug already exists",
        });
      }
      const ownerRole = await tx.role.findFirst({
        where: { tenantId: null, code: "ORG_OWNER" },
      });
      if (!ownerRole) {
        throw new BadRequestException("System role ORG_OWNER missing");
      }
      const trialPlan = await tx.subscriptionPlan.findUnique({ where: { code: "TRIAL" } });
      const initialStatus = input.submitForReview ? OrgStatus.PENDING_VERIFICATION : OrgStatus.TRIAL;

      const createdOrg = await tx.organisation.create({
        data: {
          name: input.organisationName,
          displayName: input.displayName?.trim() || input.organisationName,
          slug,
          orgType: input.orgType,
          gstin: input.gstin || null,
          status: initialStatus,
          kycStatus: input.submitForReview ? "PENDING_REVIEW" : "NOT_SUBMITTED",
          createdBy: ctx.userId,
        },
      });

      await tx.organisationMember.create({
        data: {
          tenantId: createdOrg.id,
          userId: ctx.userId,
          memberType: "OWNER",
          createdBy: ctx.userId,
        },
      });

      await tx.userRoleAssignment.create({
        data: {
          tenantId: createdOrg.id,
          userId: ctx.userId,
          roleId: ownerRole.id,
          assignedBy: ctx.userId,
          scopes: {
            create: {
              tenantId: createdOrg.id,
              scopeType: ScopeType.ORGANISATION,
              scopeEntityId: createdOrg.id,
            },
          },
        },
      });

      if (trialPlan) {
        await tx.organisationSubscription.create({
          data: {
            tenantId: createdOrg.id,
            planId: trialPlan.id,
            status: SubscriptionStatus.TRIAL,
            currentPeriodStart: new Date(),
            currentPeriodEnd: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          },
        });
      }

      if (this.domainService) {
        await this.domainService.ensureSubdomainForOrganisation(
          tx,
          createdOrg.id,
          createdOrg.slug,
          ctx.userId,
          initialStatus !== OrgStatus.PENDING_VERIFICATION
        );
      }

      await tx.organisationLifecycleEvent.create({
        data: {
          tenantId: createdOrg.id,
          fromStatus: null,
          toStatus: initialStatus,
          actorId: ctx.userId,
          reason: "Additional organisation created by existing authenticated user",
        },
      });

      return createdOrg;
    });

    await this.auditService.record({
      tenantId: org.id,
      actorId: ctx.userId,
      action: "ORGANISATION_CREATED_MULTI_ORG",
      entityType: "Organisation",
      entityId: org.id,
      metadata: { slug: org.slug, orgType: org.orgType },
    });

    return org;
  }

  async getOnboardingStatus(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const org = await tx.organisation.findUnique({
        where: { id: tenantId },
        include: {
          kycDocuments: {
            where: { deletedAt: null },
            orderBy: { createdAt: "desc" },
          },
          lifecycleEvents: {
            orderBy: { createdAt: "desc" },
            take: 20,
          },
          domains: {
            orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
            select: {
              id: true,
              domain: true,
              domainType: true,
              verificationStatus: true,
              sslStatus: true,
              isPrimary: true,
            },
          },
        },
      });
      if (!org) throw new NotFoundException("Organisation not found");

      const catalogEntry = ORGANISATION_TYPE_CATALOGUE.find((c) => c.code === org.orgType);
      return {
        organisation: {
          id: org.id,
          name: org.name,
          displayName: org.displayName,
          slug: org.slug,
          orgType: org.orgType,
          status: org.status,
          kycStatus: org.kycStatus,
          verifiedAt: org.verifiedAt,
          closureRequestedAt: org.closureRequestedAt,
          retentionUntil: org.retentionUntil,
        },
        recommendedKycDocs: catalogEntry?.recommendedKycDocs ?? [],
        kycDocuments: org.kycDocuments.map((d) => ({
          ...d,
          sizeBytes: Number(d.sizeBytes),
        })),
        lifecycleEvents: org.lifecycleEvents,
        domains: org.domains,
      };
    });
  }

  async updateCurrentOrganisation(ctx: ServerAuthContext, input: UpdateOrganisationProfileInput) {
    const tenantId = this.requireTenantId(ctx);
    const updated = await this.prisma.withPlatform(async (tx) => {
      const existing = await tx.organisation.findUnique({ where: { id: tenantId } });
      if (!existing) throw new NotFoundException("Organisation not found");

      let nextSlug = existing.slug;
      if (input.slug && input.slug.toLowerCase().trim() !== existing.slug) {
        nextSlug = input.slug.toLowerCase().trim();
        if (RESERVED_TENANT_SLUGS.has(nextSlug)) {
          throw new BadRequestException({
            code: "RESERVED_SLUG",
            message: "This tenant slug is reserved",
          });
        }
        const collision = await tx.organisation.findUnique({ where: { slug: nextSlug } });
        if (collision && collision.id !== tenantId) {
          throw new ConflictException({
            code: "ORG_SLUG_TAKEN",
            message: "Slug is already claimed by another organisation",
          });
        }
      }

      const prevBranding = (existing.brandingJson as Record<string, unknown> | null) ?? {};
      const nextBranding = input.branding
        ? { ...prevBranding, ...input.branding }
        : existing.brandingJson;

      const row = await tx.organisation.update({
        where: { id: tenantId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.legalName !== undefined ? { legalName: input.legalName } : {}),
          slug: nextSlug,
          ...(input.businessType !== undefined ? { businessType: input.businessType } : {}),
          ...(input.registrationNumber !== undefined ? { registrationNumber: input.registrationNumber } : {}),
          ...(input.gstin !== undefined ? { gstin: input.gstin || null } : {}),
          ...(input.pan !== undefined ? { pan: input.pan || null } : {}),
          ...(input.registeredAddress !== undefined
            ? { registeredAddressJson: input.registeredAddress as unknown as Prisma.InputJsonValue }
            : {}),
          ...(input.operationalAddress !== undefined
            ? { operationalAddressJson: input.operationalAddress as unknown as Prisma.InputJsonValue }
            : {}),
          ...(input.officialEmail !== undefined ? { officialEmail: input.officialEmail || null } : {}),
          ...(input.officialPhone !== undefined ? { officialPhone: input.officialPhone || null } : {}),
          ...(input.website !== undefined ? { website: input.website || null } : {}),
          ...(input.contactPersonName !== undefined ? { contactPersonName: input.contactPersonName } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.expectedPropertyCount !== undefined ? { expectedPropertyCount: input.expectedPropertyCount } : {}),
          ...(input.expectedUserCount !== undefined ? { expectedUserCount: input.expectedUserCount } : {}),
          ...(input.operationalScale !== undefined ? { operationalScale: input.operationalScale } : {}),
          ...(input.defaultLocale !== undefined ? { defaultLocale: input.defaultLocale } : {}),
          ...(input.defaultCurrency !== undefined ? { defaultCurrency: input.defaultCurrency } : {}),
          ...(input.defaultTimezone !== undefined ? { defaultTimezone: input.defaultTimezone } : {}),
          ...(input.dateFormat !== undefined ? { dateFormat: input.dateFormat } : {}),
          ...(input.timeFormat !== undefined ? { timeFormat: input.timeFormat } : {}),
          ...(input.numberFormat !== undefined ? { numberFormat: input.numberFormat } : {}),
          ...(nextBranding ? { brandingJson: nextBranding as unknown as Prisma.InputJsonValue } : {}),
          updatedBy: ctx.userId,
        },
      });

      if (this.domainService && nextSlug !== existing.slug) {
        await this.domainService.ensureSubdomainForOrganisation(
          tx,
          tenantId,
          nextSlug,
          ctx.userId,
          existing.status === OrgStatus.ACTIVE || existing.status === OrgStatus.TRIAL
        );
      }
      return row;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ORGANISATION_PROFILE_UPDATED",
      entityType: "Organisation",
      entityId: tenantId,
      metadata: { updatedKeys: Object.keys(input) },
    });

    return updated;
  }

  async listSettings(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.organisationSetting.findMany({
        where: { tenantId },
        orderBy: { key: "asc" },
      })
    );
  }

  async upsertSetting(ctx: ServerAuthContext, key: string, value: unknown) {
    const tenantId = this.requireTenantId(ctx);
    const saved = await this.prisma.withTenant(tenantId, (tx) =>
      tx.organisationSetting.upsert({
        where: { tenantId_key: { tenantId, key } },
        update: {
          valueJson: value as Prisma.InputJsonValue,
          updatedBy: ctx.userId,
        },
        create: {
          tenantId,
          key,
          valueJson: value as Prisma.InputJsonValue,
          updatedBy: ctx.userId,
        },
      })
    );

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ORGANISATION_SETTING_UPDATED",
      entityType: "OrganisationSetting",
      entityId: saved.id,
      metadata: { key },
    });

    return saved;
  }

  async listKycDocuments(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    const docs = await this.prisma.withTenant(tenantId, (tx) =>
      tx.organisationKycDocument.findMany({
        where: { tenantId, deletedAt: null },
        orderBy: { createdAt: "desc" },
      })
    );
    return docs.map((d) => ({ ...d, sizeBytes: Number(d.sizeBytes) }));
  }

  async addKycDocument(ctx: ServerAuthContext, input: CreateKycDocumentInput) {
    const tenantId = this.requireTenantId(ctx);
    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      if (input.mediaAttachmentId) {
        const attachment = await tx.mediaAttachment.findFirst({
          where: {
            id: input.mediaAttachmentId,
            tenantId,
            deletedAt: null,
            isConfirmed: true,
          },
        });
        if (!attachment) {
          throw new BadRequestException({
            code: "INVALID_KYC_MEDIA",
            message: "KYC attachment must be confirmed via storage upload for this organisation",
          });
        }
      }

      const doc = await tx.organisationKycDocument.create({
        data: {
          tenantId,
          docType: input.docType as KycDocumentType,
          title: input.title,
          mediaAttachmentId: input.mediaAttachmentId ?? null,
          objectKey: input.objectKey ?? null,
          fileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: BigInt(input.sizeBytes),
          uploadedBy: ctx.userId,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        },
      });

      await tx.organisation.update({
        where: { id: tenantId },
        data: { kycStatus: "PENDING_REVIEW", updatedBy: ctx.userId },
      });

      return doc;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "KYC_DOCUMENT_SUBMITTED",
      entityType: "OrganisationKycDocument",
      entityId: created.id,
      metadata: { docType: created.docType, fileName: created.fileName },
    });

    return { ...created, sizeBytes: Number(created.sizeBytes) };
  }

  async getKycDocumentDownloadUrl(ctx: ServerAuthContext, docId: string) {
    const tenantId = this.requireTenantId(ctx);
    const doc = await this.prisma.withTenant(tenantId, (tx) =>
      tx.organisationKycDocument.findFirst({
        where: { id: docId, tenantId, deletedAt: null },
      })
    );
    if (!doc) throw new NotFoundException("KYC document not found");
    if (!doc.objectKey || !this.storageService) {
      throw new BadRequestException("No stored object key is linked to this KYC document");
    }

    const signed = await this.storageService.createShortLivedDownloadUrl(doc.objectKey, 300);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "KYC_DOCUMENT_VIEWED",
      entityType: "OrganisationKycDocument",
      entityId: doc.id,
      metadata: { fileName: doc.fileName },
    });

    return signed;
  }

  async removeKycDocument(ctx: ServerAuthContext, docId: string) {
    const tenantId = this.requireTenantId(ctx);
    const removed = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.organisationKycDocument.findFirst({
        where: { id: docId, tenantId, deletedAt: null },
      });
      if (!existing) throw new NotFoundException("KYC document not found");
      if (existing.status === "APPROVED") {
        throw new BadRequestException("Approved KYC documents cannot be deleted");
      }
      return tx.organisationKycDocument.update({
        where: { id: existing.id },
        data: { deletedAt: new Date() },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "KYC_DOCUMENT_REMOVED",
      entityType: "OrganisationKycDocument",
      entityId: removed.id,
    });

    return { removed: true, id: removed.id };
  }

  async requestClosure(ctx: ServerAuthContext, input: RequestOrganisationClosureInput) {
    const tenantId = this.requireTenantId(ctx);
    const retentionUntil = new Date(Date.now() + input.retentionDays * 24 * 60 * 60 * 1000);

    const updated = await this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({ where: { id: tenantId } });
      if (!org) throw new NotFoundException("Organisation not found");
      if (org.status === OrgStatus.CLOSED) {
        throw new BadRequestException("Organisation is already closed");
      }

      const next = await tx.organisation.update({
        where: { id: tenantId },
        data: {
          status: OrgStatus.CLOSURE_REQUESTED,
          closureRequestedAt: new Date(),
          closureRequestedBy: ctx.userId,
          closureReason: input.reason,
          retentionUntil,
          updatedBy: ctx.userId,
        },
      });

      await tx.organisationLifecycleEvent.create({
        data: {
          tenantId,
          fromStatus: org.status,
          toStatus: OrgStatus.CLOSURE_REQUESTED,
          actorId: ctx.userId,
          reason: input.reason,
          metadataJson: { retentionUntil: retentionUntil.toISOString(), retentionDays: input.retentionDays },
        },
      });
      return next;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ORGANISATION_CLOSURE_REQUESTED",
      entityType: "Organisation",
      entityId: tenantId,
      metadata: { reason: input.reason, retentionUntil },
    });

    return updated;
  }

  async exportOrganisationData(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    const snapshot = await this.prisma.withTenant(tenantId, async (tx) => {
      const [
        organisation,
        businessUnits,
        branches,
        departments,
        portfolios,
        properties,
        members,
        domains,
        settings,
        lifecycleEvents,
      ] = await Promise.all([
        tx.organisation.findUnique({ where: { id: tenantId } }),
        tx.businessUnit.findMany({ where: { tenantId, deletedAt: null } }),
        tx.organisationBranch.findMany({ where: { tenantId, deletedAt: null } }),
        tx.organisationDepartment.findMany({ where: { tenantId, deletedAt: null } }),
        tx.propertyPortfolio.findMany({ where: { tenantId, deletedAt: null } }),
        tx.property.findMany({ where: { tenantId, deletedAt: null } }),
        tx.organisationMember.findMany({
          where: { tenantId },
          include: { user: { select: { id: true, email: true, status: true } } },
        }),
        tx.tenantDomain.findMany({
          where: { tenantId },
          select: { id: true, domain: true, domainType: true, verificationStatus: true, isPrimary: true },
        }),
        tx.organisationSetting.findMany({ where: { tenantId } }),
        tx.organisationLifecycleEvent.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
        }),
      ]);

      return {
        exportedAt: new Date().toISOString(),
        organisation,
        hierarchy: { businessUnits, branches, departments, portfolios, properties },
        members,
        domains,
        settings,
        lifecycleEvents,
      };
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ORGANISATION_DATA_EXPORTED",
      entityType: "Organisation",
      entityId: tenantId,
    });

    return snapshot;
  }

  async listMembers(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.organisationMember.findMany({
        where: { tenantId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              phone: true,
              status: true,
              lastLoginAt: true,
              profile: { select: { fullName: true } },
              roleAssignments: {
                where: { tenantId },
                include: { role: true, scopes: true },
              },
            },
          },
        },
        orderBy: { joinedAt: "desc" },
      })
    );
  }

  async inviteMember(ctx: ServerAuthContext, input: InviteMemberInput) {
    const tenantId = this.requireTenantId(ctx);
    const activeMembers = await this.prisma.withTenant(tenantId, (tx) =>
      tx.organisationMember.count({ where: { tenantId, status: "ACTIVE" } })
    );
    await this.entitlementService.assertEntitlement(tenantId, "max_users", activeMembers);

    const email = input.email.toLowerCase().trim();
    if (input.propertyId) {
      assertPropertyAccess(ctx, input.propertyId);
    }

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");

    const invitation = await this.prisma.withTenant(tenantId, async (tx) => {
      const role = await tx.role.findFirst({
        where: {
          code: input.roleCode,
          isActive: true,
          OR: [{ tenantId }, { tenantId: null }],
        },
        include: {
          rolePermissions: { include: { permission: true } },
          _count: {
            select: {
              assignments: {
                where: { tenantId, isActive: true, revokedAt: null },
              },
            },
          },
        },
      });
      if (!role || role.tier === RoleTier.PLATFORM) {
        throw new BadRequestException({
          code: "INVALID_ROLE",
          message: "Specified role cannot be assigned inside an organisation",
        });
      }

      if (this.authorizationService) {
        await this.authorizationService.assertCallerCanDelegateRoleOrPermissions(ctx, {
          roleCode: role.code,
          permissionCodes: role.rolePermissions.map((rp) => rp.permission.code),
          scopeType: input.scopeType as ScopeType | undefined,
          scopeEntityId: input.propertyId ?? input.businessUnitId ?? input.unitId ?? input.departmentId ?? null,
        });
      }

      if (input.propertyId) {
        const property = await tx.property.findFirst({
          where: { id: input.propertyId, tenantId, deletedAt: null },
          select: { id: true },
        });
        if (!property) {
          throw new BadRequestException({
            code: "INVALID_PROPERTY",
            message: "Specified property does not belong to this organisation",
          });
        }
      }

      if (input.businessUnitId) {
        const bu = await tx.businessUnit.findFirst({
          where: { id: input.businessUnitId, tenantId, deletedAt: null },
          select: { id: true },
        });
        if (!bu) {
          throw new BadRequestException({
            code: "INVALID_BUSINESS_UNIT",
            message: "Specified business unit does not belong to this organisation",
          });
        }
      }

      return tx.organisationInvitation.create({
        data: {
          tenantId,
          email,
          fullName: input.fullName,
          roleCode: input.roleCode,
          scopeType: input.scopeType ?? null,
          propertyId: input.propertyId ?? null,
          businessUnitId: input.businessUnitId ?? null,
          departmentId: input.departmentId ?? null,
          unitId: input.unitId ?? null,
          tokenHash,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          lastSentAt: new Date(),
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "MEMBER_INVITED",
      entityType: "OrganisationInvitation",
      entityId: invitation.id,
      metadata: { email, roleCode: input.roleCode },
    });

    return {
      id: invitation.id,
      email: invitation.email,
      fullName: invitation.fullName,
      roleCode: invitation.roleCode,
      expiresAt: invitation.expiresAt,
      invitationToken: rawToken,
    };
  }

  async listRoles(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.role.findMany({
        where: {
          tier: { not: RoleTier.PLATFORM },
          OR: [{ tenantId: null }, { tenantId }],
        },
        include: {
          rolePermissions: { include: { permission: true } },
          _count: {
            select: {
              assignments: {
                where: { tenantId, isActive: true, revokedAt: null },
              },
            },
          },
        },
        orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      })
    );
  }

  async createCustomRole(ctx: ServerAuthContext, input: CreateCustomRoleInput) {
    const tenantId = this.requireTenantId(ctx);
    if (input.code.startsWith("PLATFORM_")) {
      throw new ForbiddenException({
        code: "RESERVED_PLATFORM_PREFIX",
        message: "Organisation roles cannot use the PLATFORM_ prefix",
      });
    }

    const role = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.role.findFirst({
        where: { code: input.code, OR: [{ tenantId }, { tenantId: null }] },
      });
      if (existing) {
        throw new ConflictException({
          code: "ROLE_CODE_EXISTS",
          message: "A role with this code already exists",
        });
      }

      const permissions = await tx.permission.findMany({
        where: {
          code: { in: input.permissionCodes },
          domain: { not: "platform" },
          isTenantAssignable: true,
          isActive: true,
        },
      });
      if (permissions.length === 0) {
        throw new BadRequestException({
          code: "NO_VALID_PERMISSIONS",
          message: "At least one valid non-platform permission is required",
        });
      }

      if (this.authorizationService) {
        await this.authorizationService.assertCallerCanDelegateRoleOrPermissions(ctx, {
          permissionCodes: permissions.map((p) => p.code),
        });
      }

      const created = await tx.role.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          tier: input.tier as RoleTier,
          defaultScopeType: (input.defaultScopeType as ScopeType | undefined) ?? null,
          requiresMfa: input.requiresMfa ?? false,
          isSystem: false,
          isActive: true,
          createdBy: ctx.userId,
          updatedBy: ctx.userId,
        },
      });

      await tx.rolePermission.createMany({
        data: permissions.map((p) => ({
          roleId: created.id,
          permissionId: p.id,
        })),
      });

      return created;
    });

    await this.authorizationService?.invalidateTenantAccess(tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CUSTOM_ROLE_CREATED",
      entityType: "Role",
      entityId: role.id,
      metadata: { code: role.code, tier: role.tier },
    });

    return role;
  }

  async listServiceCategories(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.serviceCategory.findMany({
        where: { tenantId, isActive: true },
        orderBy: { name: "asc" },
      })
    );
  }

  async listInvitations(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.organisationInvitation.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          fullName: true,
          roleCode: true,
          scopeType: true,
          propertyId: true,
          businessUnitId: true,
          departmentId: true,
          unitId: true,
          expiresAt: true,
          acceptedAt: true,
          revokedAt: true,
          resendCount: true,
          lastSentAt: true,
          createdAt: true,
        },
      })
    );
  }

  async resendInvitation(ctx: ServerAuthContext, invitationId: string) {
    const tenantId = this.requireTenantId(ctx);
    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.organisationInvitation.findFirst({
        where: { id: invitationId, tenantId },
      });
      if (!existing) throw new NotFoundException("Invitation not found");
      if (existing.acceptedAt) {
        throw new BadRequestException("Invitation was already accepted");
      }
      if (existing.revokedAt) {
        throw new BadRequestException("Revoked invitations cannot be resent");
      }
      return tx.organisationInvitation.update({
        where: { id: existing.id },
        data: {
          tokenHash,
          expiresAt,
          resendCount: existing.resendCount + 1,
          lastSentAt: new Date(),
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "INVITATION_RESENT",
      entityType: "OrganisationInvitation",
      entityId: updated.id,
      metadata: { email: updated.email, resendCount: updated.resendCount },
    });

    return {
      id: updated.id,
      email: updated.email,
      expiresAt: updated.expiresAt,
      resendCount: updated.resendCount,
      invitationToken: rawToken,
    };
  }

  async revokeInvitation(ctx: ServerAuthContext, invitationId: string) {
    const tenantId = this.requireTenantId(ctx);
    const revoked = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.organisationInvitation.findFirst({
        where: { id: invitationId, tenantId },
      });
      if (!existing) throw new NotFoundException("Invitation not found");
      if (existing.acceptedAt) {
        throw new BadRequestException("Cannot revoke an already accepted invitation");
      }
      return tx.organisationInvitation.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "INVITATION_REVOKED",
      entityType: "OrganisationInvitation",
      entityId: revoked.id,
      metadata: { email: revoked.email },
    });

    return { revoked: true, id: revoked.id };
  }

  async updateMemberStatus(
    ctx: ServerAuthContext,
    memberId: string,
    input: UpdateMemberStatusInput
  ) {
    const tenantId = this.requireTenantId(ctx);
    const updated = await this.prisma.withPlatform(async (tx) => {
      const member = await tx.organisationMember.findFirst({
        where: { id: memberId, tenantId },
      });
      if (!member) throw new NotFoundException("Member not found in this organisation");

      if (input.status !== "ACTIVE") {
        // Ensure we never deactivate/suspend the sole remaining active ORG_OWNER
        const ownerAssignments = await tx.userRoleAssignment.findMany({
          where: {
            tenantId,
            role: { code: "ORG_OWNER" },
            user: {
              memberships: {
                some: { tenantId, status: UserStatus.ACTIVE },
              },
            },
          },
        });
        const isTargetOwner = ownerAssignments.some((a) => a.userId === member.userId);
        if (isTargetOwner && ownerAssignments.length <= 1) {
          throw new BadRequestException({
            code: "LAST_ORG_OWNER",
            message: "Cannot deactivate or suspend the sole remaining organisation owner",
          });
        }
      }

      const row = await tx.organisationMember.update({
        where: { id: member.id },
        data: {
          status: input.status as UserStatus,
          ...(input.memberType ? { memberType: input.memberType } : {}),
        },
      });

      if (input.status !== "ACTIVE") {
        await tx.userSession.updateMany({
          where: { userId: member.userId, activeTenantId: tenantId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return row;
    });

    await this.authorizationService?.invalidateUserAccess(updated.userId, tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "MEMBER_STATUS_UPDATED",
      entityType: "OrganisationMember",
      entityId: updated.id,
      metadata: { status: input.status },
    });

    return updated;
  }

  async assignMemberRole(
    ctx: ServerAuthContext,
    memberId: string,
    input: AssignMemberRoleInput
  ) {
    const tenantId = this.requireTenantId(ctx);
    const result = await this.prisma.withTenant(tenantId, async (tx) => {
      const member = await tx.organisationMember.findFirst({
        where: { id: memberId, tenantId },
      });
      if (!member) throw new NotFoundException("Member not found");

      const role = await tx.role.findFirst({
        where: { code: input.roleCode, isActive: true, OR: [{ tenantId }, { tenantId: null }] },
        include: { rolePermissions: { include: { permission: true } } },
      });
      if (!role || role.tier === RoleTier.PLATFORM) {
        throw new BadRequestException("Invalid role for organisation member");
      }

      const entityId =
        input.scopeType === ScopeType.ORGANISATION
          ? tenantId
          : input.scopeEntityId ?? null;
      const entityOptional =
        input.scopeType === ScopeType.ORGANISATION ||
        input.scopeType === ScopeType.SELF ||
        input.scopeType === ScopeType.ASSIGNED_RESOURCE;
      if (!entityOptional && !entityId) {
        throw new BadRequestException("scopeEntityId is required for property, business unit, building, floor, department, or unit scopes");
      }

      if (this.authorizationService) {
        await this.authorizationService.assertCallerCanDelegateRoleOrPermissions(ctx, {
          roleCode: role.code,
          permissionCodes: role.rolePermissions.map((rp) => rp.permission.code),
          scopeType: input.scopeType as ScopeType,
          scopeEntityId: entityId,
        });
      }

      if ((input.scopeType === ScopeType.PROPERTY || input.scopeType === ScopeType.SITE) && entityId) {
        const p = await tx.property.findFirst({ where: { id: entityId, tenantId, deletedAt: null } });
        if (!p) throw new BadRequestException("Target property does not belong to this organisation");
      }
      if (input.scopeType === ScopeType.BUSINESS_UNIT && entityId) {
        const bu = await tx.businessUnit.findFirst({ where: { id: entityId, tenantId, deletedAt: null } });
        if (!bu) throw new BadRequestException("Target business unit does not belong to this organisation");
      }
      if (input.scopeType === ScopeType.BRANCH && entityId) {
        const br = await tx.organisationBranch.findFirst({ where: { id: entityId, tenantId, deletedAt: null } });
        if (!br) throw new BadRequestException("Target branch does not belong to this organisation");
      }
      if (input.scopeType === ScopeType.PORTFOLIO && entityId) {
        const pf = await tx.propertyPortfolio.findFirst({ where: { id: entityId, tenantId, deletedAt: null } });
        if (!pf) throw new BadRequestException("Target portfolio does not belong to this organisation");
      }
      if ((input.scopeType === ScopeType.BUILDING || input.scopeType === ScopeType.BLOCK) && entityId) {
        const bldg = await tx.building.findFirst({ where: { id: entityId, tenantId, deletedAt: null } });
        if (!bldg) throw new BadRequestException("Target building does not belong to this organisation");
      }
      if (input.scopeType === ScopeType.FLOOR && entityId) {
        const fl = await tx.floor.findFirst({ where: { id: entityId, tenantId, deletedAt: null } });
        if (!fl) throw new BadRequestException("Target floor does not belong to this organisation");
      }
      if (input.scopeType === ScopeType.UNIT && entityId) {
        const u = await tx.unit.findFirst({ where: { id: entityId, tenantId, deletedAt: null } });
        if (!u) throw new BadRequestException("Target unit does not belong to this organisation");
      }
      if (input.scopeType === ScopeType.DEPARTMENT && entityId) {
        const d = await tx.officeDepartment.findFirst({ where: { id: entityId, tenantId } });
        if (!d) throw new BadRequestException("Target department does not belong to this organisation");
      }

      const validFrom = input.validFrom ? new Date(input.validFrom) : null;
      const validUntil = input.validUntil ? new Date(input.validUntil) : null;
      if (validFrom && validUntil && validUntil <= validFrom) {
        throw new BadRequestException("validUntil must be after validFrom");
      }

      const ura = await tx.userRoleAssignment.upsert({
        where: {
          tenantId_userId_roleId: {
            tenantId,
            userId: member.userId,
            roleId: role.id,
          },
        },
        update: {
          isActive: true,
          revokedAt: null,
          revokedBy: null,
          revocationReason: null,
          assignedBy: ctx.userId,
          ...(input.validFrom !== undefined ? { validFrom } : {}),
          ...(input.validUntil !== undefined ? { validUntil } : {}),
          ...(input.approvalLimitInr !== undefined ? { approvalLimitInr: input.approvalLimitInr } : {}),
        },
        create: {
          tenantId,
          userId: member.userId,
          roleId: role.id,
          assignedBy: ctx.userId,
          validFrom,
          validUntil,
          approvalLimitInr: input.approvalLimitInr ?? null,
        },
      });

      const existingScope = await tx.accessScope.findFirst({
        where: {
          assignmentId: ura.id,
          scopeType: input.scopeType as ScopeType,
          scopeEntityId: entityId,
        },
      });
      if (!existingScope) {
        await tx.accessScope.create({
          data: {
            tenantId,
            assignmentId: ura.id,
            scopeType: input.scopeType as ScopeType,
            scopeEntityId: entityId,
          },
        });
      }
      return { ura, targetUserId: member.userId };
    });

    await this.authorizationService?.invalidateUserAccess(result.targetUserId, tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "MEMBER_ROLE_ASSIGNED",
      entityType: "UserRoleAssignment",
      entityId: result.ura.id,
      metadata: { roleCode: input.roleCode, scopeType: input.scopeType, targetUserId: result.targetUserId },
    });

    return result.ura;
  }

  async getHierarchyOverview(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [businessUnits, branches, departments, portfolios, properties] =
        await Promise.all([
          tx.businessUnit.findMany({
            where: { tenantId, deletedAt: null },
            orderBy: { name: "asc" },
            include: {
              _count: { select: { branches: true, orgDepartments: true, properties: true, employees: true } },
            },
          }),
          tx.organisationBranch.findMany({
            where: { tenantId, deletedAt: null },
            orderBy: [{ isHeadquarters: "desc" }, { name: "asc" }],
            include: {
              businessUnit: { select: { id: true, name: true, code: true } },
              _count: { select: { orgDepartments: true, properties: true, employees: true } },
            },
          }),
          tx.organisationDepartment.findMany({
            where: { tenantId, deletedAt: null },
            orderBy: { name: "asc" },
            include: {
              businessUnit: { select: { id: true, name: true, code: true } },
              branch: { select: { id: true, name: true, code: true } },
              _count: { select: { employees: true } },
            },
          }),
          tx.propertyPortfolio.findMany({
            where: { tenantId, deletedAt: null },
            orderBy: { name: "asc" },
            include: { _count: { select: { properties: true } } },
          }),
          tx.property.findMany({
            where: { tenantId, deletedAt: null },
            orderBy: { name: "asc" },
            select: {
              id: true,
              name: true,
              code: true,
              category: true,
              city: true,
              state: true,
              businessUnitId: true,
              branchId: true,
              portfolioId: true,
              clientId: true,
              status: true,
            },
          }),
        ]);
      return { businessUnits, branches, departments, portfolios, properties };
    });
  }

  async createBusinessUnit(ctx: ServerAuthContext, input: CreateBusinessUnitInput) {
    const tenantId = this.requireTenantId(ctx);
    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const exists = await tx.businessUnit.findFirst({
        where: { tenantId, code: input.code.toUpperCase() },
      });
      if (exists && !exists.deletedAt) {
        throw new ConflictException({
          code: "BUSINESS_UNIT_CODE_EXISTS",
          message: "A business unit with this code already exists",
        });
      }
      return tx.businessUnit.create({
        data: {
          tenantId,
          name: input.name,
          code: input.code.toUpperCase(),
          description: input.description ?? null,
          headUserId: input.headUserId ?? null,
          createdBy: ctx.userId,
        },
      });
    });
    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "BUSINESS_UNIT_CREATED",
      entityType: "BusinessUnit",
      entityId: created.id,
      metadata: { code: created.code, name: created.name },
    });
    return created;
  }

  async updateBusinessUnit(ctx: ServerAuthContext, id: string, input: UpdateBusinessUnitInput) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.businessUnit.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) throw new NotFoundException("Business unit not found");
      return tx.businessUnit.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.headUserId !== undefined ? { headUserId: input.headUserId } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    });
  }

  async deleteBusinessUnit(ctx: ServerAuthContext, id: string) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.businessUnit.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) throw new NotFoundException("Business unit not found");
      return tx.businessUnit.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
    });
  }

  async createBranch(ctx: ServerAuthContext, input: CreateOrganisationBranchInput) {
    const tenantId = this.requireTenantId(ctx);
    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      if (input.businessUnitId) {
        const bu = await tx.businessUnit.findFirst({
          where: { id: input.businessUnitId, tenantId, deletedAt: null },
        });
        if (!bu) throw new BadRequestException("Business unit does not belong to this organisation");
      }
      const dup = await tx.organisationBranch.findFirst({
        where: { tenantId, code: input.code.toUpperCase(), deletedAt: null },
      });
      if (dup) throw new ConflictException("Branch code already exists");

      return tx.organisationBranch.create({
        data: {
          tenantId,
          businessUnitId: input.businessUnitId ?? null,
          name: input.name,
          code: input.code.toUpperCase(),
          addressLine1: input.addressLine1 ?? null,
          city: input.city ?? null,
          state: input.state ?? null,
          country: input.country ?? "India",
          postalCode: input.postalCode ?? null,
          isHeadquarters: input.isHeadquarters ?? false,
          createdBy: ctx.userId,
        },
      });
    });
    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ORGANISATION_BRANCH_CREATED",
      entityType: "OrganisationBranch",
      entityId: created.id,
      metadata: { code: created.code },
    });
    return created;
  }

  async updateBranch(ctx: ServerAuthContext, id: string, input: UpdateOrganisationBranchInput) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.organisationBranch.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) throw new NotFoundException("Branch not found");
      if (input.businessUnitId) {
        const bu = await tx.businessUnit.findFirst({
          where: { id: input.businessUnitId, tenantId, deletedAt: null },
        });
        if (!bu) throw new BadRequestException("Business unit does not belong to this organisation");
      }
      return tx.organisationBranch.update({
        where: { id },
        data: {
          ...(input.businessUnitId !== undefined ? { businessUnitId: input.businessUnitId } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.addressLine1 !== undefined ? { addressLine1: input.addressLine1 } : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.state !== undefined ? { state: input.state } : {}),
          ...(input.postalCode !== undefined ? { postalCode: input.postalCode } : {}),
          ...(input.isHeadquarters !== undefined ? { isHeadquarters: input.isHeadquarters } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    });
  }

  async deleteBranch(ctx: ServerAuthContext, id: string) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.organisationBranch.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) throw new NotFoundException("Branch not found");
      return tx.organisationBranch.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
    });
  }

  async createOrgDepartment(ctx: ServerAuthContext, input: CreateOrganisationDepartmentInput) {
    const tenantId = this.requireTenantId(ctx);
    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      if (input.businessUnitId) {
        const bu = await tx.businessUnit.findFirst({
          where: { id: input.businessUnitId, tenantId, deletedAt: null },
        });
        if (!bu) throw new BadRequestException("Business unit does not belong to this organisation");
      }
      if (input.branchId) {
        const br = await tx.organisationBranch.findFirst({
          where: { id: input.branchId, tenantId, deletedAt: null },
        });
        if (!br) throw new BadRequestException("Branch does not belong to this organisation");
      }
      const dup = await tx.organisationDepartment.findFirst({
        where: { tenantId, code: input.code.toUpperCase(), deletedAt: null },
      });
      if (dup) throw new ConflictException("Department code already exists");

      return tx.organisationDepartment.create({
        data: {
          tenantId,
          businessUnitId: input.businessUnitId ?? null,
          branchId: input.branchId ?? null,
          name: input.name,
          code: input.code.toUpperCase(),
          description: input.description ?? null,
          headUserId: input.headUserId ?? null,
          createdBy: ctx.userId,
        },
      });
    });
    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ORGANISATION_DEPARTMENT_CREATED",
      entityType: "OrganisationDepartment",
      entityId: created.id,
      metadata: { code: created.code },
    });
    return created;
  }

  async updateOrgDepartment(ctx: ServerAuthContext, id: string, input: UpdateOrganisationDepartmentInput) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.organisationDepartment.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) throw new NotFoundException("Department not found");
      return tx.organisationDepartment.update({
        where: { id },
        data: {
          ...(input.businessUnitId !== undefined ? { businessUnitId: input.businessUnitId } : {}),
          ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.headUserId !== undefined ? { headUserId: input.headUserId } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    });
  }

  async deleteOrgDepartment(ctx: ServerAuthContext, id: string) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.organisationDepartment.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) throw new NotFoundException("Department not found");
      return tx.organisationDepartment.update({
        where: { id },
        data: { deletedAt: new Date(), isActive: false },
      });
    });
  }

  async createPortfolio(
    ctx: ServerAuthContext,
    input: { name: string; code?: string; region?: string; description?: string }
  ) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.propertyPortfolio.create({
        data: {
          tenantId,
          name: input.name,
          code: input.code ?? null,
          region: input.region ?? null,
          description: input.description ?? null,
          createdBy: ctx.userId,
        },
      })
    );
  }

  async deletePortfolio(ctx: ServerAuthContext, id: string) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.propertyPortfolio.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) throw new NotFoundException("Portfolio not found");
      return tx.propertyPortfolio.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    });
  }

  async listAuditLogs(ctx: ServerAuthContext, limit = 50) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: Math.min(limit, 200),
      })
    );
  }
}
