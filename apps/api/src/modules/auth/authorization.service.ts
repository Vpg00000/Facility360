import {
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleDestroy,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { Prisma, ScopeType } from "@facility360/database";
import { isSensitivePermission } from "@facility360/permissions";
import { PrismaService } from "../../common/prisma.service";
import { AuditService } from "../audit/audit.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";

export interface ResolvedAuthSnapshot {
  roles: string[];
  permissions: string[];
  directPermissions: string[];
  allowedPropertyIds: string[] | null;
  allowedBusinessUnitIds: string[] | null;
  allowedDepartmentIds: string[] | null;
  allowedUnitIds: string[] | null;
  allowedBuildingIds: string[] | null;
  allowedFloorIds: string[] | null;
  isSelfScopedOnly: boolean;
  isAssignedResourceOnly: boolean;
  requiresMfa: boolean;
  delegationCount: number;
  maxApprovalLimitInr: number | null;
}

export interface AccessEvaluationRequest {
  permission: string;
  propertyId?: string | null;
  unitId?: string | null;
  departmentId?: string | null;
  resourceOwnerId?: string | null;
  assignedToId?: string | null;
  amountInr?: number | null;
  creatorUserId?: string | null;
  module?: string;
  action?: string;
}

export interface AccessEvaluationResult {
  allowed: boolean;
  decision: "ALLOW" | "DENY";
  reasons: string[];
  matchedRuleId?: string;
  requireSecondApprover?: boolean;
}

const SNAPSHOT_TTL_SECONDS = 120;

@Injectable()
export class AuthorizationService implements OnModuleDestroy {
  private readonly logger = new Logger(AuthorizationService.name);
  private redis: Redis | null = null;
  private redisDisabled = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService
  ) {}

  onModuleDestroy(): void {
    this.redis?.disconnect();
  }

  private getRedis(): Redis | null {
    if (this.redisDisabled) return null;
    if (this.redis) return this.redis;

    const url = this.configService.get<string>("REDIS_URL");
    const host = this.configService.get<string>("REDIS_HOST");
    const port = Number(this.configService.get<string>("REDIS_PORT") ?? 6379);
    if (!url && !host) return null;

    try {
      this.redis = url
        ? new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false })
        : new Redis({ host: host!, port, lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false });
      this.redis.on("error", (err) => {
        this.logger.warn(`Permission cache Redis degraded (${err.message}); failing over to live DB`);
      });
      return this.redis;
    } catch {
      this.redisDisabled = true;
      return null;
    }
  }

  private async getEpochVersions(userId: string, tenantId: string | null): Promise<{ uVer: string; tVer: string }> {
    const client = this.getRedis();
    if (!client) return { uVer: "0", tVer: "0" };
    try {
      if (client.status === "wait") await client.connect();
      const [uVer, tVer] = await Promise.all([
        client.get(`permver:u:${userId}`),
        tenantId ? client.get(`permver:t:${tenantId}`) : Promise.resolve("0"),
      ]);
      return { uVer: uVer ?? "0", tVer: tVer ?? "0" };
    } catch {
      return { uVer: String(Date.now()), tVer: String(Date.now()) };
    }
  }

  async invalidateUserAccess(userId: string, _tenantId?: string | null): Promise<void> {
    const client = this.getRedis();
    if (!client) return;
    try {
      if (client.status === "wait") await client.connect();
      await client.incr(`permver:u:${userId}`);
    } catch {
      // Cache read automatically bypasses Redis when unavailable
    }
  }

  async invalidateTenantAccess(tenantId: string): Promise<void> {
    const client = this.getRedis();
    if (!client) return;
    try {
      if (client.status === "wait") await client.connect();
      await client.incr(`permver:t:${tenantId}`);
    } catch {
      // Fail closed to live DB reads
    }
  }

  async resolveEffectiveAuthorization(
    userId: string,
    tenantId: string | null,
    txOverride?: Prisma.TransactionClient
  ): Promise<ResolvedAuthSnapshot> {
    const client = !txOverride ? this.getRedis() : null;
    let cacheKey: string | null = null;

    if (client) {
      try {
        const { uVer, tVer } = await this.getEpochVersions(userId, tenantId);
        cacheKey = `permctx:${userId}:${tenantId ?? "platform"}:${uVer}:${tVer}`;
        if (client.status === "wait") await client.connect();
        const cached = await client.get(cacheKey);
        if (cached) {
          return JSON.parse(cached) as ResolvedAuthSnapshot;
        }
      } catch {
        cacheKey = null;
      }
    }

    const compute = async (tx: Prisma.TransactionClient): Promise<ResolvedAuthSnapshot> => {
      const now = new Date();
      const assignments = await tx.userRoleAssignment.findMany({
        where: {
          userId,
          tenantId: tenantId ?? null,
          isActive: true,
          revokedAt: null,
          AND: [
            { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
            { OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
          ],
          role: { isActive: true },
        },
        include: {
          role: {
            include: {
              rolePermissions: { include: { permission: true } },
            },
          },
          scopes: true,
        },
      });

      const activeDelegations = tenantId
        ? await tx.permissionDelegation.findMany({
            where: {
              tenantId,
              delegateUserId: userId,
              revokedAt: null,
              startsAt: { lte: now },
              endsAt: { gt: now },
            },
            include: {
              role: {
                include: { rolePermissions: { include: { permission: true } } },
              },
            },
          })
        : [];

      const roleCodes = new Set<string>(assignments.map((a) => a.role.code));
      const directPermissionSet = new Set<string>();
      for (const a of assignments) {
        for (const rp of a.role.rolePermissions) {
          if (rp.permission.isActive) {
            directPermissionSet.add(rp.permission.code);
          }
        }
      }

      const permissionSet = new Set<string>(directPermissionSet);
      for (const d of activeDelegations) {
        for (const code of d.permissionCodes) {
          if (!code.startsWith("platform:")) {
            permissionSet.add(code);
          }
        }
        if (d.role && d.role.isActive) {
          roleCodes.add(d.role.code);
          for (const rp of d.role.rolePermissions) {
            if (!rp.permission.code.startsWith("platform:") && rp.permission.isActive) {
              permissionSet.add(rp.permission.code);
            }
          }
        }
      }

      let allowedPropertyIds: string[] | null = null;
      let allowedBusinessUnitIds: string[] | null = null;
      let allowedDepartmentIds: string[] | null = null;
      let allowedUnitIds: string[] | null = null;
      let allowedBuildingIds: string[] | null = null;
      let allowedFloorIds: string[] | null = null;
      let isSelfScopedOnly = false;
      let isAssignedResourceOnly = false;

      if (tenantId) {
        const allScopes: Array<{ scopeType: ScopeType; scopeEntityId: string | null }> = [
          ...assignments.flatMap((a) => a.scopes.map((s) => ({ scopeType: s.scopeType, scopeEntityId: s.scopeEntityId }))),
          ...activeDelegations.map((d) => ({ scopeType: d.scopeType, scopeEntityId: d.scopeEntityId })),
        ];

        const hasOrgWideScope = allScopes.some(
          (s) => s.scopeType === ScopeType.ORGANISATION || s.scopeType === ScopeType.PLATFORM
        );

        if (!hasOrgWideScope) {
          const propIds = new Set<string>(
            allScopes
              .filter(
                (s) =>
                  (s.scopeType === ScopeType.PROPERTY || s.scopeType === ScopeType.SITE) &&
                  s.scopeEntityId
              )
              .map((s) => s.scopeEntityId as string)
          );

          const buIds = Array.from(
            new Set(
              allScopes
                .filter((s) => s.scopeType === ScopeType.BUSINESS_UNIT && s.scopeEntityId)
                .map((s) => s.scopeEntityId as string)
            )
          );
          if (buIds.length > 0) {
            allowedBusinessUnitIds = buIds;
            const buProps = await tx.property.findMany({
              where: {
                tenantId,
                OR: [{ businessUnitId: { in: buIds } }, { portfolioId: { in: buIds } }],
                deletedAt: null,
              },
              select: { id: true },
            });
            for (const p of buProps) propIds.add(p.id);
          }

          const branchIds = Array.from(
            new Set(
              allScopes
                .filter((s) => s.scopeType === ScopeType.BRANCH && s.scopeEntityId)
                .map((s) => s.scopeEntityId as string)
            )
          );
          if (branchIds.length > 0) {
            const branchProps = await tx.property.findMany({
              where: { tenantId, branchId: { in: branchIds }, deletedAt: null },
              select: { id: true },
            });
            for (const p of branchProps) propIds.add(p.id);
          }

          const portfolioIds = Array.from(
            new Set(
              allScopes
                .filter((s) => s.scopeType === ScopeType.PORTFOLIO && s.scopeEntityId)
                .map((s) => s.scopeEntityId as string)
            )
          );
          if (portfolioIds.length > 0) {
            const pProps = await tx.property.findMany({
              where: { tenantId, portfolioId: { in: portfolioIds }, deletedAt: null },
              select: { id: true },
            });
            for (const p of pProps) propIds.add(p.id);
          }

          const deptIds = Array.from(
            new Set(
              allScopes
                .filter((s) => (s.scopeType === ScopeType.DEPARTMENT || s.scopeType === ScopeType.TEAM) && s.scopeEntityId)
                .map((s) => s.scopeEntityId as string)
            )
          );
          if (deptIds.length > 0) {
            allowedDepartmentIds = deptIds;
            const depts = await tx.officeDepartment.findMany({
              where: { tenantId, id: { in: deptIds } },
              select: { propertyId: true },
            });
            for (const d of depts) propIds.add(d.propertyId);
          }

          const buildingIds = Array.from(
            new Set(
              allScopes
                .filter((s) => (s.scopeType === ScopeType.BUILDING || s.scopeType === ScopeType.BLOCK) && s.scopeEntityId)
                .map((s) => s.scopeEntityId as string)
            )
          );
          if (buildingIds.length > 0) {
            allowedBuildingIds = buildingIds;
            const bldgs = await tx.building.findMany({
              where: { tenantId, id: { in: buildingIds }, deletedAt: null },
              select: { propertyId: true },
            });
            for (const b of bldgs) propIds.add(b.propertyId);
          }

          const floorIds = Array.from(
            new Set(
              allScopes
                .filter((s) => s.scopeType === ScopeType.FLOOR && s.scopeEntityId)
                .map((s) => s.scopeEntityId as string)
            )
          );
          if (floorIds.length > 0) {
            allowedFloorIds = floorIds;
            const floors = await tx.floor.findMany({
              where: { tenantId, id: { in: floorIds }, deletedAt: null },
              select: { building: { select: { id: true, propertyId: true } } },
            });
            for (const f of floors) {
              propIds.add(f.building.propertyId);
            }
          }

          const unitIds = Array.from(
            new Set(
              allScopes
                .filter((s) => s.scopeType === ScopeType.UNIT && s.scopeEntityId)
                .map((s) => s.scopeEntityId as string)
            )
          );
          if (unitIds.length > 0) {
            allowedUnitIds = unitIds;
            const units = await tx.unit.findMany({
              where: { tenantId, id: { in: unitIds }, deletedAt: null },
              select: { floor: { select: { building: { select: { propertyId: true } } } } },
            });
            for (const u of units) propIds.add(u.floor.building.propertyId);
          }

          if (propIds.size === 0 && allScopes.some((s) => s.scopeType === ScopeType.SELF)) {
            isSelfScopedOnly = true;
            const selfOccupancies = await tx.propertyOccupancy.findMany({
              where: { tenantId, userId, isActive: true, moveOutDate: null },
              select: { propertyId: true, unitId: true },
            });
            for (const o of selfOccupancies) propIds.add(o.propertyId);
            if (selfOccupancies.length > 0) {
              allowedUnitIds = Array.from(new Set(selfOccupancies.map((o) => o.unitId)));
            }
          }

          if (allScopes.some((s) => s.scopeType === ScopeType.ASSIGNED_RESOURCE)) {
            isAssignedResourceOnly = true;
            const emp = await tx.employee.findFirst({
              where: { tenantId, userId },
              select: { primaryPropertyId: true },
            });
            if (emp?.primaryPropertyId) propIds.add(emp.primaryPropertyId);
          }

          allowedPropertyIds = Array.from(propIds);
        }
      }

      const limits = assignments
        .map((a) => (a.approvalLimitInr !== null ? Number(a.approvalLimitInr) : null))
        .filter((v): v is number => v !== null);
      const maxApprovalLimitInr = limits.length > 0 ? Math.max(...limits) : null;

      return {
        roles: Array.from(roleCodes),
        permissions: Array.from(permissionSet),
        directPermissions: Array.from(directPermissionSet),
        allowedPropertyIds,
        allowedBusinessUnitIds,
        allowedDepartmentIds,
        allowedUnitIds,
        allowedBuildingIds,
        allowedFloorIds,
        isSelfScopedOnly,
        isAssignedResourceOnly,
        requiresMfa: assignments.some((a) => a.role.requiresMfa),
        delegationCount: activeDelegations.length,
        maxApprovalLimitInr,
      };
    };

    const snapshot = txOverride
      ? await compute(txOverride)
      : await this.prisma.withPlatform((tx) => compute(tx));

    if (client && cacheKey) {
      try {
        await client.set(cacheKey, JSON.stringify(snapshot), "EX", SNAPSHOT_TTL_SECONDS);
      } catch {
        // Safe non-fatal cache miss
      }
    }

    return snapshot;
  }

  canAccessProperty(ctx: ServerAuthContext, propertyId: string): boolean {
    if (ctx.allowedPropertyIds === null) return true;
    return ctx.allowedPropertyIds.includes(propertyId);
  }

  canAccessUnit(ctx: ServerAuthContext, unitId: string): boolean {
    if (ctx.allowedUnitIds === null) return true;
    return ctx.allowedUnitIds.includes(unitId);
  }

  canManageDepartment(ctx: ServerAuthContext, departmentId: string): boolean {
    if (ctx.allowedDepartmentIds === null) return true;
    return ctx.allowedDepartmentIds.includes(departmentId);
  }

  async evaluateAccess(
    ctx: ServerAuthContext,
    req: AccessEvaluationRequest
  ): Promise<AccessEvaluationResult> {
    const reasons: string[] = [];

    if (!ctx.permissions.includes(req.permission)) {
      reasons.push(`Missing required permission: ${req.permission}`);
    }

    if (req.propertyId && !this.canAccessProperty(ctx, req.propertyId)) {
      reasons.push(`Property ${req.propertyId} is outside allowed scope`);
    }

    if (req.unitId && !this.canAccessUnit(ctx, req.unitId)) {
      reasons.push(`Unit ${req.unitId} is outside allowed unit scope`);
    }

    if (req.departmentId && !this.canManageDepartment(ctx, req.departmentId)) {
      reasons.push(`Department ${req.departmentId} is outside allowed department scope`);
    }

    if (
      ctx.isSelfScopedOnly &&
      req.resourceOwnerId &&
      req.resourceOwnerId !== ctx.userId
    ) {
      reasons.push("Self-scoped access forbids accessing another user's resource");
    }

    if (
      ctx.isAssignedResourceOnly &&
      req.assignedToId &&
      req.assignedToId !== ctx.userId
    ) {
      reasons.push("Assigned-resource scope forbids accessing unassigned resource");
    }

    let matchedRuleId: string | undefined;
    let requireSecondApprover = false;

    if (ctx.activeTenantId && req.module && req.action) {
      const ruleCheck = await this.evaluateApprovalRulesOnly(ctx, {
        module: req.module,
        action: req.action,
        amountInr: req.amountInr ?? 0,
        creatorUserId: req.creatorUserId,
      });
      if (!ruleCheck.allowed) {
        reasons.push(...ruleCheck.reasons);
      }
      matchedRuleId = ruleCheck.matchedRuleId;
      requireSecondApprover = ruleCheck.requireSecondApprover ?? false;
    }

    return {
      allowed: reasons.length === 0,
      decision: reasons.length === 0 ? "ALLOW" : "DENY",
      reasons,
      matchedRuleId,
      requireSecondApprover,
    };
  }

  private async evaluateApprovalRulesOnly(
    ctx: ServerAuthContext,
    params: {
      module: string;
      action: string;
      amountInr?: number | null;
      creatorUserId?: string | null;
    }
  ): Promise<AccessEvaluationResult> {
    if (!ctx.activeTenantId) {
      return { allowed: true, decision: "ALLOW", reasons: [] };
    }
    const rules = await this.prisma.withTenant(ctx.activeTenantId, (tx) =>
      tx.approvalAuthorityRule.findMany({
        where: {
          tenantId: ctx.activeTenantId!,
          module: params.module,
          action: params.action,
          isActive: true,
        },
        orderBy: { minAmountInr: "asc" },
      })
    );

    if (rules.length === 0) {
      return { allowed: true, decision: "ALLOW", reasons: [] };
    }

    const amount = Number(params.amountInr ?? 0);
    const matchingRules = rules.filter((r) => {
      const min = Number(r.minAmountInr);
      const max = r.maxAmountInr !== null ? Number(r.maxAmountInr) : null;
      return amount >= min && (max === null || amount <= max);
    });

    if (matchingRules.length === 0) {
      return {
        allowed: false,
        decision: "DENY",
        reasons: [
          `Amount ₹${amount} exceeds all configured approval authority tiers for ${params.module}:${params.action}`,
        ],
      };
    }

    const reasons: string[] = [];
    let matchedId: string | undefined;
    let needsSecond = false;

    for (const rule of matchingRules) {
      matchedId = rule.id;
      if (rule.preventSelfApproval && params.creatorUserId && params.creatorUserId === ctx.userId) {
        reasons.push("Segregation of duties violation: creator cannot approve their own request");
      }
      if (!ctx.permissions.includes(rule.requiredPermission)) {
        reasons.push(`Approval rule requires permission ${rule.requiredPermission}`);
      }
      if (
        rule.requiredRoleCode &&
        !ctx.roles.includes(rule.requiredRoleCode) &&
        !ctx.roles.includes("ORG_OWNER")
      ) {
        reasons.push(`Approval rule requires role ${rule.requiredRoleCode}`);
      }
      if (rule.requireSecondApprover) needsSecond = true;
    }

    return {
      allowed: reasons.length === 0,
      decision: reasons.length === 0 ? "ALLOW" : "DENY",
      reasons,
      matchedRuleId: matchedId,
      requireSecondApprover: needsSecond,
    };
  }

  async checkApprovalAuthority(
    ctx: ServerAuthContext,
    params: {
      module: string;
      action: string;
      amountInr?: number | null;
      creatorUserId?: string | null;
      propertyId?: string | null;
    }
  ): Promise<{ requireSecondApprover: boolean; matchedRuleId?: string }> {
    const res = await this.evaluateApprovalRulesOnly(ctx, params);
    if (!res.allowed) {
      if (ctx.activeTenantId) {
        await this.auditService.record({
          tenantId: ctx.activeTenantId,
          actorId: ctx.userId,
          action: "APPROVAL_AUTHORITY_DENIED",
          entityType: "ApprovalAuthorityRule",
          entityId: res.matchedRuleId ?? ctx.userId,
          metadata: {
            module: params.module,
            action: params.action,
            amountInr: params.amountInr ?? 0,
            reasons: res.reasons,
          },
        });
      }
      const isSod = res.reasons.some((r) => r.includes("Segregation of duties"));
      throw new ForbiddenException({
        code: isSod ? "SEGREGATION_OF_DUTIES_VIOLATION" : "APPROVAL_AUTHORITY_DENIED",
        message: res.reasons.join("; "),
      });
    }

    // Check individual assignment ceiling if configured on active role assignment
    if (ctx.activeTenantId && params.amountInr !== null && params.amountInr !== undefined) {
      const snapshot = await this.resolveEffectiveAuthorization(ctx.userId, ctx.activeTenantId);
      if (
        snapshot.maxApprovalLimitInr !== null &&
        params.amountInr > snapshot.maxApprovalLimitInr &&
        !ctx.roles.includes("ORG_OWNER")
      ) {
        throw new ForbiddenException({
          code: "APPROVAL_LIMIT_EXCEEDED",
          message: `Requested amount ₹${params.amountInr} exceeds your assigned approval limit (₹${snapshot.maxApprovalLimitInr})`,
        });
      }
    }

    return {
      requireSecondApprover: res.requireSecondApprover ?? false,
      matchedRuleId: res.matchedRuleId,
    };
  }

  async assertCan(
    ctx: ServerAuthContext,
    req: AccessEvaluationRequest
  ): Promise<void> {
    const decision = await this.evaluateAccess(ctx, req);
    if (!decision.allowed) {
      if (ctx.activeTenantId && isSensitivePermission(req.permission)) {
        await this.auditService.record({
          tenantId: ctx.activeTenantId,
          actorId: ctx.userId,
          action: "ACCESS_DENIED",
          entityType: "Authorization",
          entityId: req.propertyId ?? req.unitId ?? ctx.userId,
          metadata: { permission: req.permission, reasons: decision.reasons },
        });
      }
      throw new ForbiddenException({
        code: "ACCESS_DENIED",
        message: decision.reasons[0] ?? "You are not authorised for this resource operation",
        details: { reasons: decision.reasons },
      });
    }
  }

  async assertCallerCanDelegateRoleOrPermissions(
    ctx: ServerAuthContext,
    params: {
      roleCode?: string;
      permissionCodes?: string[];
      scopeType?: ScopeType;
      scopeEntityId?: string | null;
    }
  ): Promise<void> {
    const isOwner = ctx.roles.includes("ORG_OWNER");
    if (params.roleCode) {
      if (params.roleCode.startsWith("PLATFORM_")) {
        throw new ForbiddenException({
          code: "PLATFORM_ROLE_DELEGATION_FORBIDDEN",
          message: "Tenant administrators cannot assign or delegate platform roles",
        });
      }
      if (params.roleCode === "ORG_OWNER" && !isOwner) {
        throw new ForbiddenException({
          code: "ORG_OWNER_ESCALATION_BLOCKED",
          message: "Only an existing Organisation Owner can assign or invite another ORG_OWNER",
        });
      }
    }

    if (params.permissionCodes && params.permissionCodes.some((p) => p.startsWith("platform:"))) {
      throw new ForbiddenException({
        code: "PLATFORM_PERMISSION_FORBIDDEN",
        message: "Platform permissions cannot be granted or delegated within a tenant",
      });
    }

    if (!isOwner && params.permissionCodes && params.permissionCodes.length > 0 && ctx.activeTenantId) {
      // Non-owners may only grant/delegate permissions they personally hold via direct role assignments
      const snapshot = await this.resolveEffectiveAuthorization(ctx.userId, ctx.activeTenantId);
      const owned = new Set(snapshot.directPermissions);
      const unauthorized = params.permissionCodes.filter((p) => !owned.has(p));
      if (unauthorized.length > 0) {
        throw new ForbiddenException({
          code: "PRIVILEGE_ESCALATION_BLOCKED",
          message: `Cannot grant or delegate permissions outside your own authority: ${unauthorized.join(", ")}`,
        });
      }
    }

    if (!isOwner && params.scopeType === ScopeType.ORGANISATION && ctx.allowedPropertyIds !== null) {
      throw new ForbiddenException({
        code: "SCOPE_ESCALATION_BLOCKED",
        message: "Property-scoped users cannot assign or delegate organisation-wide scope",
      });
    }

    if (
      params.scopeType === ScopeType.PROPERTY &&
      params.scopeEntityId &&
      !this.canAccessProperty(ctx, params.scopeEntityId)
    ) {
      throw new ForbiddenException({
        code: "SCOPE_ESCALATION_BLOCKED",
        message: "Cannot assign or delegate access to a property outside your scope",
      });
    }
  }

  async getUserAccessOverview(ctx: ServerAuthContext, targetUserId: string) {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException("Active organisation context required");
    }
    const tenantId = ctx.activeTenantId;
    const now = new Date();

    const [member, snapshot, assignments, delegations, recentAudits] = await this.prisma.withTenant(
      tenantId,
      async (tx) =>
        Promise.all([
          tx.organisationMember.findFirst({
            where: { tenantId, userId: targetUserId },
            include: {
              user: {
                select: {
                  id: true,
                  email: true,
                  phone: true,
                  status: true,
                  mfaEnabled: true,
                  emailVerified: true,
                  phoneVerified: true,
                  profile: { select: { fullName: true } },
                },
              },
            },
          }),
          this.resolveEffectiveAuthorization(targetUserId, tenantId, tx),
          tx.userRoleAssignment.findMany({
            where: { tenantId, userId: targetUserId },
            include: {
              role: { select: { id: true, code: true, name: true, tier: true, isSystem: true, requiresMfa: true } },
              scopes: true,
            },
            orderBy: { createdAt: "desc" },
          }),
          tx.permissionDelegation.findMany({
            where: { tenantId, delegateUserId: targetUserId },
            include: {
              delegatorUser: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
              role: { select: { id: true, code: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
          }),
          tx.auditLog.findMany({
            where: {
              tenantId,
              OR: [{ entityId: targetUserId }, { actorId: targetUserId }],
              entityType: {
                in: ["UserRoleAssignment", "PermissionDelegation", "Role", "ApprovalAuthorityRule"],
              },
            },
            orderBy: { createdAt: "desc" },
            take: 20,
          }),
        ])
    );

    if (!member) {
      throw new ForbiddenException("User is not a member of this organisation");
    }

    return {
      member,
      effective: snapshot,
      assignments: assignments.map((a) => ({
        ...a,
        approvalLimitInr: a.approvalLimitInr !== null ? Number(a.approvalLimitInr) : null,
        effectiveStatus:
          a.revokedAt
            ? "REVOKED"
            : !a.isActive
              ? "INACTIVE"
              : a.validUntil && a.validUntil <= now
                ? "EXPIRED"
                : a.validFrom && a.validFrom > now
                  ? "SCHEDULED"
                  : "ACTIVE",
      })),
      delegations: delegations.map((d) => ({
        ...d,
        effectiveStatus: d.revokedAt
          ? "REVOKED"
          : d.endsAt <= now
            ? "EXPIRED"
            : d.startsAt > now
              ? "SCHEDULED"
              : "ACTIVE",
      })),
      recentAudits,
    };
  }
}
