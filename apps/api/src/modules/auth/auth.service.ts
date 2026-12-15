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
import {
  AcceptInvitationInput,
  LoginInput,
  RegisterOrganisationInput,
  RESERVED_TENANT_SLUGS,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { RealtimePublisher } from "../../common/realtime.publisher";
import { AuditService } from "../audit/audit.service";
import {
  decryptSecret,
  encryptSecret,
  generateBase32Secret,
  verifyTotp,
} from "./totp.util";

function hashRecoveryCode(code: string): string {
  const normalized = code.toUpperCase().replace(/[^0-9A-F]/g, "");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly realtime: RealtimePublisher
  ) {}

  async registerOrganisation(input: RegisterOrganisationInput, ipAddress?: string) {
    const email = input.ownerEmail.toLowerCase().trim();
    const slug = input.slug.toLowerCase().trim();
    if (RESERVED_TENANT_SLUGS.has(slug)) {
      throw new BadRequestException({
        code: "RESERVED_SLUG",
        message: "This tenant slug is reserved and cannot be registered",
      });
    }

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
          message: "6-digit MFA code or recovery code is required",
        });
      }
      const encKey = this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY");
      const secret = decryptSecret(user.mfaSecretEnc!, encKey);
      let mfaOk = verifyTotp(secret, input.mfaCode);
      let usedRecovery = false;
      if (!mfaOk) {
        usedRecovery = await this.consumeRecoveryCode(user.id, input.mfaCode);
        mfaOk = usedRecovery;
      }
      if (!mfaOk) {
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
      if (usedRecovery) {
        await this.auditService.record({
          actorId: user.id,
          action: "MFA_RECOVERY_CODE_USED",
          entityType: "User",
          entityId: user.id,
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

    const oldSessionId = session.id;
    await this.prisma.client.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    // Realtime denylist: the rotated-out access token must not keep a socket.
    this.realtime.revokeSession(
      session.user.id,
      oldSessionId,
      Number(this.configService.get<string>("JWT_ACCESS_TTL_SECONDS") ?? 900)
    );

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
    const session = await this.prisma.client.userSession.findFirst({
      where: { refreshTokenHash: tokenHash, userId: actorId, revokedAt: null },
    });
    await this.prisma.client.userSession.updateMany({
      where: { refreshTokenHash: tokenHash, userId: actorId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (session) {
      this.realtime.revokeSession(
        actorId,
        session.id,
        Number(this.configService.get<string>("JWT_ACCESS_TTL_SECONDS") ?? 900)
      );
    }
    return { loggedOut: true };
  }

  /**
   * Begin MFA enrolment. Stores a PENDING secret — the active secret is never
   * touched here, so an in-progress enrolment cannot weaken existing MFA.
   * Returns the secret + otpauth URL for the authorised enrolment flow only.
   */
  async setupMfa(userId: string) {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, mfaEnabled: true },
    });
    if (!user) {
      throw new UnauthorizedException({ code: "USER_NOT_FOUND", message: "User not found" });
    }
    if (user.mfaEnabled) {
      throw new ConflictException({
        code: "MFA_ALREADY_ENABLED",
        message: "MFA is already enabled. Disable it before starting a new enrolment.",
      });
    }

    const secret = generateBase32Secret();
    const encKey = this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY");
    const encrypted = encryptSecret(secret, encKey);

    await this.prisma.client.user.update({
      where: { id: userId },
      data: { mfaPendingSecretEnc: encrypted, mfaPendingAt: new Date() },
    });

    const otpauthUrl = `otpauth://totp/Facility360:${encodeURIComponent(
      user.email
    )}?secret=${secret}&issuer=Facility360`;

    return { secret, otpauthUrl };
  }

  /**
   * Confirm enrolment: verify a TOTP against the PENDING secret, promote it to
   * active, enable MFA and issue one-time recovery codes (returned once).
   */
  async verifyAndEnableMfa(userId: string, code: string) {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
    });
    if (!user?.mfaPendingSecretEnc) {
      throw new BadRequestException({
        code: "MFA_NOT_INITIALIZED",
        message: "Initialize MFA setup first",
      });
    }
    if (user.mfaEnabled) {
      throw new ConflictException({
        code: "MFA_ALREADY_ENABLED",
        message: "MFA is already enabled for this account",
      });
    }
    const encKey = this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY");
    const secret = decryptSecret(user.mfaPendingSecretEnc, encKey);
    if (!verifyTotp(secret, code)) {
      throw new BadRequestException({
        code: "INVALID_MFA_CODE",
        message: "Verification code did not match",
      });
    }

    const recoveryCodes = await this.prisma.client.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          mfaSecretEnc: user.mfaPendingSecretEnc,
          mfaEnabled: true,
          mfaPendingSecretEnc: null,
          mfaPendingAt: null,
        },
      });
      // Recovery codes are single-use; only hashes are persisted.
      await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
      const codes = this.generateRecoveryCodes();
      await tx.mfaRecoveryCode.createMany({
        data: codes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })),
      });
      return codes;
    });

    await this.auditService.record({
      actorId: userId,
      action: "MFA_ENABLED",
      entityType: "User",
      entityId: userId,
    });
    return { mfaEnabled: true, recoveryCodes };
  }

  /**
   * Disable MFA. Requires a currently-valid TOTP code so a stolen session
   * alone cannot strip the second factor. Revokes all other sessions and
   * clears recovery codes.
   */
  async disableMfa(userId: string, code: string, currentSessionId?: string) {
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

    const revoked = await this.prisma.client.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          mfaEnabled: false,
          mfaSecretEnc: null,
          mfaPendingSecretEnc: null,
          mfaPendingAt: null,
        },
      });
      await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
      return tx.userSession.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
        },
        data: { revokedAt: new Date() },
      });
    });

    // Drop realtime access for every revoked session.
    const accessTtl = Number(
      this.configService.get<string>("JWT_ACCESS_TTL_SECONDS") ?? 900
    );
    this.realtime.revokeSession(userId, null, accessTtl);
    void revoked;

    await this.auditService.record({
      actorId: userId,
      action: "MFA_DISABLED",
      entityType: "User",
      entityId: userId,
    });
    return { mfaEnabled: false };
  }

  /**
   * Regenerate recovery codes. Requires a valid TOTP — old codes are
   * invalidated atomically. New codes are returned exactly once.
   */
  async regenerateRecoveryCodes(userId: string, code: string) {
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

    const codes = await this.prisma.client.$transaction(async (tx) => {
      await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
      const fresh = this.generateRecoveryCodes();
      await tx.mfaRecoveryCode.createMany({
        data: fresh.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })),
      });
      return fresh;
    });

    await this.auditService.record({
      actorId: userId,
      action: "MFA_RECOVERY_CODES_REGENERATED",
      entityType: "User",
      entityId: userId,
    });
    return { recoveryCodes: codes };
  }

  private generateRecoveryCodes(count = 10): string[] {
    return Array.from({ length: count }, () => {
      const hex = crypto.randomBytes(6).toString("hex").toUpperCase();
      return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
    });
  }

  /**
   * Consume a recovery code exactly once. Returns true when the code matched
   * an unused hash; the row is marked used in the same statement.
   */
  private async consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
    const hash = hashRecoveryCode(code);
    const res = await this.prisma.client.mfaRecoveryCode.updateMany({
      where: { userId, codeHash: hash, usedAt: null },
      data: { usedAt: new Date() },
    });
    return res.count === 1;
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

  async acceptInvitation(
    input: AcceptInvitationInput,
    ipAddress?: string,
    userAgent?: string
  ) {
    const tokenHash = crypto
      .createHash("sha256")
      .update(input.token.trim())
      .digest("hex");

    const accepted = await this.prisma.withPlatform(async (tx) => {
      const invitation = await tx.organisationInvitation.findUnique({
        where: { tokenHash },
        include: { organisation: true },
      });
      if (!invitation || invitation.acceptedAt || invitation.expiresAt < new Date()) {
        throw new BadRequestException({
          code: "INVALID_INVITATION",
          message: "Invitation token is invalid, already used, or expired",
        });
      }
      if (
        invitation.organisation.status === OrgStatus.SUSPENDED ||
        invitation.organisation.status === OrgStatus.CANCELLED
      ) {
        throw new BadRequestException({
          code: "ORGANISATION_INACTIVE",
          message: "Organisation is not active",
        });
      }

      const role = await tx.role.findFirst({
        where: {
          code: invitation.roleCode,
          OR: [{ tenantId: invitation.tenantId }, { tenantId: null }],
        },
      });
      if (!role || role.tier === "PLATFORM") {
        throw new BadRequestException({
          code: "INVALID_ROLE",
          message: "Invited role is no longer valid",
        });
      }

      const email = invitation.email.toLowerCase().trim();
      let user = await tx.user.findUnique({
        where: { email },
        include: { profile: true },
      });

      if (!user) {
        if (!input.password) {
          throw new BadRequestException({
            code: "PASSWORD_REQUIRED",
            message: "Password is required to activate a new account",
          });
        }
        const passwordHash = await argon2.hash(input.password);
        user = await tx.user.create({
          data: {
            email,
            passwordHash,
            status: UserStatus.ACTIVE,
            profile: {
              create: {
                fullName: input.fullName?.trim() || invitation.fullName,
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
          include: { profile: true },
        });
      } else if (user.status !== UserStatus.ACTIVE || user.deletedAt) {
        throw new UnauthorizedException({
          code: "USER_INACTIVE",
          message: "Account is inactive or deactivated",
        });
      }

      const claim = await tx.organisationInvitation.updateMany({
        where: { id: invitation.id, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (claim.count !== 1) {
        throw new ConflictException({
          code: "INVITATION_ALREADY_ACCEPTED",
          message: "Invitation has already been accepted",
        });
      }

      await tx.organisationMember.upsert({
        where: {
          tenantId_userId: { tenantId: invitation.tenantId, userId: user.id },
        },
        update: { status: UserStatus.ACTIVE },
        create: {
          tenantId: invitation.tenantId,
          userId: user.id,
          status: UserStatus.ACTIVE,
        },
      });

      const existingAssignment = await tx.userRoleAssignment.findUnique({
        where: {
          tenantId_userId_roleId: {
            tenantId: invitation.tenantId,
            userId: user.id,
            roleId: role.id,
          },
        },
      });

      if (!existingAssignment) {
        await tx.userRoleAssignment.create({
          data: {
            tenantId: invitation.tenantId,
            userId: user.id,
            roleId: role.id,
            assignedBy: invitation.createdBy,
            scopes: {
              create: invitation.propertyId
                ? { scopeType: ScopeType.PROPERTY, scopeEntityId: invitation.propertyId }
                : { scopeType: ScopeType.ORGANISATION, scopeEntityId: invitation.tenantId },
            },
          },
        });
      }

      return { user, invitation };
    });

    await this.auditService.record({
      tenantId: accepted.invitation.tenantId,
      actorId: accepted.user.id,
      action: "INVITATION_ACCEPTED",
      entityType: "OrganisationInvitation",
      entityId: accepted.invitation.id,
      metadata: { roleCode: accepted.invitation.roleCode },
      ipAddress,
    });

    const tokens = await this.issueSessionTokens(
      accepted.user.id,
      accepted.user.email,
      accepted.user.isPlatformUser,
      ipAddress,
      userAgent
    );

    return {
      ...tokens,
      user: {
        id: accepted.user.id,
        email: accepted.user.email,
        fullName: accepted.user.profile?.fullName ?? accepted.user.email,
      },
      organisation: {
        id: accepted.invitation.organisation.id,
        name: accepted.invitation.organisation.name,
        slug: accepted.invitation.organisation.slug,
      },
      roleCode: accepted.invitation.roleCode,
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

    const rawRefreshToken = crypto.randomBytes(48).toString("hex");
    const refreshTokenHash = crypto
      .createHash("sha256")
      .update(rawRefreshToken)
      .digest("hex");

    const session = await this.prisma.client.userSession.create({
      data: {
        userId,
        refreshTokenHash,
        ipAddress,
        userAgent,
        expiresAt: new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000),
      },
    });

    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email, isPlatformUser, sid: session.id },
      {
        secret: this.configService.getOrThrow<string>("JWT_ACCESS_SECRET"),
        expiresIn: accessTtl,
      }
    );

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: accessTtl,
    };
  }
}
