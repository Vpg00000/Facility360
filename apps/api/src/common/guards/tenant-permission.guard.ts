import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { hasAllPermissions, hasAnyPermission } from "@facility360/permissions";
import {
  IS_PUBLIC_KEY,
  REQUIRED_ANY_PERMISSIONS_KEY,
  REQUIRED_PERMISSIONS_KEY,
  REQUIRE_PLATFORM_USER_KEY,
} from "../decorators";
import { ServerAuthContext } from "./jwt-auth.guard";

@Injectable()
export class TenantPermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const authContext = request.authContext as ServerAuthContext | undefined;
    if (!authContext) {
      throw new ForbiddenException({
        code: "AUTH_CONTEXT_MISSING",
        message: "Authentication context is required",
      });
    }

    const requirePlatform = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_PLATFORM_USER_KEY,
      [context.getHandler(), context.getClass()]
    );
    if (requirePlatform && !authContext.isPlatformUser) {
      throw new ForbiddenException({
        code: "PLATFORM_ACCESS_REQUIRED",
        message: "Only authorised Facility360 platform administrators may access this resource",
      });
    }

    const requiredPermissions =
      this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    if (!hasAllPermissions(authContext.permissions, requiredPermissions)) {
      throw new ForbiddenException({
        code: "INSUFFICIENT_PERMISSIONS",
        message: "You do not have the required permissions for this operation",
        details: { requiredPermissions },
      });
    }

    const requiredAnyPermissions =
      this.reflector.getAllAndOverride<string[]>(REQUIRED_ANY_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    if (
      requiredAnyPermissions.length > 0 &&
      !hasAnyPermission(authContext.permissions, requiredAnyPermissions)
    ) {
      throw new ForbiddenException({
        code: "INSUFFICIENT_PERMISSIONS",
        message: "You do not have the required permissions for this operation",
        details: { requiredAnyPermissions },
      });
    }

    return true;
  }
}
