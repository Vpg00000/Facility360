import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { ScopeType } from "@facility360/database";
import { AuthenticatedContext } from "@facility360/shared-types";
import { IS_PUBLIC_KEY } from "../decorators";
import { PrismaService } from "../prisma.service";

export interface ServerAuthContext extends AuthenticatedContext {
  allowedPropertyIds: string[] | null;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization as string | undefined;
    if (!authHeader?.startsWith("Bearer ")) {
      throw new UnauthorizedException({
        code: "MISSING_TOKEN",
        message: "Authorization bearer token is required",
      });
    }

    const token = authHeader.slice(7);
    let payload: {
      sub: string;
      email: string;
      isPlatformUser: boolean;
      sid?: string;
    };
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.getOrThrow<string>("JWT_ACCESS_SECRET"),
      });
    } catch {
      throw new UnauthorizedException({
        code: "INVALID_TOKEN",
        message: "Access token is invalid or expired",
      });
    }

    const requestedTenantId =
      (request.headers["x-tenant-id"] as string | undefined)?.trim() || null;
    const requestedPropertyId =
      (request.headers["x-property-id"] as string | undefined)?.trim() || null;

    const authContext = await this.prisma.withPlatform(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: payload.sub },
        include: {
          profile: true,
          memberships: {
            where: { status: "ACTIVE" },
            include: { organisation: true },
          },
          roleAssignments: {
            include: {
              role: {
                include: {
                  rolePermissions: { include: { permission: true } },
                },
              },
              scopes: true,
            },
          },
        },
      });

      if (!user || user.status !== "ACTIVE" || user.deletedAt) {
        throw new UnauthorizedException({
          code: "USER_INACTIVE",
          message: "User account is inactive",
        });
      }

      let activeTenantId: string | null = null;
      if (requestedTenantId) {
        const membership = user.memberships.find(
          (m) => m.tenantId === requestedTenantId
        );
        if (!membership) {
          throw new ForbiddenException({
            code: "TENANT_ACCESS_DENIED",
            message: "You do not have membership in the requested organisation",
          });
        }
        if (
          membership.organisation.status === "SUSPENDED" ||
          membership.organisation.status === "CANCELLED"
        ) {
          throw new ForbiddenException({
            code: "ORGANISATION_SUSPENDED",
            message: "Organisation is currently suspended or cancelled",
          });
        }
        activeTenantId = membership.tenantId;
      } else if (!user.isPlatformUser && user.memberships.length > 0) {
        activeTenantId = user.memberships[0].tenantId;
      }

      const relevantAssignments = user.roleAssignments.filter((a) =>
        activeTenantId ? a.tenantId === activeTenantId : a.tenantId === null
      );

      const roles = Array.from(
        new Set(relevantAssignments.map((a) => a.role.code))
      );
      const permissions = Array.from(
        new Set(
          relevantAssignments.flatMap((a) =>
            a.role.rolePermissions.map((rp) => rp.permission.code)
          )
        )
      );

      let allowedPropertyIds: string[] | null = null;
      if (activeTenantId) {
        const scopes = relevantAssignments.flatMap((a) => a.scopes);
        const hasOrgWideScope = scopes.some(
          (s) =>
            s.scopeType === ScopeType.ORGANISATION ||
            s.scopeType === ScopeType.PLATFORM
        );
        if (!hasOrgWideScope) {
          allowedPropertyIds = scopes
            .filter(
              (s) => s.scopeType === ScopeType.PROPERTY && s.scopeEntityId
            )
            .map((s) => s.scopeEntityId as string);
        }
      }

      if (
        requestedPropertyId &&
        allowedPropertyIds !== null &&
        !allowedPropertyIds.includes(requestedPropertyId)
      ) {
        throw new ForbiddenException({
          code: "PROPERTY_ACCESS_DENIED",
          message: "You do not have access to the requested property",
        });
      }

      // Privileged roles flagged requiresMfa must complete MFA enrolment
      // before accessing anything beyond the auth endpoints. Enrolment itself
      // stays reachable so onboarding is not blocked. Disable explicitly with
      // MFA_ENFORCE_PRIVILEGED=false (e.g. test environments).
      const enforcePrivilegedMfa =
        this.configService.get<string>("MFA_ENFORCE_PRIVILEGED") !== "false";
      const mfaEnrolmentRequired =
        enforcePrivilegedMfa &&
        !user.mfaEnabled &&
        relevantAssignments.some((a) => a.role.requiresMfa) &&
        !request.path.startsWith("/api/v1/auth/");
      if (mfaEnrolmentRequired) {
        throw new ForbiddenException({
          code: "MFA_ENROLMENT_REQUIRED",
          message:
            "Your role requires multi-factor authentication. Complete MFA enrolment to continue.",
        });
      }

      const ctx: ServerAuthContext = {
        userId: user.id,
        email: user.email,
        fullName: user.profile?.fullName ?? user.email,
        isPlatformUser: user.isPlatformUser,
        sessionId: payload.sid,
        activeTenantId,
        activePropertyId: requestedPropertyId,
        roles,
        permissions,
        allowedPropertyIds,
      };
      return ctx;
    });

    request.authContext = authContext;
    return true;
  }
}
