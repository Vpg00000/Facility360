import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { RoleTier } from "@facility360/database";
import {
  CreateCustomRoleInput,
  InviteMemberInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { EntitlementService } from "../saas/entitlement.service";

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly entitlementService: EntitlementService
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
          _count: {
            select: { members: true, properties: true, clients: true },
          },
        },
      })
    );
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
          OR: [{ tenantId }, { tenantId: null }],
        },
      });
      if (!role || role.tier === RoleTier.PLATFORM) {
        throw new BadRequestException({
          code: "INVALID_ROLE",
          message: "Specified role cannot be assigned inside an organisation",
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

      return tx.organisationInvitation.create({
        data: {
          tenantId,
          email,
          fullName: input.fullName,
          roleCode: input.roleCode,
          propertyId: input.propertyId ?? null,
          tokenHash,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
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
        },
        orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      })
    );
  }

  async createCustomRole(ctx: ServerAuthContext, input: CreateCustomRoleInput) {
    const tenantId = this.requireTenantId(ctx);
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
        },
      });
      if (permissions.length === 0) {
        throw new BadRequestException({
          code: "NO_VALID_PERMISSIONS",
          message: "At least one valid non-platform permission is required",
        });
      }

      const created = await tx.role.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          tier: input.tier as RoleTier,
          isSystem: false,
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
