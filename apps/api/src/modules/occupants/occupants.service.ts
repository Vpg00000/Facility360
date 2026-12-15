import crypto from "crypto";
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { OccupancyRole, OccupancyStatus, Prisma, ScopeType, UserStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import { CreateOccupantInput } from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
  unitScopeWhere,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { AuthorizationService } from "../auth/authorization.service";
import { hashPassword, normalizeEmail, normalizePhone } from "../auth/password-policy.util";
import { TokenVerificationService } from "../auth/token-verification.service";

@Injectable()
export class OccupantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly tokenVerification?: TokenVerificationService,
    @Optional() private readonly authorizationService?: AuthorizationService
  ) {}

  async listOccupants(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const canManageOccupants = ctx.permissions.includes(PERMISSIONS.OCCUPANT_MANAGE);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.propertyOccupancy.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(!canManageOccupants
            ? ctx.allowedUnitIds !== null
              ? unitScopeWhere(ctx)
              : { userId: ctx.userId }
            : {}),
        },
        include: {
          property: { select: { id: true, name: true, code: true } },
          unit: {
            select: {
              id: true,
              unitNumber: true,
              unitType: true,
              floor: { select: { label: true, building: { select: { name: true } } } },
            },
          },
          user: {
            select: {
              id: true,
              email: true,
              phone: true,
              profile: { select: { fullName: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async getMyUnits(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.propertyOccupancy.findMany({
        where: { tenantId, userId: ctx.userId, isActive: true },
        include: {
          property: { select: { id: true, name: true, code: true, category: true, city: true } },
          unit: {
            include: {
              floor: { include: { building: true } },
              occupancies: {
                where: { isActive: true },
                include: {
                  user: {
                    select: { id: true, email: true, profile: { select: { fullName: true } } },
                  },
                },
              },
            },
          },
        },
      })
    );
  }

  async createOccupant(ctx: ServerAuthContext, input: CreateOccupantInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);
    const email = normalizeEmail(input.email);
    const phoneNormalized = input.phone ? normalizePhone(input.phone) : null;

    const roleCodeMap: Record<OccupancyRole, string> = {
      OWNER: "PROPERTY_OWNER",
      TENANT: "TENANT",
      RESIDENT: "RESIDENT",
      FAMILY_MEMBER: "FAMILY_MEMBER",
      OFFICE_EMPLOYEE: "OFFICE_EMPLOYEE",
    };

    const tempPasswordHash = await hashPassword(crypto.randomBytes(24).toString("hex"));

    const result = await this.prisma.withTenant(tenantId, async (tx) => {
      const unit = await tx.unit.findFirst({
        where: { id: input.unitId, tenantId, floor: { building: { propertyId: input.propertyId } } },
      });
      if (!unit) {
        throw new NotFoundException({
          code: "UNIT_NOT_FOUND",
          message: "Unit not found in the specified property",
        });
      }

      let createdNewUser = false;
      let user = await tx.user.findUnique({ where: { email } });
      if (!user) {
        user = await tx.user.create({
          data: {
            email,
            emailNormalized: email,
            phone: input.phone,
            phoneNormalized,
            passwordHash: tempPasswordHash,
            status: UserStatus.PENDING_ACTIVATION,
            profile: {
              create: { fullName: input.fullName, preferredLocale: "en-IN", timezone: "Asia/Kolkata" },
            },
          },
        });
        createdNewUser = true;
      }

      await tx.organisationMember.upsert({
        where: { tenantId_userId: { tenantId, userId: user.id } },
        update: {},
        create: { tenantId, userId: user.id, memberType: "OCCUPANT", createdBy: ctx.userId },
      });

      const targetRoleCode = roleCodeMap[input.occupancyRole as OccupancyRole];
      const role =
        (await tx.role.findFirst({ where: { tenantId: null, code: targetRoleCode } })) ??
        (targetRoleCode === "TENANT"
          ? await tx.role.findFirst({ where: { tenantId: null, code: "RESIDENT" } })
          : null);
      if (role) {
        const assignment = await tx.userRoleAssignment.upsert({
          where: { tenantId_userId_roleId: { tenantId, userId: user.id, roleId: role.id } },
          update: { isActive: true, revokedAt: null },
          create: { tenantId, userId: user.id, roleId: role.id, assignedBy: ctx.userId },
        });
        const scopeType =
          input.occupancyRole === "OFFICE_EMPLOYEE"
            ? ScopeType.SELF
            : ScopeType.UNIT;
        const scopeEntityId =
          scopeType === ScopeType.UNIT ? input.unitId : null;
        const existingScope = await tx.accessScope.findFirst({
          where: { assignmentId: assignment.id, scopeType, scopeEntityId },
        });
        if (!existingScope) {
          await tx.accessScope.create({
            data: {
              tenantId,
              assignmentId: assignment.id,
              scopeType,
              scopeEntityId,
            },
          });
        }
      }

      const existingOcc = await tx.propertyOccupancy.findFirst({
        where: { tenantId, unitId: input.unitId, userId: user.id, isActive: true },
      });
      if (existingOcc) {
        throw new ConflictException({
          code: "OCCUPANCY_EXISTS",
          message: "User is already an active occupant of this unit",
        });
      }

      const defaultDelegation =
        input.occupancyRole === "OWNER"
          ? { canViewDues: true, canPayMaintenance: true, canApproveVisitors: true }
          : input.delegatedPermissions ?? {
              canViewDues: false,
              canPayMaintenance: false,
              canApproveVisitors: true,
            };

      const created = await tx.propertyOccupancy.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId,
          userId: user.id,
          occupancyRole: input.occupancyRole as OccupancyRole,
          moveInDate: input.moveInDate ? new Date(input.moveInDate) : new Date(),
          delegatedPermissions: defaultDelegation as Prisma.InputJsonValue,
        },
        include: {
          user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          unit: { select: { id: true, unitNumber: true } },
        },
      });

      if (input.occupancyRole === "OWNER" || input.occupancyRole === "TENANT") {
        await tx.unit.update({
          where: { id: input.unitId },
          data: {
            occupancyStatus:
              input.occupancyRole === "OWNER"
                ? OccupancyStatus.OWNER_OCCUPIED
                : OccupancyStatus.TENANT_OCCUPIED,
          },
        });
      }

      return { created, user, createdNewUser };
    });

    await this.authorizationService?.invalidateUserAccess(result.user.id, tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "OCCUPANT_MOVED_IN",
      entityType: "PropertyOccupancy",
      entityId: result.created.id,
      metadata: { unitId: input.unitId, role: input.occupancyRole },
    });

    if (
      (result.createdNewUser ||
        result.user.status === UserStatus.PENDING_ACTIVATION ||
        result.user.status === UserStatus.INVITED) &&
      this.tokenVerification
    ) {
      const activation = await this.tokenVerification.issueActivationForUser({
        userId: result.user.id,
        email: result.user.email,
        tenantId,
        createdBy: ctx.userId,
      });
      return {
        ...result.created,
        activationStatus: "PENDING_ACTIVATION",
        deliveryStatus: activation.deliveryStatus,
        ...(activation.devPreviewToken ? { devActivationToken: activation.devPreviewToken } : {}),
      };
    }

    return result.created;
  }

  async updateDelegatedPermissions(
    ctx: ServerAuthContext,
    occupancyId: string,
    delegatedPermissions: { canViewDues: boolean; canPayMaintenance: boolean; canApproveVisitors: boolean }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const target = await tx.propertyOccupancy.findFirst({
        where: { id: occupancyId, tenantId, isActive: true },
      });
      if (!target) {
        throw new NotFoundException({ code: "OCCUPANCY_NOT_FOUND", message: "Occupancy record not found" });
      }
      assertPropertyAccess(ctx, target.propertyId);

      // If caller is not manager/admin, ensure caller is the OWNER of the same unit
      const isAdmin = ctx.roles.some((r) => ["ORG_OWNER", "PROPERTY_MANAGER", "SOCIETY_ADMIN"].includes(r));
      if (!isAdmin) {
        const ownerOcc = await tx.propertyOccupancy.findFirst({
          where: { tenantId, unitId: target.unitId, userId: ctx.userId, occupancyRole: "OWNER", isActive: true },
        });
        if (!ownerOcc) {
          throw new ForbiddenException({
            code: "OWNER_REQUIRED",
            message: "Only the unit owner or property administrator can change household permissions",
          });
        }
      }

      return tx.propertyOccupancy.update({
        where: { id: occupancyId },
        data: { delegatedPermissions: delegatedPermissions as Prisma.InputJsonValue },
      });
    });
  }
}
