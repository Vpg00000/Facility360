import crypto from "crypto";
import argon2 from "argon2";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  OrgStatus,
  OrgType,
  ScopeType,
  SubscriptionStatus,
  UserStatus,
} from "@facility360/database";
import { LoginInput, RegisterOrganisationInput } from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { AuditService } from "../audit/audit.service";
import {
  decryptSecret,
  encryptSecret,
  generateBase32Secret,
  verifyTotp,
} from "./totp.util";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService
  ) {}

  async registerOrganisation(input: RegisterOrganisationInput, ipAddress?: string) {
    const email = input.ownerEmail.toLowerCase().trim();
    const slug = input.slug.toLowerCase().trim();

    const passwordHash = await argon2.hash(input.password);

    const created = await this.prisma.withPlatform(async (tx) => {
      const existingOrg = await tx.organisation.findUnique({ where: { slug } });
      if (existingOrg) {
        throw new ConflictException({
          code: "ORG_SLUG_TAKEN",
          message: "An organisation with this slug already exists",
        });
      }

      const existingUser = await tx.user.findUnique({ where: { email } });
      if (existingUser) {
        throw new ConflictException({
          code: "EMAIL_TAKEN",
          message: "An account with this email already exists",
        });
      }

      const ownerRole = await tx.role.findFirst({
        where: { tenantId: null, code: "ORG_OWNER" },
      });
      if (!ownerRole) {
        throw new BadRequestException({
          code: "SYSTEM_ROLES_MISSING",
          message: "System roles are not seeded",
        });
      }

      const trialPlan = await tx.subscriptionPlan.findUnique({
        where: { code: "TRIAL" },
      });

      const user = await tx.user.create({
        data: {
          email,
          phone: input.ownerPhone,
          passwordHash,
          status: UserStatus.ACTIVE,
          profile: {
            create: {
              fullName: input.ownerFullName,
              preferredLocale: "en-IN",
              timezone: "Asia/Kolkata",
            },
          },
          consentRecords: {
            create: {
              purpose: "PLATFORM_PRIVACY_AND_TERMS",
              version: "1.0",
              accepted: true,
              ipAddress,
            },
          },
        },
      });

      const org = await tx.organisation.create({
        data: {
          name: input.organisationName,
          slug,
          orgType: input.orgType as OrgType,
          gstin: input.gstin || null,
          status: OrgStatus.TRIAL,
          createdBy: user.id,
        },
      });

      await tx.organisationMember.create({
        data: {
          tenantId: org.id,
          userId: user.id,
          memberType: "OWNER",
          createdBy: user.id,
        },
      });

      const assignment = await tx.userRoleAssignment.create({
        data: {
          tenantId: org.id,
          userId: user.id,
          roleId: ownerRole.id,
          assignedBy: user.id,
        },
      });

      await tx.accessScope.create({
        data: {
          tenantId: org.id,
          assignmentId: assignment.id,
          scopeType: ScopeType.ORGANISATION,
          scopeEntityId: org.id,
        },
      });

      if (trialPlan) {
        await tx.organisationSubscription.create({
          data: {
            tenantId: org.id,
            planId: trialPlan.id,
            status: SubscriptionStatus.TRIAL,
            currentPeriodStart: new Date(),
            currentPeriodEnd: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          },
        });
      }

      return { user, org };
    });

    await this.auditService.record({
      tenantId: created.org.id,
      actorId: created.user.id,
      action: "ORGANISATION_REGISTERED",
      entityType: "Organisation",
      entityId: created.org.id,
      metadata: { slug: created.org.slug, orgType: created.org.orgType },
      ipAddress,
    });

    return {
      organisation: {
        id: created.org.id,
        name: created.org.name,
        slug: created.org.slug,
        status: created.org.status,
      },
      owner: {
        id: created.user.id,
        email: created.user.email,
      },
    };
  }

  async login(input: LoginInput, ipAddress?: string, userAgent?: string) {
    const email = input.email.toLowerCase().trim();

    const user = await this.prisma.withPlatform(async (tx) =>
      tx.user.findUnique({
        where: { email },
        include: {
          profile: true,
          memberships: {
            where: { status: "ACTIVE" },
            include: { organisation: true },
          },
        },
      })
    );

    if (!user || user.deletedAt || user.status !== UserStatus.ACTIVE) {
      await this.prisma.client.loginAuditLog.create({
        data: {
          email,
          success: false,
          reason: "USER_NOT_FOUND_OR_INACTIVE",
          ipAddress,
          userAgent,
        },
      });
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    }

    const passwordValid = await argon2.verify(user.passwordHash, input.password);
    if (!passwordValid) {
      await this.prisma.client.loginAuditLog.create({
        data: {
          userId: user.id,
          email,
          success: false,
          reason: "INVALID_PASSWORD",
          ipAddress,
          userAgent,
        },
      });
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    }

    if (user.mfaEnabled) {
      if (!input.mfaCode) {
        throw new UnauthorizedException({
          code: "MFA_REQUIRED",
          message: "6-digit MFA code is required",
        });
      }
      const encKey = this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY");
      const secret = decryptSecret(user.mfaSecretEnc!, encKey);
      if (!verifyTotp(secret, input.mfaCode)) {
        await this.prisma.client.loginAuditLog.create({
          data: {
            userId: user.id,
            email,
            success: false,
            reason: "INVALID_MFA",
            ipAddress,
            userAgent,
          },
        });
        throw new UnauthorizedException({
          code: "INVALID_MFA",
          message: "Invalid MFA verification code",
        });
      }
    }

    const tokens = await this.issueSessionTokens(
      user.id,
      user.email,
      user.isPlatformUser,
      ipAddress,
      userAgent
    );

    await this.prisma.withPlatform(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
      await tx.loginAuditLog.create({
        data: {
          userId: user.id,
          email,
          success: true,
          ipAddress,
          userAgent,
        },
      });
    });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.profile?.fullName ?? user.email,
        isPlatformUser: user.isPlatformUser,
        mfaEnabled: user.mfaEnabled,
      },
      organisations: user.memberships.map((m) => ({
        id: m.organisation.id,
        name: m.organisation.name,
        slug: m.organisation.slug,
        status: m.organisation.status,
      })),
    };
  }

  async refresh(refreshToken: string, ipAddress?: string, userAgent?: string) {
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");

    const session = await this.prisma.client.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: true },
    });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt < new Date() ||
      session.user.status !== UserStatus.ACTIVE
    ) {
      throw new UnauthorizedException({
        code: "INVALID_REFRESH_TOKEN",
        message: "Refresh session is invalid or expired",
      });
    }

    await this.prisma.client.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    return this.issueSessionTokens(
      session.user.id,
      session.user.email,
      session.user.isPlatformUser,
      ipAddress,
      userAgent
    );
  }

  async logout(refreshToken: string, actorId: string) {
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    await this.prisma.client.userSession.updateMany({
      where: { refreshTokenHash: tokenHash, userId: actorId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  }

  async setupMfa(userId: string) {
    const secret = generateBase32Secret();
    const encKey = this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY");
    const encrypted = encryptSecret(secret, encKey);

    const user = await this.prisma.client.user.update({
      where: { id: userId },
      data: { mfaSecretEnc: encrypted },
    });

    const otpauthUrl = `otpauth://totp/Facility360:${encodeURIComponent(
      user.email
    )}?secret=${secret}&issuer=Facility360`;

    return { secret, otpauthUrl };
  }

  async verifyAndEnableMfa(userId: string, code: string) {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
    });
    if (!user?.mfaSecretEnc) {
      throw new BadRequestException({
        code: "MFA_NOT_INITIALIZED",
        message: "Initialize MFA setup first",
      });
    }
    const encKey = this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY");
    const secret = decryptSecret(user.mfaSecretEnc, encKey);
    if (!verifyTotp(secret, code)) {
      throw new BadRequestException({
        code: "INVALID_MFA_CODE",
        message: "Verification code did not match",
      });
    }
    await this.prisma.client.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
    await this.auditService.record({
      actorId: userId,
      action: "MFA_ENABLED",
      entityType: "User",
      entityId: userId,
    });
    return { mfaEnabled: true };
  }

  /**
   * Disable MFA. Requires a currently-valid TOTP code so a stolen session
   * alone cannot strip the second factor.
   */
  async disableMfa(userId: string, code: string) {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
    });
    if (!user?.mfaEnabled || !user.mfaSecretEnc) {
      throw new BadRequestException({
        code: "MFA_NOT_ENABLED",
        message: "MFA is not enabled for this account",
      });
    }
    const encKey = this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY");
    const secret = decryptSecret(user.mfaSecretEnc, encKey);
    if (!verifyTotp(secret, code)) {
      throw new BadRequestException({
        code: "INVALID_MFA_CODE",
        message: "Verification code did not match",
      });
    }
    await this.prisma.client.user.update({
      where: { id: userId },
      data: { mfaEnabled: false, mfaSecretEnc: null },
    });
    await this.auditService.record({
      actorId: userId,
      action: "MFA_DISABLED",
      entityType: "User",
      entityId: userId,
    });
    return { mfaEnabled: false };
  }

  async getMe(authContext: ServerAuthContext) {
    const memberships = await this.prisma.withPlatform(async (tx) =>
      tx.organisationMember.findMany({
        where: { userId: authContext.userId, status: UserStatus.ACTIVE },
        include: { organisation: true },
      })
    );

    const userRecord = await this.prisma.client.user.findUnique({
      where: { id: authContext.userId },
      select: { mfaEnabled: true },
    });

    return {
      user: {
        id: authContext.userId,
        email: authContext.email,
        fullName: authContext.fullName,
        isPlatformUser: authContext.isPlatformUser,
        mfaEnabled: userRecord?.mfaEnabled ?? false,
      },
      activeTenantId: authContext.activeTenantId,
      activePropertyId: authContext.activePropertyId,
      roles: authContext.roles,
      permissions: authContext.permissions,
      allowedPropertyIds: authContext.allowedPropertyIds,
      organisations: memberships.map((m) => ({
        id: m.organisation.id,
        name: m.organisation.name,
        slug: m.organisation.slug,
        status: m.organisation.status,
      })),
    };
  }

  private async issueSessionTokens(
    userId: string,
    email: string,
    isPlatformUser: boolean,
    ipAddress?: string,
    userAgent?: string
  ) {
    const accessTtl = Number(
      this.configService.get<string>("JWT_ACCESS_TTL_SECONDS") ?? 900
    );
    const refreshDays = Number(
      this.configService.get<string>("JWT_REFRESH_TTL_DAYS") ?? 30
    );

    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email, isPlatformUser },
      {
        secret: this.configService.getOrThrow<string>("JWT_ACCESS_SECRET"),
        expiresIn: accessTtl,
      }
    );

    const rawRefreshToken = crypto.randomBytes(48).toString("hex");
    const refreshTokenHash = crypto
      .createHash("sha256")
      .update(rawRefreshToken)
      .digest("hex");

    await this.prisma.client.userSession.create({
      data: {
        userId,
        refreshTokenHash,
        ipAddress,
        userAgent,
        expiresAt: new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000),
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: accessTtl,
    };
  }
}
