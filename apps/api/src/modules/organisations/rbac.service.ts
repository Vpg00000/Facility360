import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { RoleTier, ScopeType } from "@facility360/database";
import {
  PERMISSION_CATALOGUE,
  PERMISSIONS,
  groupPermissionsByModule,
} from "@facility360/permissions";
import {
  CloneRoleInput,
  CreateDelegationInput,
  EvaluateAccessInput,
  RevokeRoleAssignmentInput,
  UpdateAssignmentScopesInput,
  UpdateCustomRoleInput,
  UpsertApprovalRuleInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { AuthorizationService } from "../auth/authorization.service";

@Injectable()
export class RbacService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly authorizationService: AuthorizationService
  ) {}

  async listPermissionCatalogue(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const dbPerms = await this.prisma.withTenant(tenantId, (tx) =>
      tx.permission.findMany({
        where: { isTenantAssignable: true, isActive: true },
        orderBy: [{ domain: "asc" }, { resource: "asc" }, { action: "asc" }],
      })
    );
    return {
      permissions: dbPerms.length > 0 ? dbPerms : PERMISSION_CATALOGUE.filter((p) => p.isTenantAssignable),
      groupedByModule: groupPermissionsByModule(false),
    };
  }

  async getRoleDetail(ctx: ServerAuthContext, roleId: string) {
    const tenantId = requireTenantId(ctx);
    const role = await this.prisma.withTenant(tenantId, (tx) =>
      tx.role.findFirst({
        where: {
          id: roleId,
          tier: { not: RoleTier.PLATFORM },
          OR: [{ tenantId: null }, { tenantId }],
        },
        include: {
          rolePermissions: { include: { permission: true } },
          assignments: {
            where: { tenantId, isActive: true, revokedAt: null },
            include: {
              user: {
                select: {
                  id: true,
                  email: true,
                  profile: { select: { fullName: true } },
                },
              },
              scopes: true,
            },
          },
        },
      })
    );
    if (!role) throw new NotFoundException("Role not found");

    const history = await this.prisma.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({
        where: { tenantId, entityType: "Role", entityId: roleId },
        orderBy: { createdAt: "desc" },
        take: 25,
      })
    );

    return { ...role, history };
  }

  async updateCustomRole(
    ctx: ServerAuthContext,
    roleId: string,
    input: UpdateCustomRoleInput
  ) {
    const tenantId = requireTenantId(ctx);

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.role.findFirst({
        where: { id: roleId, OR: [{ tenantId }, { tenantId: null }] },
      });
      if (!existing) throw new NotFoundException("Role not found");
      if (existing.isSystem || existing.tenantId !== tenantId) {
        throw new ForbiddenException({
          code: "SYSTEM_ROLE_IMMUTABLE",
          message: "System-defined and cross-tenant roles cannot be modified directly. Clone into a custom role instead.",
        });
      }

      if (input.permissionCodes) {
        const validPerms = await tx.permission.findMany({
          where: {
            code: { in: input.permissionCodes },
            domain: { not: "platform" },
            isTenantAssignable: true,
            isActive: true,
          },
        });
        if (validPerms.length === 0) {
          throw new BadRequestException("At least one valid non-platform permission is required");
        }

        await this.authorizationService.assertCallerCanDelegateRoleOrPermissions(ctx, {
          permissionCodes: validPerms.map((p) => p.code),
        });

        await tx.rolePermission.deleteMany({ where: { roleId: existing.id } });
        await tx.rolePermission.createMany({
          data: validPerms.map((p) => ({
            roleId: existing.id,
            permissionId: p.id,
          })),
        });
      }

      return tx.role.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.tier !== undefined ? { tier: input.tier as RoleTier } : {}),
          ...(input.defaultScopeType !== undefined
            ? { defaultScopeType: input.defaultScopeType as ScopeType | null }
            : {}),
          ...(input.requiresMfa !== undefined ? { requiresMfa: input.requiresMfa } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedBy: ctx.userId,
        },
        include: {
          rolePermissions: { include: { permission: true } },
        },
      });
    });

    await this.authorizationService.invalidateTenantAccess(tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CUSTOM_ROLE_UPDATED",
      entityType: "Role",
      entityId: updated.id,
      metadata: {
        name: updated.name,
        isActive: updated.isActive,
        permissionCount: updated.rolePermissions.length,
      },
    });

    return updated;
  }

  async cloneRole(ctx: ServerAuthContext, sourceRoleId: string, input: CloneRoleInput) {
    const tenantId = requireTenantId(ctx);
    if (input.code.startsWith("PLATFORM_")) {
      throw new ForbiddenException({
        code: "RESERVED_PLATFORM_PREFIX",
        message: "Organisation custom roles cannot use the PLATFORM_ prefix",
      });
    }

    const cloned = await this.prisma.withTenant(tenantId, async (tx) => {
      const source = await tx.role.findFirst({
        where: {
          id: sourceRoleId,
          tier: { not: RoleTier.PLATFORM },
          OR: [{ tenantId: null }, { tenantId }],
        },
        include: { rolePermissions: { include: { permission: true } } },
      });
      if (!source) throw new NotFoundException("Source role not found");

      const duplicate = await tx.role.findFirst({
        where: { code: input.code, OR: [{ tenantId }, { tenantId: null }] },
      });
      if (duplicate) {
        throw new ConflictException({
          code: "ROLE_CODE_EXISTS",
          message: `Role code ${input.code} already exists`,
        });
      }

      const tenantPerms = source.rolePermissions
        .map((rp) => rp.permission)
        .filter((p) => p.isTenantAssignable && p.domain !== "platform");

      await this.authorizationService.assertCallerCanDelegateRoleOrPermissions(ctx, {
        permissionCodes: tenantPerms.map((p) => p.code),
      });

      const created = await tx.role.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          description: input.description ?? `Cloned from ${source.name}`,
          tier: source.tier,
          defaultScopeType: source.defaultScopeType,
          requiresMfa: source.requiresMfa,
          isSystem: false,
          isActive: true,
          createdBy: ctx.userId,
          updatedBy: ctx.userId,
        },
      });

      if (tenantPerms.length > 0) {
        await tx.rolePermission.createMany({
          data: tenantPerms.map((p) => ({
            roleId: created.id,
            permissionId: p.id,
          })),
        });
      }

      return tx.role.findUnique({
        where: { id: created.id },
        include: { rolePermissions: { include: { permission: true } } },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CUSTOM_ROLE_CLONED",
      entityType: "Role",
      entityId: cloned!.id,
      metadata: { sourceRoleId, code: input.code },
    });

    return cloned;
  }

  async deactivateCustomRole(ctx: ServerAuthContext, roleId: string) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.role.findFirst({
        where: { id: roleId, OR: [{ tenantId }, { tenantId: null }] },
      });
      if (!existing) throw new NotFoundException("Role not found");
      if (existing.isSystem || existing.tenantId !== tenantId) {
        throw new ForbiddenException({
          code: "SYSTEM_ROLE_IMMUTABLE",
          message: "System-defined roles cannot be deleted or deactivated",
        });
      }

      await tx.userRoleAssignment.updateMany({
        where: { tenantId, roleId: existing.id, revokedAt: null },
        data: {
          isActive: false,
          revokedAt: new Date(),
          revokedBy: ctx.userId,
          revocationReason: "Custom role deactivated",
        },
      });

      return tx.role.update({
        where: { id: existing.id },
        data: { isActive: false, updatedBy: ctx.userId },
      });
    });

    await this.authorizationService.invalidateTenantAccess(tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CUSTOM_ROLE_DEACTIVATED",
      entityType: "Role",
      entityId: updated.id,
      metadata: { code: updated.code },
    });

    return { deactivated: true, id: updated.id };
  }

  async getMemberAccessOverview(ctx: ServerAuthContext, memberId: string) {
    const tenantId = requireTenantId(ctx);
    const member = await this.prisma.withTenant(tenantId, (tx) =>
      tx.organisationMember.findFirst({
        where: { id: memberId, tenantId },
        select: { userId: true },
      })
    );
    if (!member) throw new NotFoundException("Member not found in this organisation");
    return this.authorizationService.getUserAccessOverview(ctx, member.userId);
  }

  async updateAssignmentScopes(
    ctx: ServerAuthContext,
    memberId: string,
    assignmentId: string,
    input: UpdateAssignmentScopesInput
  ) {
    const tenantId = requireTenantId(ctx);

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const member = await tx.organisationMember.findFirst({
        where: { id: memberId, tenantId },
        select: { userId: true },
      });
      if (!member) throw new NotFoundException("Member not found");

      const assignment = await tx.userRoleAssignment.findFirst({
        where: { id: assignmentId, tenantId, userId: member.userId },
        include: {
          role: { include: { rolePermissions: { include: { permission: true } } } },
        },
      });
      if (!assignment) throw new NotFoundException("Role assignment not found");

      for (const s of input.scopes) {
        const entityOptional =
          s.scopeType === ScopeType.ORGANISATION ||
          s.scopeType === ScopeType.SELF ||
          s.scopeType === ScopeType.ASSIGNED_RESOURCE;
        const entityId = s.scopeType === ScopeType.ORGANISATION ? tenantId : s.scopeEntityId ?? null;
        if (!entityOptional && !entityId) {
          throw new BadRequestException(`scopeEntityId is required for ${s.scopeType}`);
        }
        await this.authorizationService.assertCallerCanDelegateRoleOrPermissions(ctx, {
          roleCode: assignment.role.code,
          permissionCodes: assignment.role.rolePermissions.map((rp) => rp.permission.code),
          scopeType: s.scopeType as ScopeType,
          scopeEntityId: entityId,
        });
      }

      await tx.accessScope.deleteMany({ where: { assignmentId: assignment.id, tenantId } });
      await tx.accessScope.createMany({
        data: input.scopes.map((s) => ({
          tenantId,
          assignmentId: assignment.id,
          scopeType: s.scopeType as ScopeType,
          scopeEntityId: s.scopeType === ScopeType.ORGANISATION ? tenantId : s.scopeEntityId ?? null,
        })),
      });

      const validFrom = input.validFrom ? new Date(input.validFrom) : null;
      const validUntil = input.validUntil ? new Date(input.validUntil) : null;
      if (validFrom && validUntil && validUntil <= validFrom) {
        throw new BadRequestException("validUntil must be after validFrom");
      }

      return tx.userRoleAssignment.update({
        where: { id: assignment.id },
        data: {
          ...(input.validFrom !== undefined ? { validFrom } : {}),
          ...(input.validUntil !== undefined ? { validUntil } : {}),
          ...(input.approvalLimitInr !== undefined
            ? { approvalLimitInr: input.approvalLimitInr }
            : {}),
        },
        include: { scopes: true, role: true },
      });
    });

    await this.authorizationService.invalidateUserAccess(updated.userId, tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ROLE_ASSIGNMENT_SCOPES_UPDATED",
      entityType: "UserRoleAssignment",
      entityId: updated.id,
      metadata: { scopeCount: input.scopes.length },
    });

    return updated;
  }

  async revokeMemberRole(
    ctx: ServerAuthContext,
    memberId: string,
    assignmentId: string,
    input: RevokeRoleAssignmentInput
  ) {
    const tenantId = requireTenantId(ctx);

    const revoked = await this.prisma.withTenant(tenantId, async (tx) => {
      const member = await tx.organisationMember.findFirst({
        where: { id: memberId, tenantId },
        select: { userId: true },
      });
      if (!member) throw new NotFoundException("Member not found");

      const assignment = await tx.userRoleAssignment.findFirst({
        where: { id: assignmentId, tenantId, userId: member.userId },
        include: { role: true },
      });
      if (!assignment) throw new NotFoundException("Role assignment not found");

      if (assignment.role.code === "ORG_OWNER") {
        if (!ctx.roles.includes("ORG_OWNER")) {
          throw new ForbiddenException("Only an Organisation Owner can revoke an ORG_OWNER assignment");
        }
        const activeOwners = await tx.userRoleAssignment.count({
          where: {
            tenantId,
            roleId: assignment.roleId,
            isActive: true,
            revokedAt: null,
          },
        });
        if (activeOwners <= 1) {
          throw new BadRequestException({
            code: "LAST_ORG_OWNER",
            message: "Cannot revoke the last remaining ORG_OWNER assignment",
          });
        }
      }

      return tx.userRoleAssignment.update({
        where: { id: assignment.id },
        data: {
          isActive: false,
          revokedAt: new Date(),
          revokedBy: ctx.userId,
          revocationReason: input.reason ?? "Revoked by administrator",
        },
      });
    });

    await this.authorizationService.invalidateUserAccess(revoked.userId, tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "MEMBER_ROLE_REVOKED",
      entityType: "UserRoleAssignment",
      entityId: revoked.id,
      metadata: { targetUserId: revoked.userId, reason: input.reason },
    });

    return { revoked: true, id: revoked.id };
  }

  async listDelegations(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const canManage =
      ctx.permissions.includes(PERMISSIONS.DELEGATION_MANAGE) ||
      ctx.permissions.includes(PERMISSIONS.ORG_MEMBERS_MANAGE);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.permissionDelegation.findMany({
        where: {
          tenantId,
          ...(canManage
            ? {}
            : { OR: [{ delegatorUserId: ctx.userId }, { delegateUserId: ctx.userId }] }),
        },
        include: {
          delegatorUser: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          delegateUser: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          role: { select: { id: true, code: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createDelegation(ctx: ServerAuthContext, input: CreateDelegationInput) {
    const tenantId = requireTenantId(ctx);
    if (input.delegateUserId === ctx.userId) {
      throw new ForbiddenException({
        code: "SELF_DELEGATION_FORBIDDEN",
        message: "Users cannot delegate permissions to themselves",
      });
    }

    const startsAt = input.startsAt ? new Date(input.startsAt) : new Date();
    const endsAt = new Date(input.endsAt);
    if (endsAt <= startsAt) {
      throw new BadRequestException("Delegation endsAt must be after startsAt");
    }

    await this.authorizationService.assertCallerCanDelegateRoleOrPermissions(ctx, {
      permissionCodes: input.permissionCodes,
      scopeType: input.scopeType as ScopeType,
      scopeEntityId: input.scopeEntityId ?? null,
    });

    const delegation = await this.prisma.withTenant(tenantId, async (tx) => {
      const targetMember = await tx.organisationMember.findFirst({
        where: { tenantId, userId: input.delegateUserId, status: "ACTIVE" },
      });
      if (!targetMember) {
        throw new BadRequestException("Delegate user must be an active member of this organisation");
      }

      if (input.roleId) {
        const r = await tx.role.findFirst({
          where: { id: input.roleId, OR: [{ tenantId }, { tenantId: null }], isActive: true },
        });
        if (!r || r.tier === RoleTier.PLATFORM) {
          throw new BadRequestException("Invalid role for tenant delegation");
        }
      }

      const validPerms = await tx.permission.findMany({
        where: {
          code: { in: input.permissionCodes },
          isTenantAssignable: true,
          domain: { not: "platform" },
          isActive: true,
        },
      });
      if (validPerms.length === 0) {
        throw new BadRequestException("At least one valid delegatable permission is required");
      }

      return tx.permissionDelegation.create({
        data: {
          tenantId,
          delegatorUserId: ctx.userId,
          delegateUserId: input.delegateUserId,
          roleId: input.roleId ?? null,
          permissionCodes: validPerms.map((p) => p.code),
          scopeType: input.scopeType as ScopeType,
          scopeEntityId:
            input.scopeType === ScopeType.ORGANISATION ? tenantId : input.scopeEntityId ?? null,
          reason: input.reason,
          startsAt,
          endsAt,
          approvedBy: ctx.userId,
        },
        include: {
          delegateUser: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
      });
    });

    await this.authorizationService.invalidateUserAccess(input.delegateUserId, tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PERMISSION_DELEGATED",
      entityType: "PermissionDelegation",
      entityId: delegation.id,
      metadata: {
        delegateUserId: input.delegateUserId,
        permissionCodes: delegation.permissionCodes,
        endsAt: delegation.endsAt.toISOString(),
      },
    });

    return delegation;
  }

  async revokeDelegation(ctx: ServerAuthContext, delegationId: string) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.permissionDelegation.findFirst({
        where: { id: delegationId, tenantId },
      });
      if (!existing) throw new NotFoundException("Delegation not found");

      const canManage =
        ctx.permissions.includes(PERMISSIONS.DELEGATION_MANAGE) ||
        ctx.permissions.includes(PERMISSIONS.ORG_MEMBERS_MANAGE);
      if (!canManage && existing.delegatorUserId !== ctx.userId) {
        throw new ForbiddenException("Only the delegator or an authorised administrator can revoke this delegation");
      }

      return tx.permissionDelegation.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), revokedBy: ctx.userId },
      });
    });

    await this.authorizationService.invalidateUserAccess(updated.delegateUserId, tenantId);

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PERMISSION_DELEGATION_REVOKED",
      entityType: "PermissionDelegation",
      entityId: updated.id,
      metadata: { delegateUserId: updated.delegateUserId },
    });

    return { revoked: true, id: updated.id };
  }

  async listApprovalRules(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const rules = await this.prisma.withTenant(tenantId, (tx) =>
      tx.approvalAuthorityRule.findMany({
        where: { tenantId, isActive: true },
        orderBy: [{ module: "asc" }, { action: "asc" }, { minAmountInr: "asc" }],
      })
    );
    return rules.map((r) => ({
      ...r,
      minAmountInr: Number(r.minAmountInr),
      maxAmountInr: r.maxAmountInr !== null ? Number(r.maxAmountInr) : null,
    }));
  }

  async upsertApprovalRule(ctx: ServerAuthContext, input: UpsertApprovalRuleInput) {
    const tenantId = requireTenantId(ctx);
    if (
      input.maxAmountInr !== undefined &&
      input.maxAmountInr !== null &&
      input.maxAmountInr < input.minAmountInr
    ) {
      throw new BadRequestException("maxAmountInr must be greater than or equal to minAmountInr");
    }

    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const rule = await tx.approvalAuthorityRule.create({
        data: {
          tenantId,
          module: input.module,
          action: input.action,
          minAmountInr: input.minAmountInr,
          maxAmountInr: input.maxAmountInr ?? null,
          requiredRoleCode: input.requiredRoleCode ?? null,
          requiredPermission: input.requiredPermission,
          preventSelfApproval: input.preventSelfApproval,
          requireSecondApprover: input.requireSecondApprover,
          scopeType: input.scopeType as ScopeType,
          isActive: input.isActive,
          createdBy: ctx.userId,
        },
      });
      return rule;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "APPROVAL_RULE_CREATED",
      entityType: "ApprovalAuthorityRule",
      entityId: created.id,
      metadata: {
        module: created.module,
        action: created.action,
        minAmountInr: Number(created.minAmountInr),
        maxAmountInr: created.maxAmountInr !== null ? Number(created.maxAmountInr) : null,
      },
    });

    return {
      ...created,
      minAmountInr: Number(created.minAmountInr),
      maxAmountInr: created.maxAmountInr !== null ? Number(created.maxAmountInr) : null,
    };
  }

  async deleteApprovalRule(ctx: ServerAuthContext, ruleId: string) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.approvalAuthorityRule.findFirst({
        where: { id: ruleId, tenantId },
      });
      if (!existing) throw new NotFoundException("Approval rule not found");
      return tx.approvalAuthorityRule.update({
        where: { id: existing.id },
        data: { isActive: false },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "APPROVAL_RULE_DISABLED",
      entityType: "ApprovalAuthorityRule",
      entityId: updated.id,
    });

    return { deleted: true, id: updated.id };
  }

  async evaluateAccessDiagnostic(ctx: ServerAuthContext, input: EvaluateAccessInput) {
    requireTenantId(ctx);
    return this.authorizationService.evaluateAccess(ctx, {
      permission: input.permission,
      propertyId: input.propertyId ?? null,
      unitId: input.unitId ?? null,
      departmentId: input.departmentId ?? null,
      resourceOwnerId: input.resourceOwnerId ?? null,
      assignedToId: input.assignedToId ?? null,
      amountInr: input.amountInr ?? null,
      creatorUserId: input.creatorUserId ?? null,
    });
  }
}
