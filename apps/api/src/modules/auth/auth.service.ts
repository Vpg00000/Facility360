import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  OrgStatus,
  OrgType,
  Prisma,
  ScopeType,
  SubscriptionStatus,
  UserStatus,
} from "@facility360/database";
import {
  AcceptInvitationInput,
  ChangePasswordInput,
  LoginInput,
  MfaChallengeInput,
  RegisterOrganisationInput,
  RegistrationDraftSaveInput,
  RegistrationDraftVerifyEmailInput,
  RESERVED_TENANT_SLUGS,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { RealtimePublisher } from "../../common/realtime.publisher";
import { AuditService } from "../audit/audit.service";
import { TenantDomainService } from "../organisations/tenant-domain.service";
import { AuthNotificationsService } from "./auth-notifications.service";
import {
  hashPassword,
  needsPasswordRehash,
  normalizeEmail,
  normalizePhone,
  validatePasswordStrength,
  verifyPassword,
} from "./password-policy.util";
import { SessionSecurityService } from "./session-security.service";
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
    private readonly realtime: RealtimePublisher,
    private readonly sessionSecurity: SessionSecurityService,
    private readonly authNotifications: AuthNotificationsService,
    @Optional() private readonly domainService?: TenantDomainService
  ) {}

  async getPublicTenantContext(hostHeader: string | undefined) {
    if (!this.domainService) {
      return { mode: "PLATFORM_HOST", organisation: null };
    }
    const res = await this.domainService.resolveHost(hostHeader);
    if (res.mode === "TENANT_HOST") {
      return {
        mode: "TENANT_HOST",
        host: res.host,
        organisation: {
          id: res.organisation.id,
          name: res.organisation.name,
          displayName: res.organisation.displayName,
          slug: res.organisation.slug,
          status: res.organisation.status,
          branding: res.organisation.brandingJson,
        },
      };
    }
    return {
      mode: res.mode,
      host: res.host,
      organisation: null,
    };
  }

  async saveRegistrationDraft(input: RegistrationDraftSaveInput) {
    const slug = input.slug?.toLowerCase().trim() || null;
    if (slug && RESERVED_TENANT_SLUGS.has(slug)) {
      throw new BadRequestException({
        code: "RESERVED_SLUG",
        message: "This tenant slug is reserved",
      });
    }
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    return this.prisma.withPlatform(async (tx) => {
      if (slug) {
        const existingOrg = await tx.organisation.findUnique({ where: { slug } });
        if (existingOrg) {
          throw new ConflictException({
            code: "ORG_SLUG_TAKEN",
            message: "An organisation with this slug already exists",
          });
        }
      }

      if (input.draftToken) {
        const draftTokenHash = crypto
          .createHash("sha256")
          .update(input.draftToken.trim())
          .digest("hex");
        const existing = await tx.organisationRegistrationDraft.findUnique({
          where: { draftTokenHash },
        });
        if (existing && !existing.submittedOrgId && existing.expiresAt > new Date()) {
          const updated = await tx.organisationRegistrationDraft.update({
            where: { id: existing.id },
            data: {
              organisationName: input.organisationName ?? existing.organisationName,
              slug: slug ?? existing.slug,
              orgType: (input.orgType as OrgType | undefined) ?? existing.orgType,
              ownerEmail: input.ownerEmail?.toLowerCase().trim() ?? existing.ownerEmail,
              payloadJson: input.payload as Prisma.InputJsonValue,
              expiresAt,
            },
          });
          return {
            draftToken: input.draftToken,
            emailVerified: updated.emailVerified,
            expiresAt: updated.expiresAt,
          };
        }
      }

      const rawToken = crypto.randomBytes(24).toString("hex");
      const draftTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const created = await tx.organisationRegistrationDraft.create({
        data: {
          draftTokenHash,
          organisationName: input.organisationName ?? null,
          slug,
          orgType: (input.orgType as OrgType | undefined) ?? null,
          ownerEmail: input.ownerEmail?.toLowerCase().trim() ?? null,
          payloadJson: input.payload as Prisma.InputJsonValue,
          expiresAt,
        },
      });
      return {
        draftToken: rawToken,
        emailVerified: created.emailVerified,
        expiresAt: created.expiresAt,
      };
    });
  }

  async getRegistrationDraft(rawToken: string) {
    const draftTokenHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
    const draft = await this.prisma.withPlatform((tx) =>
      tx.organisationRegistrationDraft.findUnique({ where: { draftTokenHash } })
    );
    if (!draft || draft.submittedOrgId || draft.expiresAt < new Date()) {
      throw new NotFoundException({
        code: "DRAFT_NOT_FOUND",
        message: "Registration draft not found or expired",
      });
    }
    return {
      organisationName: draft.organisationName,
      slug: draft.slug,
      orgType: draft.orgType,
      ownerEmail: draft.ownerEmail,
      emailVerified: draft.emailVerified,
      payload: draft.payloadJson,
      expiresAt: draft.expiresAt,
    };
  }

  async sendDraftEmailVerification(rawToken: string) {
    const draftTokenHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = crypto.createHash("sha256").update(code).digest("hex");
    const verificationExpiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const draft = await this.prisma.withPlatform(async (tx) => {
      const existing = await tx.organisationRegistrationDraft.findUnique({
        where: { draftTokenHash },
      });
      if (!existing || existing.submittedOrgId || existing.expiresAt < new Date()) {
        throw new NotFoundException("Registration draft not found or expired");
      }
      if (!existing.ownerEmail) {
        throw new BadRequestException("Owner email must be saved on draft first");
      }
      return tx.organisationRegistrationDraft.update({
        where: { id: existing.id },
        data: {
          emailVerificationHash: codeHash,
          verificationExpiresAt,
        },
      });
    });

    const isProd = this.configService.get<string>("NODE_ENV") === "production";
    const smtpConfigured = Boolean(this.configService.get<string>("SMTP_HOST"));

    return {
      email: draft.ownerEmail,
      expiresAt: verificationExpiresAt,
      deliveryStatus: smtpConfigured ? "QUEUED" : "SMTP_UNCONFIGURED_DEV_PREVIEW",
      ...(!isProd && !smtpConfigured ? { devPreviewCode: code } : {}),
    };
  }

  async verifyDraftEmail(input: RegistrationDraftVerifyEmailInput) {
    const draftTokenHash = crypto.createHash("sha256").update(input.draftToken.trim()).digest("hex");
    const codeHash = crypto.createHash("sha256").update(input.code.trim()).digest("hex");

    const updated = await this.prisma.withPlatform(async (tx) => {
      const existing = await tx.organisationRegistrationDraft.findUnique({
        where: { draftTokenHash },
      });
      if (!existing || existing.submittedOrgId || existing.expiresAt < new Date()) {
        throw new NotFoundException("Registration draft not found or expired");
      }
      if (
        !existing.emailVerificationHash ||
        !existing.verificationExpiresAt ||
        existing.verificationExpiresAt < new Date()
      ) {
        throw new BadRequestException({
          code: "VERIFICATION_CODE_EXPIRED",
          message: "Verification code expired or was not requested",
        });
      }
      const expected = Buffer.from(existing.emailVerificationHash, "hex");
      const actual = Buffer.from(codeHash, "hex");
      if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
        throw new BadRequestException({
          code: "INVALID_VERIFICATION_CODE",
          message: "Invalid verification code",
        });
      }
      return tx.organisationRegistrationDraft.update({
        where: { id: existing.id },
        data: {
          emailVerified: true,
          emailVerificationHash: null,
        },
      });
    });

    return { emailVerified: updated.emailVerified, ownerEmail: updated.ownerEmail };
  }

  async registerOrganisation(input: RegisterOrganisationInput, ipAddress?: string) {
    const email = normalizeEmail(input.ownerEmail);
    const slug = input.slug.toLowerCase().trim();
    if (RESERVED_TENANT_SLUGS.has(slug)) {
      throw new BadRequestException({
        code: "RESERVED_SLUG",
        message: "This tenant slug is reserved and cannot be registered",
      });
    }

    validatePasswordStrength(input.password);
    const passwordHash = await hashPassword(input.password);
    const phoneNormalized = input.ownerPhone ? normalizePhone(input.ownerPhone) : null;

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
          emailNormalized: email,
          phone: input.ownerPhone,
          phoneNormalized,
          displayName: input.ownerFullName,
          passwordHash,
          passwordChangedAt: new Date(),
          emailVerified: false,
          status: UserStatus.ACTIVE,
          profile: {
            create: {
              fullName: input.ownerFullName,
              preferredLocale: "en-IN",
              timezone: "Asia/Kolkata",
            },
          },
          passwordHistory: {
            create: { passwordHash },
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

      const initialStatus = input.submitForReview
        ? OrgStatus.PENDING_VERIFICATION
        : OrgStatus.TRIAL;

      const org = await tx.organisation.create({
        data: {
          name: input.organisationName,
          displayName: input.displayName?.trim() || input.organisationName,
          legalName: input.legalName?.trim() || null,
          slug,
          orgType: input.orgType as OrgType,
          businessType: input.businessType?.trim() || null,
          registrationNumber: input.registrationNumber?.trim() || null,
          gstin: input.gstin || null,
          pan: input.pan || null,
          registeredAddressJson: input.registeredAddress
            ? (input.registeredAddress as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          operationalAddressJson: input.operationalAddress
            ? (input.operationalAddress as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          officialEmail: input.officialEmail || email,
          officialPhone: input.officialPhone || input.ownerPhone || null,
          website: input.website || null,
          contactPersonName: input.contactPersonName?.trim() || input.ownerFullName,
          description: input.description?.trim() || null,
          expectedPropertyCount: input.expectedPropertyCount ?? null,
          expectedUserCount: input.expectedUserCount ?? null,
          operationalScale: input.operationalScale?.trim() || null,
          kycStatus: input.submitForReview ? "PENDING_REVIEW" : "NOT_SUBMITTED",
          status: initialStatus,
          createdBy: user.id,
        },
      });

      if (this.domainService) {
        await this.domainService.ensureSubdomainForOrganisation(
          tx,
          org.id,
          org.slug,
          user.id,
          initialStatus !== OrgStatus.PENDING_VERIFICATION
        );
      }

      await tx.organisationLifecycleEvent.create({
        data: {
          tenantId: org.id,
          fromStatus: null,
          toStatus: initialStatus,
          actorId: user.id,
          reason: input.submitForReview
            ? "Organisation submitted for KYC and platform verification"
            : "Self-service organisation onboarding started on 14-day trial",
        },
      });

      if (input.draftToken) {
        const draftHash = crypto
          .createHash("sha256")
          .update(input.draftToken.trim())
          .digest("hex");
        await tx.organisationRegistrationDraft.updateMany({
          where: { draftTokenHash: draftHash, submittedOrgId: null },
          data: { submittedOrgId: org.id },
        });
      }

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

  async login(
    input: LoginInput,
    ipAddress?: string,
    userAgent?: string,
    hostHeader?: string
  ) {
    const rawIdentifier = (input.identifier ?? input.email ?? "").trim();
    const isEmail = rawIdentifier.includes("@");
    const emailNorm = isEmail ? normalizeEmail(rawIdentifier) : "";
    const phoneNorm = !isEmail ? normalizePhone(rawIdentifier) : "";

    const user = await this.prisma.withPlatform(async (tx) => {
      if (isEmail) {
        return tx.user.findFirst({
          where: {
            OR: [{ emailNormalized: emailNorm }, { email: emailNorm }],
          },
          include: {
            profile: true,
            memberships: {
              where: { status: "ACTIVE" },
              include: { organisation: true },
            },
          },
        });
      }
      const matches = await tx.user.findMany({
        where: { phoneNormalized: phoneNorm, deletedAt: null },
        take: 2,
        include: {
          profile: true,
          memberships: {
            where: { status: "ACTIVE" },
            include: { organisation: true },
          },
        },
      });
      // Ambiguous phone match fails safely without exposing accounts
      return matches.length === 1 ? matches[0] : null;
    });

    if (!user || user.deletedAt) {
      await this.prisma.withPlatform((tx) =>
        tx.loginAuditLog.create({
          data: {
            email: rawIdentifier.slice(0, 255),
            success: false,
            reason: "USER_NOT_FOUND",
            ipAddress,
            userAgent,
          },
        })
      );
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid credentials",
      });
    }

    if (user.status === UserStatus.INVITED || user.status === UserStatus.PENDING_ACTIVATION) {
      await this.prisma.withUser(user.id, (tx) =>
        tx.loginAuditLog.create({
          data: {
            userId: user.id,
            email: user.email,
            success: false,
            reason: "ACCOUNT_ACTIVATION_REQUIRED",
            ipAddress,
            userAgent,
          },
        })
      );
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid credentials or account activation pending",
      });
    }

    if (
      user.status === UserStatus.SUSPENDED ||
      user.status === UserStatus.DISABLED ||
      user.status === UserStatus.DEACTIVATED
    ) {
      await this.prisma.withUser(user.id, (tx) =>
        tx.loginAuditLog.create({
          data: {
            userId: user.id,
            email: user.email,
            success: false,
            reason: `ACCOUNT_${user.status}`,
            ipAddress,
            userAgent,
          },
        })
      );
      throw new ForbiddenException({
        code: "ACCOUNT_INACTIVE",
        message: `Account is currently ${user.status.toLowerCase()}. Contact your administrator.`,
      });
    }

    // Enforce progressive cooldown lock
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpException(
        {
          code: "ACCOUNT_LOCKED",
          message: "Too many failed sign-in attempts. Please wait 15 minutes or reset your password.",
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const passwordValid = await verifyPassword(user.passwordHash, input.password);
    if (!passwordValid) {
      const nextFailures = user.failedLoginCount + 1;
      const shouldLock = nextFailures >= 5;
      const lockedUntil = shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null;

      await this.prisma.withPlatform(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: {
            failedLoginCount: nextFailures,
            lastFailedLoginAt: new Date(),
            ...(shouldLock ? { lockedUntil, status: UserStatus.LOCKED } : {}),
          },
        });
        await tx.loginAuditLog.create({
          data: {
            userId: user.id,
            email: user.email,
            success: false,
            reason: shouldLock ? "ACCOUNT_LOCKED_MAX_FAILURES" : "INVALID_PASSWORD",
            ipAddress,
            userAgent,
          },
        });
      });

      if (shouldLock) {
        await this.auditService.record({
          actorId: user.id,
          action: "ACCOUNT_LOCKED",
          entityType: "User",
          entityId: user.id,
          metadata: { failedLoginCount: nextFailures },
          ipAddress,
        });
        await this.authNotifications.sendInAppSecurityAlert(
          user.id,
          "Account temporarily locked",
          "5 failed sign-in attempts detected. Account sign-in is temporarily locked for 15 minutes."
        );
        throw new HttpException(
          {
            code: "ACCOUNT_LOCKED",
            message: "Too many failed sign-in attempts. Account temporarily locked for 15 minutes.",
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid credentials",
      });
    }

    let hostTenantId: string | null = null;
    if (hostHeader && this.domainService) {
      const hostRes = await this.domainService.resolveHost(hostHeader);
      if (hostRes.mode === "UNKNOWN_HOST") {
        throw new ForbiddenException({
          code: "UNKNOWN_TENANT_HOST",
          message: "Unknown tenant domain",
        });
      }
      if (hostRes.mode === "UNVERIFIED_HOST") {
        throw new ForbiddenException({
          code: "UNVERIFIED_TENANT_DOMAIN",
          message: "Tenant domain is unverified or disabled",
        });
      }
      if (hostRes.mode === "TENANT_HOST") {
        const isMember = user.memberships.some((m) => m.tenantId === hostRes.tenantId);
        if (!isMember) {
          throw new ForbiddenException({
            code: "TENANT_ACCESS_DENIED",
            message: "Account does not belong to this domain's organisation",
          });
        }
        hostTenantId = hostRes.tenantId;
      }
    }

    let mfaCompletedAt: Date | null = null;
    if (user.mfaEnabled) {
      if (!input.mfaCode) {
        const challengeRaw = crypto.randomBytes(32).toString("hex");
        const challengeTokenHash = crypto.createHash("sha256").update(challengeRaw).digest("hex");
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
        await this.prisma.withPlatform((tx) =>
          tx.mfaChallenge.create({
            data: {
              userId: user.id,
              challengeTokenHash,
              tenantId: hostTenantId,
              authMethod: isEmail ? "PASSWORD" : "PHONE_PASSWORD",
              expiresAt,
              ipAddress,
              userAgent,
            },
          })
        );
        throw new UnauthorizedException({
          code: "MFA_REQUIRED",
          message: "6-digit MFA code or recovery code is required",
          details: { challengeToken: challengeRaw, expiresAt },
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
        await this.prisma.withUser(user.id, (tx) =>
          tx.loginAuditLog.create({
            data: {
              userId: user.id,
              email: user.email,
              success: false,
              reason: "INVALID_MFA",
              ipAddress,
              userAgent,
            },
          })
        );
        await this.auditService.record({
          actorId: user.id,
          action: "MFA_CHALLENGE_FAILED",
          entityType: "User",
          entityId: user.id,
          ipAddress,
        });
        throw new UnauthorizedException({
          code: "INVALID_MFA",
          message: "Invalid MFA verification code",
        });
      }
      mfaCompletedAt = new Date();
      if (usedRecovery) {
        await this.auditService.record({
          actorId: user.id,
          action: "MFA_RECOVERY_CODE_USED",
          entityType: "User",
          entityId: user.id,
          ipAddress,
        });
      }
    }

    const updatedHash = needsPasswordRehash(user.passwordHash)
      ? await hashPassword(input.password)
      : undefined;

    await this.prisma.withPlatform(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          failedLoginCount: 0,
          lockedUntil: null,
          ...(user.status === UserStatus.LOCKED ? { status: UserStatus.ACTIVE } : {}),
          ...(updatedHash ? { passwordHash: updatedHash } : {}),
        },
      });
      await tx.loginAuditLog.create({
        data: {
          userId: user.id,
          email: user.email,
          success: true,
          ipAddress,
          userAgent,
        },
      });
    });

    const tokens = await this.sessionSecurity.issueSessionTokens({
      userId: user.id,
      email: user.email,
      isPlatformUser: user.isPlatformUser,
      ipAddress,
      userAgent,
      activeTenantId: hostTenantId,
      deviceName: input.deviceName,
      deviceId: input.deviceId,
      authMethod: isEmail ? "PASSWORD" : "PHONE_PASSWORD",
      mfaCompletedAt,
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

  async completeMfaChallenge(
    input: MfaChallengeInput,
    ipAddress?: string,
    userAgent?: string
  ) {
    const challengeHash = crypto
      .createHash("sha256")
      .update(input.challengeToken.trim())
      .digest("hex");

    const challenge = await this.prisma.withPlatform((tx) =>
      tx.mfaChallenge.findUnique({
        where: { challengeTokenHash: challengeHash },
        include: {
          user: {
            include: {
              profile: true,
              memberships: {
                where: { status: "ACTIVE" },
                include: { organisation: true },
              },
            },
          },
        },
      })
    );

    if (
      !challenge ||
      challenge.completedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.user.status !== UserStatus.ACTIVE ||
      challenge.user.deletedAt
    ) {
      throw new UnauthorizedException({
        code: "INVALID_MFA_CHALLENGE",
        message: "MFA challenge is invalid, expired, or already completed.",
      });
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new HttpException(
        { code: "MFA_MAX_ATTEMPTS", message: "Maximum MFA attempts exceeded. Sign in again." },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const encKey = this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY");
    const secret = decryptSecret(challenge.user.mfaSecretEnc!, encKey);
    let mfaOk = verifyTotp(secret, input.code);
    let usedRecovery = false;
    if (!mfaOk) {
      usedRecovery = await this.consumeRecoveryCode(challenge.userId, input.code);
      mfaOk = usedRecovery;
    }

    if (!mfaOk) {
      await this.prisma.withPlatform((tx) =>
        tx.mfaChallenge.update({
          where: { id: challenge.id },
          data: { attempts: { increment: 1 } },
        })
      );
      await this.auditService.record({
        actorId: challenge.userId,
        action: "MFA_CHALLENGE_FAILED",
        entityType: "User",
        entityId: challenge.userId,
        ipAddress,
      });
      throw new UnauthorizedException({
        code: "INVALID_MFA",
        message: "Invalid MFA verification code",
      });
    }

    const claimed = await this.prisma.withPlatform((tx) =>
      tx.mfaChallenge.updateMany({
        where: { id: challenge.id, completedAt: null, expiresAt: { gt: new Date() } },
        data: { completedAt: new Date() },
      })
    );
    if (claimed.count !== 1) {
      throw new UnauthorizedException({
        code: "INVALID_MFA_CHALLENGE",
        message: "MFA challenge has already been completed.",
      });
    }

    if (usedRecovery) {
      await this.auditService.record({
        actorId: challenge.userId,
        action: "MFA_RECOVERY_CODE_USED",
        entityType: "User",
        entityId: challenge.userId,
        ipAddress,
      });
    }

    await this.prisma.withPlatform(async (tx) => {
      await tx.user.update({
        where: { id: challenge.userId },
        data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null },
      });
      await tx.loginAuditLog.create({
        data: {
          userId: challenge.userId,
          email: challenge.user.email,
          success: true,
          ipAddress,
          userAgent,
        },
      });
    });

    const tokens = await this.sessionSecurity.issueSessionTokens({
      userId: challenge.user.id,
      email: challenge.user.email,
      isPlatformUser: challenge.user.isPlatformUser,
      ipAddress,
      userAgent,
      activeTenantId: challenge.tenantId,
      deviceName: input.deviceName,
      deviceId: input.deviceId,
      authMethod: challenge.authMethod,
      mfaCompletedAt: new Date(),
    });

    return {
      ...tokens,
      user: {
        id: challenge.user.id,
        email: challenge.user.email,
        fullName: challenge.user.profile?.fullName ?? challenge.user.email,
        isPlatformUser: challenge.user.isPlatformUser,
        mfaEnabled: challenge.user.mfaEnabled,
      },
      organisations: challenge.user.memberships.map((m) => ({
        id: m.organisation.id,
        name: m.organisation.name,
        slug: m.organisation.slug,
        status: m.organisation.status,
      })),
    };
  }

  async deactivateAccount(
    userId: string,
    currentPassword: string,
    reason?: string,
  ) {
    const user = await this.prisma.withUser(userId, (tx) =>
      tx.user.findUnique({ where: { id: userId } })
    );
    if (!user || user.deletedAt) {
      throw new NotFoundException("Account not found.");
    }
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new UnauthorizedException({
        code: "INVALID_PASSWORD",
        message: "Current password is incorrect.",
      });
    }

    await this.prisma.withPlatform((tx) =>
      tx.user.update({
        where: { id: userId },
        data: {
          status: UserStatus.DEACTIVATED,
          deactivatedAt: new Date(),
          suspensionReason: reason ?? "Self-deactivation requested",
        },
      })
    );
    await this.sessionSecurity.revokeAllUserSessions(userId, "ACCOUNT_DEACTIVATED");
    await this.auditService.record({
      tenantId: null,
      actorId: userId,
      action: "ACCOUNT_DEACTIVATED",
      entityType: "User",
      entityId: userId,
      metadata: { reason: reason ?? null },
    });
    return { deactivated: true };
  }

  async changePassword(
    userId: string,
    currentSessionId: string | undefined,
    input: ChangePasswordInput,
    ipAddress?: string
  ) {
    validatePasswordStrength(input.newPassword);
    const user = await this.prisma.withPlatform((tx) =>
      tx.user.findUnique({
        where: { id: userId },
        include: {
          passwordHistory: {
            orderBy: { createdAt: "desc" },
            take: 5,
          },
        },
      })
    );
    if (!user || user.deletedAt) {
      throw new NotFoundException("User not found");
    }

    const currentValid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!currentValid) {
      throw new BadRequestException({
        code: "INVALID_CURRENT_PASSWORD",
        message: "Current password is incorrect",
      });
    }

    for (const prevHash of [user.passwordHash, ...user.passwordHistory.map((h) => h.passwordHash)]) {
      if (await verifyPassword(prevHash, input.newPassword)) {
        throw new BadRequestException({
          code: "PASSWORD_REUSE_NOT_ALLOWED",
          message: "New password cannot match your current or recently used passwords",
        });
      }
    }

    const nextHash = await hashPassword(input.newPassword);
    await this.prisma.withPlatform(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: nextHash, passwordChangedAt: new Date() },
      });
      await tx.passwordHistory.create({
        data: { userId, passwordHash: nextHash },
      });
    });

    if (input.revokeOtherSessions !== false) {
      await this.sessionSecurity.revokeAllUserSessions(
        userId,
        "PASSWORD_CHANGED",
        currentSessionId
      );
    }

    await this.auditService.record({
      actorId: userId,
      action: "PASSWORD_CHANGED",
      entityType: "User",
      entityId: userId,
      ipAddress,
    });
    await this.authNotifications.sendInAppSecurityAlert(
      userId,
      "Password changed",
      "Your account password was changed cleanly."
    );

    return { changed: true };
  }

  async getMfaStatus(userId: string) {
    const [user, remaining] = await Promise.all([
      this.prisma.withPlatform((tx) =>
        tx.user.findUnique({
          where: { id: userId },
          select: { mfaEnabled: true, mfaPendingAt: true },
        })
      ),
      this.prisma.withPlatform((tx) =>
        tx.mfaRecoveryCode.count({ where: { userId, usedAt: null } })
      ),
    ]);
    return {
      mfaEnabled: user?.mfaEnabled ?? false,
      pendingEnrollment: Boolean(user?.mfaPendingAt),
      recoveryCodesRemaining: remaining,
    };
  }

  async refresh(refreshToken: string, ipAddress?: string, userAgent?: string) {
    return this.sessionSecurity.refresh(refreshToken, ipAddress, userAgent);
  }

  async logout(refreshToken: string | undefined, actorId: string, sessionId?: string) {
    return this.sessionSecurity.revokeSessionByTokenOrId({
      actorId,
      refreshToken,
      sessionId,
    });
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

    const recoveryCodes = await this.prisma.withUser(userId, async (tx) => {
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

    const revoked = await this.prisma.withUser(userId, async (tx) => {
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

    const codes = await this.prisma.withUser(userId, async (tx) => {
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
    const res = await this.prisma.withUser(userId, (tx) =>
      tx.mfaRecoveryCode.updateMany({
        where: { userId, codeHash: hash, usedAt: null },
        data: { usedAt: new Date() },
      })
    );
    return res.count === 1;
  }

  async getMe(authContext: ServerAuthContext) {
    const memberships = await this.prisma.withPlatform(async (tx) =>
      tx.organisationMember.findMany({
        where: { userId: authContext.userId, status: UserStatus.ACTIVE },
        include: { organisation: true },
      })
    );

    const userRecord = await this.prisma.withPlatform((tx) =>
      tx.user.findUnique({
        where: { id: authContext.userId },
        select: {
          mfaEnabled: true,
          emailVerified: true,
          phone: true,
          phoneVerified: true,
          displayName: true,
          passwordChangedAt: true,
          status: true,
        },
      })
    );

    return {
      user: {
        id: authContext.userId,
        email: authContext.email,
        fullName: authContext.fullName,
        displayName: userRecord?.displayName ?? authContext.fullName,
        isPlatformUser: authContext.isPlatformUser,
        mfaEnabled: userRecord?.mfaEnabled ?? false,
        emailVerified: userRecord?.emailVerified ?? false,
        phone: userRecord?.phone ?? null,
        phoneVerified: userRecord?.phoneVerified ?? false,
        passwordChangedAt: userRecord?.passwordChangedAt ?? null,
        status: userRecord?.status ?? "ACTIVE",
      },
      currentSessionId: authContext.sessionId ?? null,
      activeTenantId: authContext.activeTenantId,
      activePropertyId: authContext.activePropertyId,
      roles: authContext.roles,
      permissions: authContext.permissions,
      allowedPropertyIds: authContext.allowedPropertyIds,
      allowedUnitIds: authContext.allowedUnitIds,
      allowedDepartmentIds: authContext.allowedDepartmentIds,
      isSelfScopedOnly: authContext.isSelfScopedOnly,
      isAssignedResourceOnly: authContext.isAssignedResourceOnly,
      delegationCount: authContext.delegationCount,
      organisations: memberships.map((m) => ({
        id: m.organisation.id,
        name: m.organisation.name,
        displayName: m.organisation.displayName,
        slug: m.organisation.slug,
        orgType: m.organisation.orgType,
        status: m.organisation.status,
        kycStatus: m.organisation.kycStatus,
        brandingJson: m.organisation.brandingJson,
        defaultLocale: m.organisation.defaultLocale,
        defaultCurrency: m.organisation.defaultCurrency,
        defaultTimezone: m.organisation.defaultTimezone,
        dateFormat: m.organisation.dateFormat,
        timeFormat: m.organisation.timeFormat,
        numberFormat: m.organisation.numberFormat,
      })),
    };
  }

  async switchOrganisation(
    authContext: ServerAuthContext,
    targetTenantId: string,
    ipAddress?: string,
    userAgent?: string
  ) {
    const membership = await this.prisma.withPlatform((tx) =>
      tx.organisationMember.findUnique({
        where: {
          tenantId_userId: {
            tenantId: targetTenantId,
            userId: authContext.userId,
          },
        },
        include: { organisation: true },
      })
    );

    if (!membership || membership.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException({
        code: "TENANT_ACCESS_DENIED",
        message: "You do not have active membership in the requested organisation",
      });
    }

    if (
      membership.organisation.status === OrgStatus.CANCELLED ||
      membership.organisation.status === OrgStatus.REJECTED ||
      membership.organisation.status === OrgStatus.CLOSED
    ) {
      throw new ForbiddenException({
        code: "ORGANISATION_INACTIVE",
        message: `Organisation is currently ${membership.organisation.status}`,
      });
    }

    if (authContext.sessionId) {
      await this.prisma.withPlatform((tx) =>
        tx.userSession.updateMany({
          where: { id: authContext.sessionId, userId: authContext.userId, revokedAt: null },
          data: { activeTenantId: targetTenantId },
        })
      );
    }

    const rotated = await this.sessionSecurity.issueSessionTokens({
      userId: authContext.userId,
      email: authContext.email,
      isPlatformUser: authContext.isPlatformUser,
      ipAddress,
      userAgent,
      activeTenantId: targetTenantId,
      parentSessionId: authContext.sessionId ?? null,
    });

    if (authContext.sessionId) {
      await this.prisma.withPlatform((tx) =>
        tx.userSession.updateMany({
          where: { id: authContext.sessionId, userId: authContext.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        })
      );
      this.realtime.revokeSession(
        authContext.userId,
        authContext.sessionId,
        Number(this.configService.get<string>("JWT_ACCESS_TTL_SECONDS") ?? 900)
      );
    }

    await this.auditService.record({
      tenantId: targetTenantId,
      actorId: authContext.userId,
      action: "ORGANISATION_SWITCHED",
      entityType: "Organisation",
      entityId: targetTenantId,
      ipAddress,
    });

    return {
      ...rotated,
      activeTenantId: targetTenantId,
      organisation: {
        id: membership.organisation.id,
        name: membership.organisation.name,
        displayName: membership.organisation.displayName,
        slug: membership.organisation.slug,
        status: membership.organisation.status,
        brandingJson: membership.organisation.brandingJson,
      },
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
      if (
        !invitation ||
        invitation.revokedAt ||
        invitation.acceptedAt ||
        invitation.expiresAt < new Date()
      ) {
        throw new BadRequestException({
          code: "INVALID_INVITATION",
          message: "Invitation token is invalid, revoked, already used, or expired",
        });
      }
      if (
        invitation.organisation.status === OrgStatus.SUSPENDED ||
        invitation.organisation.status === OrgStatus.CANCELLED ||
        invitation.organisation.status === OrgStatus.CLOSED ||
        invitation.organisation.status === OrgStatus.REJECTED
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
        validatePasswordStrength(input.password);
        const passwordHash = await hashPassword(input.password);
        user = await tx.user.create({
          data: {
            email,
            emailNormalized: email,
            emailVerified: true,
            emailVerifiedAt: new Date(),
            passwordHash,
            passwordChangedAt: new Date(),
            status: UserStatus.ACTIVE,
            passwordHistory: {
              create: { passwordHash },
            },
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

      const targetScopeType: ScopeType =
        invitation.scopeType ??
        (invitation.unitId
          ? ScopeType.UNIT
          : invitation.departmentId
            ? ScopeType.DEPARTMENT
            : invitation.businessUnitId
              ? ScopeType.BUSINESS_UNIT
              : invitation.propertyId
                ? ScopeType.PROPERTY
                : ScopeType.ORGANISATION);

      const targetScopeEntityId: string =
        targetScopeType === ScopeType.UNIT
          ? invitation.unitId!
          : targetScopeType === ScopeType.DEPARTMENT
            ? invitation.departmentId!
            : targetScopeType === ScopeType.BUSINESS_UNIT
              ? invitation.businessUnitId!
              : targetScopeType === ScopeType.PROPERTY
                ? invitation.propertyId!
                : invitation.tenantId;

      if (!existingAssignment) {
        await tx.userRoleAssignment.create({
          data: {
            tenantId: invitation.tenantId,
            userId: user.id,
            roleId: role.id,
            assignedBy: invitation.createdBy,
            scopes: {
              create: {
                tenantId: invitation.tenantId,
                scopeType: targetScopeType,
                scopeEntityId: targetScopeEntityId,
              },
            },
          },
        });
      } else {
        const duplicateScope = await tx.accessScope.findFirst({
          where: {
            assignmentId: existingAssignment.id,
            scopeType: targetScopeType,
            scopeEntityId: targetScopeEntityId,
          },
        });
        if (!duplicateScope) {
          await tx.accessScope.create({
            data: {
              tenantId: invitation.tenantId,
              assignmentId: existingAssignment.id,
              scopeType: targetScopeType,
              scopeEntityId: targetScopeEntityId,
            },
          });
        }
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

    const tokens = await this.sessionSecurity.issueSessionTokens({
      userId: accepted.user.id,
      email: accepted.user.email,
      isPlatformUser: accepted.user.isPlatformUser,
      ipAddress,
      userAgent,
      activeTenantId: accepted.invitation.tenantId,
      authMethod: "INVITATION",
    });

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
}
