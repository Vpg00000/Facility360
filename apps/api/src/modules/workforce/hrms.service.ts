import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess, requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { AuthorizationService } from "../auth/authorization.service";

const LIFECYCLE_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["PENDING_APPROVAL", "ONBOARDING", "ACTIVE", "CANCELLED"],
  PENDING_APPROVAL: ["ONBOARDING", "ACTIVE", "CANCELLED"],
  ONBOARDING: ["PROBATION", "ACTIVE", "SUSPENDED", "SEPARATED"],
  PROBATION: ["ACTIVE", "CONFIRMED", "SUSPENDED", "NOTICE_PERIOD", "SEPARATED"],
  ACTIVE: ["CONFIRMED", "ON_LEAVE", "SUSPENDED", "NOTICE_PERIOD", "SEPARATED", "RETIRED"],
  CONFIRMED: ["ON_LEAVE", "SUSPENDED", "NOTICE_PERIOD", "SEPARATED", "RETIRED"],
  ON_LEAVE: ["ACTIVE", "CONFIRMED", "SUSPENDED", "NOTICE_PERIOD", "SEPARATED"],
  SUSPENDED: ["ACTIVE", "CONFIRMED", "SEPARATED"],
  NOTICE_PERIOD: ["SEPARATED", "ACTIVE"],
  SEPARATED: [],
  RETIRED: [],
  CANCELLED: [],
};

@Injectable()
export class HrmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly authorizationService?: AuthorizationService
  ) {}

  async listPositions(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.jobPosition.findMany({
        where: { tenantId },
        include: { _count: { select: { employees: true } } },
        orderBy: [{ department: "asc" }, { title: "asc" }],
      })
    );
  }

  async createPosition(
    ctx: ServerAuthContext,
    input: { code: string; title: string; department: string; grade?: string; headcountLimit?: number }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.jobPosition.create({
        data: {
          tenantId,
          code: input.code.trim().toUpperCase(),
          title: input.title.trim(),
          department: input.department.trim(),
          grade: input.grade?.trim() ?? null,
          headcountLimit: Math.max(1, input.headcountLimit ?? 1),
        },
      })
    );
  }

  async updateEmployeeLifecycle(
    ctx: ServerAuthContext,
    employeeId: string,
    input: {
      lifecycleStatus?: string;
      managerId?: string | null;
      jobPositionId?: string | null;
      workforceCategory?: string;
      employmentType?: string;
      providerName?: string | null;
      probationEndDate?: string | null;
      contractEndDate?: string | null;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: employeeId, tenantId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found" });

      if (input.managerId !== undefined && input.managerId !== null) {
        if (input.managerId === employeeId) {
          throw new BadRequestException({ code: "CIRCULAR_MANAGER", message: "Employee cannot be their own manager" });
        }
        const mgr = await tx.employee.findFirst({ where: { id: input.managerId, tenantId } });
        if (!mgr) throw new NotFoundException({ code: "MANAGER_NOT_FOUND", message: "Reporting manager not found" });
        if (mgr.managerId === employeeId) {
          throw new BadRequestException({ code: "CIRCULAR_MANAGER", message: "Circular reporting hierarchy detected" });
        }
      }

      if (input.lifecycleStatus && input.lifecycleStatus !== emp.lifecycleStatus) {
        const allowed = LIFECYCLE_TRANSITIONS[emp.lifecycleStatus] ?? [];
        if (!allowed.includes(input.lifecycleStatus)) {
          throw new BadRequestException({
            code: "INVALID_LIFECYCLE_TRANSITION",
            message: `Cannot transition employee from ${emp.lifecycleStatus} to ${input.lifecycleStatus}`,
          });
        }
      }

      const updated = await tx.employee.update({
        where: { id: employeeId },
        data: {
          ...(input.lifecycleStatus ? { lifecycleStatus: input.lifecycleStatus, status: input.lifecycleStatus } : {}),
          ...(input.managerId !== undefined ? { managerId: input.managerId } : {}),
          ...(input.jobPositionId !== undefined ? { jobPositionId: input.jobPositionId } : {}),
          ...(input.workforceCategory ? { workforceCategory: input.workforceCategory } : {}),
          ...(input.employmentType ? { employmentType: input.employmentType } : {}),
          ...(input.providerName !== undefined ? { providerName: input.providerName } : {}),
          ...(input.probationEndDate !== undefined
            ? { probationEndDate: input.probationEndDate ? new Date(input.probationEndDate) : null }
            : {}),
          ...(input.contractEndDate !== undefined
            ? { contractEndDate: input.contractEndDate ? new Date(input.contractEndDate) : null }
            : {}),
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "EMPLOYEE_LIFECYCLE_UPDATED",
        entityType: "Employee",
        entityId: employeeId,
        metadata: { from: emp.lifecycleStatus, to: updated.lifecycleStatus },
      });

      return updated;
    });
  }

  async offboardEmployee(
    ctx: ServerAuthContext,
    employeeId: string,
    input: { reason: string; separationDate?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const sepDate = input.separationDate ? new Date(input.separationDate) : new Date();

    const result = await this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: employeeId, tenantId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found" });
      if (emp.lifecycleStatus === "SEPARATED") {
        throw new ConflictException({ code: "ALREADY_SEPARATED", message: "Employee is already separated" });
      }

      const updated = await tx.employee.update({
        where: { id: employeeId },
        data: {
          lifecycleStatus: "SEPARATED",
          status: "SEPARATED",
          separationDate: sepDate,
          separationReason: input.reason,
        },
      });

      await tx.workforceDeployment.updateMany({
        where: { tenantId, employeeId, status: { in: ["ACTIVE", "SCHEDULED"] } },
        data: { status: "ENDED", endDate: sepDate },
      });

      // Revoke org-specific role assignments for this tenant only (preserve user & other orgs)
      await tx.userRoleAssignment.updateMany({
        where: { tenantId, userId: emp.userId, isActive: true },
        data: { isActive: false, revokedAt: new Date() },
      });

      return updated;
    });

    await this.authorizationService?.invalidateUserAccess(result.userId, tenantId);
    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "EMPLOYEE_OFFBOARDED",
      entityType: "Employee",
      entityId: employeeId,
      metadata: { reason: input.reason, separationDate: sepDate.toISOString() },
    });

    return result;
  }

  async listDeployments(ctx: ServerAuthContext, employeeId?: string, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workforceDeployment.findMany({
        where: {
          tenantId,
          ...(employeeId ? { employeeId } : {}),
          ...(propertyId
            ? { propertyId }
            : ctx.allowedPropertyIds !== null
              ? { propertyId: { in: ctx.allowedPropertyIds } }
              : {}),
        },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              workforceCategory: true,
              user: { select: { profile: { select: { fullName: true } } } },
            },
          },
        },
        orderBy: { startDate: "desc" },
      })
    );
  }

  async createDeployment(
    ctx: ServerAuthContext,
    input: {
      employeeId: string;
      propertyId: string;
      department?: string;
      roleLabel?: string;
      startDate: string;
      endDate?: string;
      isPrimary?: boolean;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);
    const startDate = new Date(input.startDate);
    const endDate = input.endDate ? new Date(input.endDate) : null;
    if (endDate && endDate < startDate) {
      throw new BadRequestException({ code: "INVALID_DATE_RANGE", message: "endDate cannot precede startDate" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: input.employeeId, tenantId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found" });
      if (emp.lifecycleStatus === "SEPARATED" || emp.lifecycleStatus === "SUSPENDED") {
        throw new ConflictException({
          code: "EMPLOYEE_NOT_DEPLOYABLE",
          message: `Cannot deploy employee in lifecycle status ${emp.lifecycleStatus}`,
        });
      }

      const prop = await tx.property.findFirst({ where: { id: input.propertyId, tenantId, deletedAt: null } });
      if (!prop) throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found in tenant" });

      if (input.isPrimary) {
        const overlappingPrimary = await tx.workforceDeployment.findFirst({
          where: {
            tenantId,
            employeeId: input.employeeId,
            isPrimary: true,
            status: "ACTIVE",
            OR: [{ endDate: null }, { endDate: { gt: startDate } }],
          },
        });
        if (overlappingPrimary) {
          throw new ConflictException({
            code: "PRIMARY_DEPLOYMENT_CONFLICT",
            message: "Employee already has an active primary deployment overlapping this period",
          });
        }
      }

      return tx.workforceDeployment.create({
        data: {
          tenantId,
          employeeId: input.employeeId,
          propertyId: input.propertyId,
          department: input.department ?? emp.department,
          roleLabel: input.roleLabel ?? emp.designation,
          startDate,
          endDate,
          status: "ACTIVE",
          isPrimary: Boolean(input.isPrimary),
        },
      });
    });
  }

  async endDeployment(ctx: ServerAuthContext, deploymentId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dep = await tx.workforceDeployment.findFirst({ where: { id: deploymentId, tenantId } });
      if (!dep) throw new NotFoundException({ code: "DEPLOYMENT_NOT_FOUND", message: "Deployment not found" });
      assertPropertyAccess(ctx, dep.propertyId);
      return tx.workforceDeployment.update({
        where: { id: deploymentId },
        data: { status: "ENDED", endDate: new Date() },
      });
    });
  }

  async listDocuments(ctx: ServerAuthContext, employeeId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: employeeId, tenantId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found" });
      const isHr = hasAnyPermission(ctx.permissions, [PERMISSIONS.WORKFORCE_MANAGE, PERMISSIONS.EMPLOYEE_SALARY_READ]);
      if (!isHr && emp.userId !== ctx.userId) {
        throw new ForbiddenException({ code: "HR_DOCUMENT_FORBIDDEN", message: "Restricted employee documents" });
      }
      return tx.employeeDocument.findMany({ where: { tenantId, employeeId }, orderBy: { createdAt: "desc" } });
    });
  }

  async createDocument(
    ctx: ServerAuthContext,
    employeeId: string,
    input: { category: string; title: string; referenceNumber?: string; issueDate?: string; expiryDate?: string; storageKey?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: employeeId, tenantId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found" });
      return tx.employeeDocument.create({
        data: {
          tenantId,
          employeeId,
          category: input.category,
          title: input.title,
          referenceNumber: input.referenceNumber ?? null,
          issueDate: input.issueDate ? new Date(input.issueDate) : null,
          expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
          storageKey: input.storageKey ?? null,
          verificationStatus: "PENDING",
          uploadedById: ctx.userId,
        },
      });
    });
  }

  async verifyDocument(ctx: ServerAuthContext, documentId: string, status: "VERIFIED" | "REJECTED") {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.employeeDocument.findFirst({ where: { id: documentId, tenantId } });
      if (!doc) throw new NotFoundException({ code: "DOCUMENT_NOT_FOUND", message: "Employee document not found" });
      return tx.employeeDocument.update({ where: { id: documentId }, data: { verificationStatus: status } });
    });
  }

  async listSkills(ctx: ServerAuthContext, employeeId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeSkill.findMany({ where: { tenantId, employeeId }, orderBy: { skillName: "asc" } })
    );
  }

  async createSkill(
    ctx: ServerAuthContext,
    employeeId: string,
    input: { skillName: string; category: string; level?: string; certifiedAt?: string; expiresAt?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeSkill.create({
        data: {
          tenantId,
          employeeId,
          skillName: input.skillName,
          category: input.category,
          level: input.level ?? "INTERMEDIATE",
          certifiedAt: input.certifiedAt ? new Date(input.certifiedAt) : null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        },
      })
    );
  }

  async listTrainings(ctx: ServerAuthContext, employeeId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeTraining.findMany({ where: { tenantId, employeeId }, orderBy: { trainingDate: "desc" } })
    );
  }

  async createTraining(
    ctx: ServerAuthContext,
    employeeId: string,
    input: { programmeName: string; provider?: string; trainingDate: string; durationHours?: number; result?: string; certificateRef?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.employeeTraining.create({
        data: {
          tenantId,
          employeeId,
          programmeName: input.programmeName,
          provider: input.provider ?? null,
          trainingDate: new Date(input.trainingDate),
          durationHours: input.durationHours ?? 1,
          result: input.result ?? "COMPLETED",
          certificateRef: input.certificateRef ?? null,
        },
      })
    );
  }

  async getHrSummary(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const employees = await tx.employee.findMany({
        where: { tenantId },
        select: { workforceCategory: true, lifecycleStatus: true },
      });
      const byCategory: Record<string, number> = {};
      const byStatus: Record<string, number> = {};
      for (const e of employees) {
        byCategory[e.workforceCategory] = (byCategory[e.workforceCategory] ?? 0) + 1;
        byStatus[e.lifecycleStatus] = (byStatus[e.lifecycleStatus] ?? 0) + 1;
      }
      const activeDeployments = await tx.workforceDeployment.count({ where: { tenantId, status: "ACTIVE" } });
      return { total: employees.length, byCategory, byStatus, activeDeployments };
    });
  }

  async listPerformanceReviews(ctx: ServerAuthContext, employeeId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: employeeId, tenantId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found" });
      const isHr = hasAnyPermission(ctx.permissions, [PERMISSIONS.WORKFORCE_MANAGE, PERMISSIONS.EMPLOYEE_SALARY_READ]);
      if (!isHr && emp.userId !== ctx.userId) {
        throw new ForbiddenException({ code: "REVIEW_FORBIDDEN", message: "Confidential performance reviews restricted" });
      }
      return tx.employeePerformanceReview.findMany({
        where: { tenantId, employeeId },
        orderBy: { periodEnd: "desc" },
      });
    });
  }

  async createPerformanceReview(
    ctx: ServerAuthContext,
    employeeId: string,
    input: { cycleName: string; periodStart: string; periodEnd: string; rating?: number; summary?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: employeeId, tenantId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found" });
      return tx.employeePerformanceReview.create({
        data: {
          tenantId,
          employeeId,
          reviewerId: ctx.userId,
          cycleName: input.cycleName,
          periodStart: new Date(input.periodStart),
          periodEnd: new Date(input.periodEnd),
          rating: input.rating ?? null,
          summary: input.summary ?? null,
          status: "PUBLISHED",
        },
      });
    });
  }

  async acknowledgeReview(ctx: ServerAuthContext, reviewId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const review = await tx.employeePerformanceReview.findFirst({
        where: { id: reviewId, tenantId },
        include: { employee: true },
      });
      if (!review) throw new NotFoundException({ code: "REVIEW_NOT_FOUND", message: "Performance review not found" });
      if (review.employee.userId !== ctx.userId) {
        throw new ForbiddenException({ code: "REVIEW_ACK_FORBIDDEN", message: "Only the reviewed employee can acknowledge" });
      }
      return tx.employeePerformanceReview.update({
        where: { id: reviewId },
        data: { acknowledgedAt: new Date(), status: "ACKNOWLEDGED" },
      });
    });
  }
}
