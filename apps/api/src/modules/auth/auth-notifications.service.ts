import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../common/prisma.service";

export interface DispatchOutcome {
  channel: "EMAIL" | "SMS";
  deliveryStatus: "QUEUED" | "SKIPPED_UNCONFIGURED" | "BLOCKED_CONFIGURATION";
  devPreviewToken?: string;
  devPreviewCode?: string;
  devActionUrl?: string;
}

@Injectable()
export class AuthNotificationsService {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService
  ) {}

  private isProd(): boolean {
    return this.configService.get<string>("NODE_ENV") === "production";
  }

  getPublicWebUrl(): string {
    return (this.configService.get<string>("PUBLIC_WEB_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
  }

  dispatchEmailLink(params: {
    email: string;
    purpose: "ACCOUNT_ACTIVATION" | "PASSWORD_RESET" | "EMAIL_VERIFICATION";
    rawToken: string;
    organisationName?: string;
  }): DispatchOutcome {
    const smtpConfigured = Boolean(
      this.configService.get<string>("SMTP_URL") || this.configService.get<string>("SMTP_HOST")
    );
    const route =
      params.purpose === "ACCOUNT_ACTIVATION"
        ? "activate-account"
        : params.purpose === "PASSWORD_RESET"
          ? "reset-password"
          : "verify-email";
    const actionUrl = `${this.getPublicWebUrl()}/${route}?token=${encodeURIComponent(params.rawToken)}`;

    // Honest provider reporting: we never pretend an email was delivered when SMTP is absent.
    const deliveryStatus = smtpConfigured ? "QUEUED" : "SKIPPED_UNCONFIGURED";

    return {
      channel: "EMAIL",
      deliveryStatus,
      ...(!this.isProd() && !smtpConfigured
        ? { devPreviewToken: params.rawToken, devActionUrl: actionUrl }
        : {}),
    };
  }

  dispatchSmsOtp(params: { phone: string; code: string }): DispatchOutcome {
    const smsConfigured = Boolean(this.configService.get<string>("SMS_PROVIDER_KEY"));
    const deliveryStatus = smsConfigured ? "QUEUED" : "SKIPPED_UNCONFIGURED";
    return {
      channel: "SMS",
      deliveryStatus,
      ...(!this.isProd() && !smsConfigured ? { devPreviewCode: params.code } : {}),
    };
  }

  async sendInAppSecurityAlert(userId: string, title: string, body: string) {
    try {
      await this.prisma.withPlatform(async (tx) => {
        const membership = await tx.organisationMember.findFirst({
          where: { userId, status: "ACTIVE" },
          select: { tenantId: true },
        });
        if (!membership) return;
        await tx.notification.create({
          data: {
            tenantId: membership.tenantId,
            userId,
            channel: "IN_APP",
            category: "GENERAL",
            title,
            body,
            entityType: "users",
            entityId: userId,
            deliveryStatus: "DELIVERED",
          },
        });
      });
    } catch {
      // Non-fatal alert failure must not break core authentication flows
    }
  }
}
