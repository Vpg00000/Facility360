import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { OrgStatus, ScopeType } from "@facility360/database";
import { AuthenticatedContext } from "@facility360/shared-types";
import { ALLOW_RESTRICTED_TENANT_KEY, IS_PUBLIC_KEY } from "../decorators";
import { PrismaService } from "../prisma.service";
import { TenantDomainService } from "../../modules/organisations/tenant-domain.service";
import { AuthorizationService } from "../../modules/auth/authorization.service";
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME } from "../../modules/auth/session-security.service";

export interface ServerAuthContext extends AuthenticatedContext {
  allowedPropertyIds: string[] | null;
  allowedBusinessUnitIds: string[] | null;
  allowedDepartmentIds: string[] | null;
  allowedUnitIds: string[] | null;
  allowedBuildingIds?: string[] | null;
  allowedFloorIds?: string[] | null;
  isSelfScopedOnly: boolean;
  isAssignedResourceOnly?: boolean;
  delegationCount?: number;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    @Optional() private readonly domainService?: TenantDomainService,
    @Optional() private readonly authorizationService?: AuthorizationService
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
    const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
    const cookieToken = !bearerToken
      ? ((request.cookies?.[ACCESS_COOKIE_NAME] as string | undefined) ?? null)
      : null;
    const token = bearerToken ?? cookieToken;

    if (!token) {
      throw new UnauthorizedException({
        code: "MISSING_TOKEN",
        message: "Authorization token or session cookie is required",
      });
    }

    // Double-submit CSRF enforcement for cookie-authenticated state-changing requests
    if (!bearerToken && cookieToken) {
      const method = String(request.method || "GET").toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const csrfCookie = request.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
        const csrfHeader = request.headers["x-csrf-token"] as string | undefined;
        if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
          throw new ForbiddenException({
            code: "INVALID_CSRF_TOKEN",
            message: "Missing or invalid CSRF protection token",
          });
        }
      }
    }

    let payload: {
      sub: string;
      email: string;
      isPlatformUser: boolean;
      sid?: string;
    };
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.getOrThrow<string>("JWT_ACCESS_SECRET"),
        issuer: this.configService.get<string>("JWT_ISSUER") ?? "facility360-api",
        audience: this.configService.get<string>("JWT_AUDIENCE") ?? "facility360-clients",
      });
    } catch {
      throw new UnauthorizedException({
        code: "INVALID_TOKEN",
        message: "Access token is invalid or expired",
      });
    }

    const allowRestrictedTenant =
      this.reflector.getAllAndOverride<boolean>(ALLOW_RESTRICTED_TENANT_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;

    const requestedTenantId =
      (request.headers["x-tenant-id"] as string | undefined)?.trim() || null;
    const requestedPropertyId =
      (request.headers["x-property-id"] as string | undefined)?.trim() || null;

    let hostTenantId: string | null = null;
    if (this.domainService && request.headers.host) {
      const hostRes = await this.domainService.resolveHost(
        String(request.headers.host)
      );
      if (hostRes.mode === "INVALID_HOST") {
        throw new BadRequestException({
          code: "INVALID_HOST_HEADER",
          message: "Malformed Host header",
        });
      }
      if (hostRes.mode === "UNKNOWN_HOST") {
        throw new ForbiddenException({
          code: "UNKNOWN_TENANT_HOST",
          message: "Unknown host or unregistered tenant domain",
        });
      }
      if (hostRes.mode === "UNVERIFIED_HOST") {
        throw new ForbiddenException({
          code: "UNVERIFIED_TENANT_DOMAIN",
          message: "Tenant domain is unverified or disabled",
        });
      }
      if (hostRes.mode === "TENANT_HOST") {
        hostTenantId = hostRes.tenantId;
        if (requestedTenantId && requestedTenantId !== hostTenantId) {
          throw new ForbiddenException({
            code: "TENANT_HOST_MISMATCH",
            message: "Requested tenant header does not match domain tenant",
          });
        }
      }
    }

    const authContext = await this.prisma.withPlatform(async (tx) => {
      if (payload.sid) {
        const session = await tx.userSession.findUnique({
          where: { id: payload.sid },
          select: {
            id: true,
            userId: true,
            activeTenantId: true,
            revokedAt: true,
            expiresAt: true,
            lastActivityAt: true,
          },
        });
        if (
          !session ||
          session.userId !== payload.sub ||
          session.revokedAt ||
          session.expiresAt <= new Date()
        ) {
          throw new UnauthorizedException({
            code: "SESSION_REVOKED",
            message: "Session has been revoked or expired",
          });
        }
        if (Date.now() - session.lastActivityAt.getTime() > 60_000) {
          await tx.userSession.update({
            where: { id: session.id },
            data: { lastActivityAt: new Date() },
          });
        }
        request.__sessionActiveTenantId = session.activeTenantId;
      }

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

      if (!user || user.deletedAt) {
        throw new UnauthorizedException({
          code: "USER_INACTIVE",
          message: "User account is inactive",
        });
      }
      if (user.status === "INVITED" || user.status === "PENDING_ACTIVATION") {
        throw new UnauthorizedException({
          code: "USER_ACTIVATION_REQUIRED",
          message: "Account activation is required before accessing protected resources",
        });
      }
      if (user.status === "LOCKED" && user.lockedUntil && user.lockedUntil > new Date()) {
        throw new UnauthorizedException({
          code: "USER_LOCKED",
          message: "Account is temporarily locked",
        });
      }
      if (
        user.status === "SUSPENDED" ||
        user.status === "DISABLED" ||
        user.status === "DEACTIVATED"
      ) {
        throw new ForbiddenException({
          code: "USER_SUSPENDED",
          message: `Account is currently ${user.status.toLowerCase()}`,
        });
      }

      const effectiveRequestedTenantId = hostTenantId ?? requestedTenantId;
      const sessionTenantId =
        (request.__sessionActiveTenantId as string | undefined) ?? null;

      let activeTenantId: string | null = null;
      let activeMembership =
        effectiveRequestedTenantId
          ? user.memberships.find((m) => m.tenantId === effectiveRequestedTenantId)
          : !user.isPlatformUser && user.memberships.length > 0
            ? (sessionTenantId
                ? user.memberships.find((m) => m.tenantId === sessionTenantId)
                : undefined) ??
              user.memberships.find(
                (m) =>
                  m.organisation.status === OrgStatus.ACTIVE ||
                  m.organisation.status === OrgStatus.TRIAL ||
                  m.organisation.status === OrgStatus.APPROVED ||
                  m.organisation.status === OrgStatus.PENDING_APPROVAL
              ) ??
              user.memberships[0]
            : undefined;

      if (effectiveRequestedTenantId && !activeMembership) {
        throw new ForbiddenException({
          code: "TENANT_ACCESS_DENIED",
          message: "You do not have membership in the requested organisation",
        });
      }

      if (activeMembership) {
        const orgStatus = activeMembership.organisation.status;
        const operationalStatuses: readonly OrgStatus[] = [
          OrgStatus.ACTIVE,
          OrgStatus.TRIAL,
          OrgStatus.APPROVED,
          OrgStatus.PENDING_APPROVAL,
        ];
        const terminalStatuses: readonly OrgStatus[] = [
          OrgStatus.CANCELLED,
          OrgStatus.REJECTED,
          OrgStatus.CLOSED,
        ];

        if (!allowRestrictedTenant) {
          if (
            orgStatus === OrgStatus.SUSPENDED ||
            orgStatus === OrgStatus.EXPIRED ||
            orgStatus === OrgStatus.CLOSURE_REQUESTED ||
            terminalStatuses.includes(orgStatus)
          ) {
            throw new ForbiddenException({
              code: "ORGANISATION_SUSPENDED",
              message: `Organisation is currently ${orgStatus.toLowerCase().replace(/_/g, " ")}`,
            });
          }
          if (!operationalStatuses.includes(orgStatus)) {
            throw new ForbiddenException({
              code: "ORGANISATION_VERIFICATION_PENDING",
              message: "Organisation verification is pending before operational access is enabled",
            });
          }
        }
        activeTenantId = activeMembership.tenantId;
      }

      let roles: string[];
      let permissions: string[];
      let allowedPropertyIds: string[] | null = null;
      let allowedBusinessUnitIds: string[] | null = null;
      let allowedDepartmentIds: string[] | null = null;
      let allowedUnitIds: string[] | null = null;
      let allowedBuildingIds: string[] | null = null;
      let allowedFloorIds: string[] | null = null;
      let isSelfScopedOnly = false;
      let isAssignedResourceOnly = false;
      let requiresMfaByRole = false;
      let delegationCount = 0;

      if (this.authorizationService) {
        const snapshot = await this.authorizationService.resolveEffectiveAuthorization(
          user.id,
          activeTenantId
        );
        roles = snapshot.roles;
        permissions = snapshot.permissions;
        allowedPropertyIds = snapshot.allowedPropertyIds;
        allowedBusinessUnitIds = snapshot.allowedBusinessUnitIds;
        allowedDepartmentIds = snapshot.allowedDepartmentIds;
        allowedUnitIds = snapshot.allowedUnitIds;
        allowedBuildingIds = snapshot.allowedBuildingIds;
        allowedFloorIds = snapshot.allowedFloorIds;
        isSelfScopedOnly = snapshot.isSelfScopedOnly;
        isAssignedResourceOnly = snapshot.isAssignedResourceOnly;
        requiresMfaByRole = snapshot.requiresMfa;
        delegationCount = snapshot.delegationCount;
      } else {
        const now = new Date();
        const relevantAssignments = user.roleAssignments.filter(
          (a) =>
            (activeTenantId ? a.tenantId === activeTenantId : a.tenantId === null) &&
            a.isActive &&
            !a.revokedAt &&
            (!a.validFrom || a.validFrom <= now) &&
            (!a.validUntil || a.validUntil > now)
        );
        roles = Array.from(new Set(relevantAssignments.map((a) => a.role.code)));
        permissions = Array.from(
          new Set(
            relevantAssignments.flatMap((a) =>
              a.role.rolePermissions.map((rp) => rp.permission.code)
            )
          )
        );
        requiresMfaByRole = relevantAssignments.some((a) => a.role.requiresMfa);

        if (activeTenantId) {
          const scopes = relevantAssignments.flatMap((a) => a.scopes);
          const hasOrgWideScope = scopes.some(
            (s) =>
              s.scopeType === ScopeType.ORGANISATION ||
              s.scopeType === ScopeType.PLATFORM
          );
          if (!hasOrgWideScope) {
            const propIds = new Set<string>(
              scopes
                .filter((s) => s.scopeType === ScopeType.PROPERTY && s.scopeEntityId)
                .map((s) => s.scopeEntityId as string)
            );
            allowedPropertyIds = Array.from(propIds);
          }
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
        requiresMfaByRole &&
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
        allowedBusinessUnitIds,
        allowedDepartmentIds,
        allowedUnitIds,
        allowedBuildingIds,
        allowedFloorIds,
        isSelfScopedOnly,
        isAssignedResourceOnly,
        delegationCount,
      };
      return ctx;
    });

    request.authContext = authContext;
    return true;
  }
}
