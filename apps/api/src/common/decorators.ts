import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import { AuthenticatedContext } from "@facility360/shared-types";

export const IS_PUBLIC_KEY = "isPublic";
export const REQUIRED_PERMISSIONS_KEY = "requiredPermissions";
export const REQUIRED_ANY_PERMISSIONS_KEY = "requiredAnyPermissions";
export const REQUIRE_PLATFORM_USER_KEY = "requirePlatformUser";
export const ALLOW_RESTRICTED_TENANT_KEY = "allowRestrictedTenant";

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const RequireAnyPermission = (...permissions: string[]) =>
  SetMetadata(REQUIRED_ANY_PERMISSIONS_KEY, permissions);

export const RequirePlatformUser = () =>
  SetMetadata(REQUIRE_PLATFORM_USER_KEY, true);

export const AllowRestrictedTenant = () =>
  SetMetadata(ALLOW_RESTRICTED_TENANT_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedContext => {
    const request = ctx.switchToHttp().getRequest();
    return request.authContext as AuthenticatedContext;
  }
);
