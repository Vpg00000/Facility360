import crypto from "crypto";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Response } from "express";
import { UserStatus } from "@facility360/database";
import { PrismaService } from "../../common/prisma.service";
import { RealtimePublisher } from "../../common/realtime.publisher";
import { AuditService } from "../audit/audit.service";
import { AuthNotificationsService } from "./auth-notifications.service";

export const ACCESS_COOKIE_NAME = "f360_at";
export const REFRESH_COOKIE_NAME = "f360_rt";
export const CSRF_COOKIE_NAME = "f360_csrf";

@Injectable()
export class SessionSecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly realtime: RealtimePublisher,
    private readonly auditService: AuditService,
    private readonly authNotifications: AuthNotificationsService
  ) {}

  getJwtIssuer(): string {
    return this.configService.get<string>("JWT_ISSUER") ?? "facility360-api";
  }

  getJwtAudience(): string {
    return this.configService.get<string>("JWT_AUDIENCE") ?? "facility360-clients";
  }

  getAccessTtlSeconds(): number {
    return Number(this.configService.get<string>("JWT_ACCESS_TTL_SECONDS") ?? 900);
  }

  getRefreshTtlDays(): number {
    return Number(this.configService.get<string>("JWT_REFRESH_TTL_DAYS") ?? 30);
  }

  setAuthCookies(
    res: Response,
    tokens: { accessToken: string; refreshToken: string; expiresIn: number; csrfToken?: string }
  ) {
    const isProd = this.configService.get<string>("NODE_ENV") === "production";
    const secure =
      this.configService.get<string>("COOKIE_SECURE") === "true" || isProd;
    const sameSiteRaw = (
      this.configService.get<string>("COOKIE_SAMESITE") ?? "lax"
    ).toLowerCase();
    const sameSite: "lax" | "strict" | "none" =
      sameSiteRaw === "strict" ? "strict" : sameSiteRaw === "none" ? "none" : "lax";
    const csrfToken = tokens.csrfToken ?? crypto.randomBytes(24).toString("hex");

    res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
      maxAge: tokens.expiresIn * 1000,
    });
    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
      httpOnly: true,
      secure,
      sameSite,
      path: "/api/v1/auth",
      maxAge: this.getRefreshTtlDays() * 24 * 60 * 60 * 1000,
    });
    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure,
      sameSite,
      path: "/",
      maxAge: this.getRefreshTtlDays() * 24 * 60 * 60 * 1000,
    });
  }

  clearAuthCookies(res: Response) {
    res.clearCookie(ACCESS_COOKIE_NAME, { path: "/" });
    res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });
    res.clearCookie(CSRF_COOKIE_NAME, { path: "/" });
  }

  async issueSessionTokens(params: {
    userId: string;
    email: string;
    isPlatformUser: boolean;
    ipAddress?: string;
    userAgent?: string;
    activeTenantId?: string | null;
    familyId?: string;
    parentSessionId?: string | null;
    deviceName?: string;
    deviceId?: string;
    authMethod?: string;
    mfaCompletedAt?: Date | null;
  }) {
    const accessTtl = this.getAccessTtlSeconds();
    const refreshDays = this.getRefreshTtlDays();
    const rawRefreshToken = crypto.randomBytes(48).toString("hex");
    const refreshTokenHash = crypto
      .createHash("sha256")
      .update(rawRefreshToken)
      .digest("hex");

    const session = await this.prisma.withPlatform((tx) =>
      tx.userSession.create({
        data: {
          userId: params.userId,
          familyId: params.familyId ?? crypto.randomUUID(),
          parentSessionId: params.parentSessionId ?? null,
          activeTenantId: params.activeTenantId ?? null,
          refreshTokenHash,
          deviceName: params.deviceName ?? null,
          deviceId: params.deviceId ?? null,
          ipAddress: params.ipAddress ?? null,
          userAgent: params.userAgent ?? null,
          authMethod: params.authMethod ?? "PASSWORD",
          mfaCompletedAt: params.mfaCompletedAt ?? null,
          lastActivityAt: new Date(),
          expiresAt: new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000),
        },
      })
    );

    const accessToken = await this.jwtService.signAsync(
      {
        sub: params.userId,
        email: params.email,
        isPlatformUser: params.isPlatformUser,
        sid: session.id,
      },
      {
        secret: this.configService.getOrThrow<string>("JWT_ACCESS_SECRET"),
        issuer: this.getJwtIssuer(),
        audience: this.getJwtAudience(),
        expiresIn: accessTtl,
      }
    );

    const csrfToken = crypto.randomBytes(24).toString("hex");
    return {
      accessToken,
      refreshToken: rawRefreshToken,
      csrfToken,
      expiresIn: accessTtl,
      sessionId: session.id,
      activeTenantId: session.activeTenantId,
    };
  }

  async refresh(refreshToken: string, ipAddress?: string, userAgent?: string) {
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");

    const session = await this.prisma.withPlatform((tx) =>
      tx.userSession.findUnique({
        where: { refreshTokenHash: tokenHash },
        include: { user: true },
      })
    );

    if (!session) {
      throw new UnauthorizedException({
        code: "INVALID_REFRESH_TOKEN",
        message: "Refresh session is invalid or expired",
      });
    }

    // Refresh token reuse detection: if a rotated token is presented again, revoke its entire family!
    if (session.revokedAt && session.revocationReason === "ROTATED") {
      await this.prisma.withPlatform((tx) =>
        tx.userSession.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: {
            revokedAt: new Date(),
            revocationReason: "REFRESH_TOKEN_REUSE_DETECTED",
          },
        })
      );
      this.realtime.revokeSession(session.userId, null, this.getAccessTtlSeconds());
      await this.auditService.record({
        actorId: session.userId,
        action: "REFRESH_TOKEN_REUSE_DETECTED",
        entityType: "UserSession",
        entityId: session.id,
        metadata: { familyId: session.familyId },
        ipAddress,
      });
      await this.authNotifications.sendInAppSecurityAlert(
        session.userId,
        "Suspicious session activity detected",
        "A previously rotated refresh token was reused. All sessions in that family were revoked."
      );
      throw new UnauthorizedException({
        code: "REFRESH_TOKEN_REUSE_DETECTED",
        message: "Refresh token reuse detected. Please sign in again.",
      });
    }

    if (
      session.revokedAt ||
      session.expiresAt < new Date() ||
      session.user.status !== UserStatus.ACTIVE ||
      session.user.deletedAt
    ) {
      throw new UnauthorizedException({
        code: "INVALID_REFRESH_TOKEN",
        message: "Refresh session is invalid, revoked, or account inactive",
      });
    }

    // Atomic rotation claim so concurrent refresh calls never succeed twice
    const claimed = await this.prisma.withPlatform((tx) =>
      tx.userSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date(), revocationReason: "ROTATED" },
      })
    );

    if (claimed.count !== 1) {
      throw new UnauthorizedException({
        code: "REFRESH_TOKEN_CONFLICT",
        message: "Session refresh already consumed",
      });
    }

    this.realtime.revokeSession(
      session.user.id,
      session.id,
      this.getAccessTtlSeconds()
    );

    return this.issueSessionTokens({
      userId: session.user.id,
      email: session.user.email,
      isPlatformUser: session.user.isPlatformUser,
      ipAddress: ipAddress ?? session.ipAddress ?? undefined,
      userAgent: userAgent ?? session.userAgent ?? undefined,
      activeTenantId: session.activeTenantId,
      familyId: session.familyId,
      parentSessionId: session.id,
      deviceName: session.deviceName ?? undefined,
      deviceId: session.deviceId ?? undefined,
      authMethod: session.authMethod,
      mfaCompletedAt: session.mfaCompletedAt,
    });
  }

  async revokeSessionByTokenOrId(params: {
    actorId: string;
    refreshToken?: string;
    sessionId?: string;
  }) {
    const tokenHash = params.refreshToken
      ? crypto.createHash("sha256").update(params.refreshToken).digest("hex")
      : null;

    const target = await this.prisma.withPlatform((tx) =>
      tx.userSession.findFirst({
        where: tokenHash
          ? { refreshTokenHash: tokenHash, userId: params.actorId, revokedAt: null }
          : { id: params.sessionId, userId: params.actorId, revokedAt: null },
      })
    );

    if (target) {
      await this.prisma.withPlatform((tx) =>
        tx.userSession.updateMany({
          where: { id: target.id, userId: params.actorId, revokedAt: null },
          data: { revokedAt: new Date(), revocationReason: "USER_LOGOUT" },
        })
      );
      this.realtime.revokeSession(
        params.actorId,
        target.id,
        this.getAccessTtlSeconds()
      );
      await this.auditService.record({
        actorId: params.actorId,
        action: "LOGOUT",
        entityType: "UserSession",
        entityId: target.id,
      });
    }
    return { loggedOut: true };
  }

  async revokeAllUserSessions(
    userId: string,
    reason = "LOGOUT_ALL",
    exceptSessionId?: string
  ) {
    const res = await this.prisma.withPlatform((tx) =>
      tx.userSession.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
        },
        data: { revokedAt: new Date(), revocationReason: reason },
      })
    );
    this.realtime.revokeSession(userId, null, this.getAccessTtlSeconds());
    await this.auditService.record({
      actorId: userId,
      action: exceptSessionId ? "SESSIONS_OTHER_REVOKED" : "LOGOUT_ALL",
      entityType: "User",
      entityId: userId,
      metadata: { revokedCount: res.count, reason },
    });
    return { revokedCount: res.count };
  }

  async listUserSessions(userId: string, currentSessionId?: string) {
    const sessions = await this.prisma.withPlatform((tx) =>
      tx.userSession.findMany({
        where: { userId, expiresAt: { gt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        orderBy: { lastActivityAt: "desc" },
        take: 30,
        select: {
          id: true,
          activeTenantId: true,
          deviceId: true,
          deviceName: true,
          ipAddress: true,
          userAgent: true,
          authMethod: true,
          mfaCompletedAt: true,
          lastActivityAt: true,
          expiresAt: true,
          revokedAt: true,
          revocationReason: true,
          isTrustedDevice: true,
          createdAt: true,
        },
      })
    );
    return sessions.map((s) => ({
      ...s,
      isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
      status: s.revokedAt
        ? "REVOKED"
        : s.expiresAt <= new Date()
          ? "EXPIRED"
          : "ACTIVE",
    }));
  }

  async revokeSpecificSession(userId: string, sessionId: string, actorId: string) {
    const res = await this.prisma.withPlatform((tx) =>
      tx.userSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date(), revocationReason: "USER_REVOKED" },
      })
    );
    if (res.count === 1) {
      this.realtime.revokeSession(userId, sessionId, this.getAccessTtlSeconds());
      await this.auditService.record({
        actorId,
        action: "SESSION_REVOKED",
        entityType: "UserSession",
        entityId: sessionId,
      });
    }
    return { revoked: res.count === 1 };
  }

  async renameSessionDevice(userId: string, sessionId: string, deviceName: string) {
    const updated = await this.prisma.withPlatform((tx) =>
      tx.userSession.updateMany({
        where: { id: sessionId, userId },
        data: { deviceName: deviceName.trim() },
      })
    );
    return { updated: updated.count === 1 };
  }

  async listSecurityEvents(userId: string) {
    return this.prisma.withPlatform(async (tx) => {
      const [audits, logins] = await Promise.all([
        tx.auditLog.findMany({
          where: {
            OR: [{ actorId: userId }, { entityType: "User", entityId: userId }],
          },
          orderBy: { createdAt: "desc" },
          take: 25,
          select: { id: true, action: true, entityType: true, ipAddress: true, createdAt: true },
        }),
        tx.loginAuditLog.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          take: 15,
          select: { id: true, success: true, reason: true, ipAddress: true, userAgent: true, createdAt: true },
        }),
      ]);
      return { audits, logins };
    });
  }
}
