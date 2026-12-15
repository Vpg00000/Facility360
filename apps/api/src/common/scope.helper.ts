import { ForbiddenException } from "@nestjs/common";
import { ServerAuthContext } from "./guards/jwt-auth.guard";

export function requireTenantId(ctx: ServerAuthContext): string {
  if (!ctx.activeTenantId) {
    throw new ForbiddenException({
      code: "TENANT_CONTEXT_REQUIRED",
      message: "Active organisation context is required",
    });
  }
  return ctx.activeTenantId;
}

export function assertPropertyAccess(
  ctx: ServerAuthContext,
  propertyId: string
): void {
  if (
    ctx.allowedPropertyIds !== null &&
    !ctx.allowedPropertyIds.includes(propertyId)
  ) {
    throw new ForbiddenException({
      code: "PROPERTY_ACCESS_DENIED",
      message: "You do not have access to this property",
    });
  }
}

export function assertScopedPropertyAccess(
  ctx: ServerAuthContext,
  propertyId: string | null | undefined
): void {
  if (ctx.allowedPropertyIds === null) return;
  if (!propertyId || !ctx.allowedPropertyIds.includes(propertyId)) {
    throw new ForbiddenException({
      code: "PROPERTY_ACCESS_DENIED",
      message: "You do not have access to this property",
    });
  }
}

export function assertOwnerOrPermission(
  ctx: ServerAuthContext,
  ownerUserId: string,
  overridePermission: string
): void {
  if (
    ownerUserId !== ctx.userId &&
    !ctx.permissions.includes(overridePermission) &&
    !ctx.isPlatformUser
  ) {
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "You are not permitted to modify another user's record",
    });
  }
}

export function propertyScopeWhere(ctx: ServerAuthContext) {
  if (ctx.allowedPropertyIds === null) return {};
  return { propertyId: { in: ctx.allowedPropertyIds } };
}

export function unitScopeWhere(ctx: ServerAuthContext) {
  if (ctx.allowedUnitIds === null) return {};
  return { unitId: { in: ctx.allowedUnitIds } };
}

export function departmentScopeWhere(ctx: ServerAuthContext) {
  if (ctx.allowedDepartmentIds === null) return {};
  return { departmentId: { in: ctx.allowedDepartmentIds } };
}

export function assertUnitAccess(
  ctx: ServerAuthContext,
  unitId: string | null | undefined
): void {
  if (ctx.allowedUnitIds === null) return;
  if (!unitId || !ctx.allowedUnitIds.includes(unitId)) {
    throw new ForbiddenException({
      code: "UNIT_ACCESS_DENIED",
      message: "You do not have access to this unit",
    });
  }
}

export function assertDepartmentAccess(
  ctx: ServerAuthContext,
  departmentId: string | null | undefined
): void {
  if (ctx.allowedDepartmentIds === null) return;
  if (!departmentId || !ctx.allowedDepartmentIds.includes(departmentId)) {
    throw new ForbiddenException({
      code: "DEPARTMENT_ACCESS_DENIED",
      message: "You do not have access to this department",
    });
  }
}

export function buildingScopeWhere(ctx: ServerAuthContext) {
  if (ctx.allowedBuildingIds === null) return {};
  return { buildingId: { in: ctx.allowedBuildingIds } };
}
