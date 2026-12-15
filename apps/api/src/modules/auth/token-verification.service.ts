import crypto from "crypto";
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import { AccountTokenPurpose, OtpChannel, Prisma, UserStatus } from "@facility360/database";
import {
  CompleteActivationInput,
  ResetPasswordInput,
  VerifyPhoneOtpInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { AuditService } from "../audit/audit.service";
import { AuthNotificationsService } from "./auth-notifications.service";
import {
  hashPassword,
  normalizeEmail,
  normalizePhone,
  validatePasswordStrength,
  verifyPassword,
} from "./password-policy.util";
import { SessionSecurityService } from "./session-security.service";

@Injectable()
export class TokenVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly authNotifications: AuthNotificationsService,
    private readonly sessionSecurity: SessionSecurityService
  ) {}

  async createActionToken(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      tenantId?: string | null;
      purpose: AccountTokenPurpose;
      targetEmail?: string;
      ttlHours?: number;
      createdBy?: string | null;
      metadata?: Record<string, unknown>;
    }
  ) {
    // Revoke any previous unused tokens for the same user + purpose
    await tx.accountActionToken.updateMany({
      where: {
        userId: params.userId,
        purpose: params.purpose,
        consumedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + (params.ttlHours ?? 72) * 60 * 60 * 1000);

    await tx.accountActionToken.create({
      data: {
        userId: params.userId,
        tenantId: params.tenantId ?? null,
        purpose: params.purpose,
        targetEmail: params.targetEmail ?? null,
        tokenHash,
        expiresAt,
        createdBy: params.createdBy ?? null,
        metadataJson: (params.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });

    return { rawToken, expiresAt };
  }

  async issueActivationForUser(params: {
    userId: string;
    email: string;
    tenantId?: string | null;
    organisationName?: string;
    createdBy?: string | null;
  }) {
    const issued = await this.prisma.withPlatform((tx) =>
      this.createActionToken(tx, {
        userId: params.userId,
        tenantId: params.tenantId,
        purpose: AccountTokenPurpose.ACCOUNT_ACTIVATION,
        targetEmail: params.email,
        ttlHours: 72,
        createdBy: params.createdBy,
      })
    );

    const dispatch = this.authNotifications.dispatchEmailLink({
      email: params.email,
      purpose: "ACCOUNT_ACTIVATION",
      rawToken: issued.rawToken,
      organisationName: params.organisationName,
    });

    await this.auditService.record({
      tenantId: params.tenantId ?? null,
      actorId: params.createdBy ?? params.userId,
      action: "ACCOUNT_ACTIVATION_ISSUED",
      entityType: "User",
      entityId: params.userId,
      metadata: { deliveryStatus: dispatch.deliveryStatus },
    });

    return { ...dispatch, expiresAt: issued.expiresAt };
  }

  async requestActivationResend(email: string, ipAddress?: string) {
    const emailNorm = normalizeEmail(email);
    const user = await this.prisma.withPlatform((tx) =>
      tx.user.findUnique({ where: { emailNormalized: emailNorm } })
    );

    // Generic response prevents account enumeration
    const generic = {
      accepted: true,
      message: "If this account awaits activation, a new activation link has been dispatched.",
    };

    if (
      !user ||
      user.deletedAt ||
      (user.status !== UserStatus.PENDING_ACTIVATION && user.status !== UserStatus.INVITED)
    ) {
      return generic;
    }

    const recent = await this.prisma.withPlatform((tx) =>
      tx.accountActionToken.findFirst({
        where: {
          userId: user.id,
          purpose: AccountTokenPurpose.ACCOUNT_ACTIVATION,
          createdAt: { gt: new Date(Date.now() - 60 * 1000) },
        },
      })
    );
    if (recent) {
      throw new HttpException(
        { code: "RATE_LIMITED", message: "Please wait 60 seconds before requesting another activation link." },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const outcome = await this.issueActivationForUser({
      userId: user.id,
      email: user.email,
    });

    await this.auditService.record({
      actorId: user.id,
      action: "ACCOUNT_ACTIVATION_RESENT",
      entityType: "User",
      entityId: user.id,
      ipAddress,
    });

    return { ...generic, ...outcome };
  }

  async validateActivationToken(rawToken: string) {
    const tokenHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
    const token = await this.prisma.withPlatform((tx) =>
      tx.accountActionToken.findUnique({
        where: { tokenHash },
        include: { user: { include: { profile: true } } },
      })
    );
    if (
      !token ||
      token.purpose !== AccountTokenPurpose.ACCOUNT_ACTIVATION ||
      token.consumedAt ||
      token.revokedAt ||
      token.expiresAt <= new Date()
    ) {
      throw new BadRequestException({
        code: "INVALID_ACTIVATION_TOKEN",
        message: "Activation link is invalid, expired, revoked, or already used.",
      });
    }
    return {
      valid: true,
      email: token.user.email,
      fullName: token.user.profile?.fullName ?? null,
      expiresAt: token.expiresAt,
    };
  }

  async completeActivation(input: CompleteActivationInput, ipAddress?: string) {
    validatePasswordStrength(input.password);
    const tokenHash = crypto.createHash("sha256").update(input.token.trim()).digest("hex");
    const newHash = await hashPassword(input.password);

    const activated = await this.prisma.withPlatform(async (tx) => {
      const token = await tx.accountActionToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
      if (
        !token ||
        token.purpose !== AccountTokenPurpose.ACCOUNT_ACTIVATION ||
        token.consumedAt ||
        token.revokedAt ||
        token.expiresAt <= new Date()
      ) {
        throw new BadRequestException({
          code: "INVALID_ACTIVATION_TOKEN",
          message: "Activation link is invalid, expired, revoked, or already used.",
        });
      }
      if (token.user.deletedAt || token.user.status === UserStatus.DISABLED || token.user.status === UserStatus.DEACTIVATED) {
        throw new BadRequestException({
          code: "ACCOUNT_DISABLED",
          message: "This account has been disabled and cannot be activated.",
        });
      }

      const claimed = await tx.accountActionToken.updateMany({
        where: { id: token.id, consumedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException({
          code: "TOKEN_ALREADY_CONSUMED",
          message: "Activation token has already been used.",
        });
      }

      const now = new Date();
      const user = await tx.user.update({
        where: { id: token.userId },
        data: {
          passwordHash: newHash,
          passwordChangedAt: now,
          status: UserStatus.ACTIVE,
          emailVerified: true,
          emailVerifiedAt: token.user.emailVerifiedAt ?? now,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });

      await tx.passwordHistory.create({
        data: { userId: user.id, passwordHash: newHash },
      });

      if (input.fullName?.trim()) {
        await tx.userProfile.updateMany({
          where: { userId: user.id },
          data: { fullName: input.fullName.trim() },
        });
      }

      await tx.consentRecord.create({
        data: {
          userId: user.id,
          purpose: "PLATFORM_PRIVACY_AND_TERMS",
          version: "1.0",
          accepted: true,
          ipAddress,
        },
      });

      return { user, tenantId: token.tenantId };
    });

    await this.auditService.record({
      tenantId: activated.tenantId,
      actorId: activated.user.id,
      action: "ACCOUNT_ACTIVATED",
      entityType: "User",
      entityId: activated.user.id,
      ipAddress,
    });

    return {
      activated: true,
      email: activated.user.email,
      status: activated.user.status,
    };
  }

  async forgotPassword(identifier: string, ipAddress?: string) {
    const trimmed = identifier.trim();
    const isEmail = trimmed.includes("@");
    const generic = {
      accepted: true,
      message: "If an eligible account matches that identifier, password reset instructions have been issued.",
    };

    const user = await this.prisma.withPlatform(async (tx) => {
      if (isEmail) {
        return tx.user.findUnique({ where: { emailNormalized: normalizeEmail(trimmed) } });
      }
      const phoneMatches = await tx.user.findMany({
        where: { phoneNormalized: normalizePhone(trimmed), deletedAt: null },
        take: 2,
      });
      return phoneMatches.length === 1 ? phoneMatches[0] : null;
    });

    if (
      !user ||
      user.deletedAt ||
      user.status === UserStatus.DISABLED ||
      user.status === UserStatus.DEACTIVATED ||
      user.status === UserStatus.SUSPENDED
    ) {
      return generic;
    }

    const recent = await this.prisma.withPlatform((tx) =>
      tx.accountActionToken.findFirst({
        where: {
          userId: user.id,
          purpose: AccountTokenPurpose.PASSWORD_RESET,
          createdAt: { gt: new Date(Date.now() - 60 * 1000) },
        },
      })
    );
    if (recent) {
      return generic; // Rate-limit silently without revealing account state
    }

    const issued = await this.prisma.withPlatform((tx) =>
      this.createActionToken(tx, {
        userId: user.id,
        purpose: AccountTokenPurpose.PASSWORD_RESET,
        targetEmail: user.email,
        ttlHours: 1,
      })
    );

    const dispatch = this.authNotifications.dispatchEmailLink({
      email: user.email,
      purpose: "PASSWORD_RESET",
      rawToken: issued.rawToken,
    });

    await this.auditService.record({
      actorId: user.id,
      action: "PASSWORD_RESET_REQUESTED",
      entityType: "User",
      entityId: user.id,
      metadata: { deliveryStatus: dispatch.deliveryStatus },
      ipAddress,
    });

    return {
      ...generic,
      deliveryStatus: dispatch.deliveryStatus,
      ...(dispatch.devPreviewToken ? { devPreviewToken: dispatch.devPreviewToken, devActionUrl: dispatch.devActionUrl } : {}),
    };
  }

  async validateResetToken(rawToken: string) {
    const tokenHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
    const token = await this.prisma.withPlatform((tx) =>
      tx.accountActionToken.findUnique({ where: { tokenHash } })
    );
    if (
      !token ||
      token.purpose !== AccountTokenPurpose.PASSWORD_RESET ||
      token.consumedAt ||
      token.revokedAt ||
      token.expiresAt <= new Date()
    ) {
      throw new BadRequestException({
        code: "INVALID_RESET_TOKEN",
        message: "Password reset link is invalid, expired, or already used.",
      });
    }
    return { valid: true, expiresAt: token.expiresAt };
  }

  async resetPassword(input: ResetPasswordInput, ipAddress?: string) {
    validatePasswordStrength(input.newPassword);
    const tokenHash = crypto.createHash("sha256").update(input.token.trim()).digest("hex");

    const updatedUser = await this.prisma.withPlatform(async (tx) => {
      const token = await tx.accountActionToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
      if (
        !token ||
        token.purpose !== AccountTokenPurpose.PASSWORD_RESET ||
        token.consumedAt ||
        token.revokedAt ||
        token.expiresAt <= new Date()
      ) {
        throw new BadRequestException({
          code: "INVALID_RESET_TOKEN",
          message: "Password reset token is invalid, expired, or already used.",
        });
      }

      const history = await tx.passwordHistory.findMany({
        where: { userId: token.userId },
        orderBy: { createdAt: "desc" },
        take: 5,
      });
      for (const prev of [token.user.passwordHash, ...history.map((h) => h.passwordHash)]) {
        if (await verifyPassword(prev, input.newPassword)) {
          throw new BadRequestException({
            code: "PASSWORD_REUSE_NOT_ALLOWED",
            message: "Cannot reuse your current or recent passwords.",
          });
        }
      }

      const claimed = await tx.accountActionToken.updateMany({
        where: { id: token.id, consumedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException({
          code: "TOKEN_ALREADY_CONSUMED",
          message: "Reset token has already been used.",
        });
      }

      const newHash = await hashPassword(input.newPassword);
      const user = await tx.user.update({
        where: { id: token.userId },
        data: {
          passwordHash: newHash,
          passwordChangedAt: new Date(),
          failedLoginCount: 0,
          lockedUntil: null,
          ...(token.user.status === UserStatus.LOCKED ? { status: UserStatus.ACTIVE } : {}),
        },
      });
      await tx.passwordHistory.create({ data: { userId: user.id, passwordHash: newHash } });
      return user;
    });

    await this.sessionSecurity.revokeAllUserSessions(updatedUser.id, "PASSWORD_RESET");
    await this.auditService.record({
      actorId: updatedUser.id,
      action: "PASSWORD_RESET_COMPLETED",
      entityType: "User",
      entityId: updatedUser.id,
      ipAddress,
    });
    await this.authNotifications.sendInAppSecurityAlert(
      updatedUser.id,
      "Password reset completed",
      "Your FACILITY360 password was reset and previous active sessions were revoked."
    );

    return { reset: true };
  }

  async startEmailVerification(userId: string, overrideEmail?: string) {
    const user = await this.prisma.withPlatform((tx) =>
      tx.user.findUnique({ where: { id: userId } })
    );
    if (!user) throw new BadRequestException("User not found");
    if (user.emailVerified && !overrideEmail) {
      return { alreadyVerified: true, email: user.email };
    }

    const recent = await this.prisma.withPlatform((tx) =>
      tx.accountActionToken.findFirst({
        where: {
          userId,
          purpose: AccountTokenPurpose.EMAIL_VERIFICATION,
          createdAt: { gt: new Date(Date.now() - 60 * 1000) },
        },
      })
    );
    if (recent) {
      throw new HttpException(
        { code: "RATE_LIMITED", message: "Please wait 60 seconds before requesting another email verification link." },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const targetEmail = overrideEmail ? normalizeEmail(overrideEmail) : user.email;
    const issued = await this.prisma.withPlatform((tx) =>
      this.createActionToken(tx, {
        userId,
        purpose: AccountTokenPurpose.EMAIL_VERIFICATION,
        targetEmail,
        ttlHours: 24,
      })
    );
    const dispatch = this.authNotifications.dispatchEmailLink({
      email: targetEmail,
      purpose: "EMAIL_VERIFICATION",
      rawToken: issued.rawToken,
    });
    return { alreadyVerified: false, email: targetEmail, ...dispatch };
  }

  async completeEmailVerification(rawToken: string, ipAddress?: string) {
    const tokenHash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
    const verified = await this.prisma.withPlatform(async (tx) => {
      const token = await tx.accountActionToken.findUnique({ where: { tokenHash } });
      if (
        !token ||
        token.purpose !== AccountTokenPurpose.EMAIL_VERIFICATION ||
        token.consumedAt ||
        token.revokedAt ||
        token.expiresAt <= new Date()
      ) {
        throw new BadRequestException({
          code: "INVALID_VERIFICATION_TOKEN",
          message: "Email verification link is invalid, expired, or already used.",
        });
      }
      const claimed = await tx.accountActionToken.updateMany({
        where: { id: token.id, consumedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException("Verification link has already been used.");
      }
      return tx.user.update({
        where: { id: token.userId },
        data: { emailVerified: true, emailVerifiedAt: new Date() },
      });
    });

    await this.auditService.record({
      actorId: verified.id,
      action: "EMAIL_VERIFIED",
      entityType: "User",
      entityId: verified.id,
      ipAddress,
    });
    return { emailVerified: true, email: verified.email };
  }

  async startPhoneVerification(userId: string, rawPhone: string, ipAddress?: string) {
    const phoneNorm = normalizePhone(rawPhone);
    const recent = await this.prisma.withPlatform((tx) =>
      tx.otpChallenge.findFirst({
        where: {
          identifier: phoneNorm,
          purpose: "PHONE_VERIFICATION",
          createdAt: { gt: new Date(Date.now() - 60 * 1000) },
        },
      })
    );
    if (recent) {
      throw new HttpException(
        { code: "OTP_COOLDOWN", message: "Please wait 60 seconds before requesting another OTP." },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = crypto.createHash("sha256").update(code).digest("hex");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this.prisma.withPlatform((tx) =>
      tx.otpChallenge.create({
        data: {
          userId,
          identifier: phoneNorm,
          channel: OtpChannel.PHONE_SMS,
          purpose: "PHONE_VERIFICATION",
          codeHash,
          maxAttempts: 5,
          expiresAt,
          ipAddress,
        },
      })
    );

    const dispatch = this.authNotifications.dispatchSmsOtp({ phone: phoneNorm, code });
    return { phone: phoneNorm, expiresAt, ...dispatch };
  }

  async verifyPhoneOtp(userId: string, input: VerifyPhoneOtpInput, ipAddress?: string) {
    const phoneNorm = normalizePhone(input.phone);
    const codeHash = crypto.createHash("sha256").update(input.code.trim()).digest("hex");

    const updated = await this.prisma.withPlatform(async (tx) => {
      const challenge = await tx.otpChallenge.findFirst({
        where: {
          userId,
          identifier: phoneNorm,
          purpose: "PHONE_VERIFICATION",
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!challenge) {
        throw new BadRequestException({
          code: "OTP_EXPIRED_OR_MISSING",
          message: "No active OTP challenge found for this phone number.",
        });
      }
      if (challenge.attempts >= challenge.maxAttempts) {
        throw new HttpException(
          { code: "OTP_MAX_ATTEMPTS", message: "Maximum OTP verification attempts exceeded. Request a new code." },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      const expected = Buffer.from(challenge.codeHash, "hex");
      const actual = Buffer.from(codeHash, "hex");
      const ok = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

      if (!ok) {
        await tx.otpChallenge.update({
          where: { id: challenge.id },
          data: { attempts: { increment: 1 } },
        });
        throw new BadRequestException({
          code: "INVALID_OTP",
          message: "Verification OTP is incorrect.",
        });
      }

      const claim = await tx.otpChallenge.updateMany({
        where: { id: challenge.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      if (claim.count !== 1) {
        throw new BadRequestException("OTP already consumed.");
      }

      return tx.user.update({
        where: { id: userId },
        data: {
          phone: phoneNorm,
          phoneNormalized: phoneNorm,
          phoneVerified: true,
          phoneVerifiedAt: new Date(),
        },
      });
    });

    await this.auditService.record({
      actorId: userId,
      action: "PHONE_VERIFIED",
      entityType: "User",
      entityId: userId,
      ipAddress,
    });
    return { phoneVerified: true, phone: updated.phone };
  }
}
