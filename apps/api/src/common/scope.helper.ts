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

export function propertyScopeWhere(ctx: ServerAuthContext) {
  if (ctx.allowedPropertyIds === null) return {};
  return { propertyId: { in: ctx.allowedPropertyIds } };
}
