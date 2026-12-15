import crypto from "crypto";
import { resolveTxt } from "node:dns/promises";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DomainVerificationStatus,
  OrgStatus,
  Prisma,
  TenantDomainType,
} from "@facility360/database";
import {
  DEFAULT_PLATFORM_BASE_DOMAIN,
  isPlatformHost,
  isReservedDomain,
  isReservedSlug,
  normalizeHost,
} from "@facility360/tenancy";
import { CreateTenantDomainInput } from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { AuditService } from "../audit/audit.service";

export type HostResolutionResult =
  | { mode: "PLATFORM_HOST"; host: string | null }
  | { mode: "INVALID_HOST"; host: string | null }
  | { mode: "UNKNOWN_HOST"; host: string }
  | { mode: "UNVERIFIED_HOST"; host: string; status: string; tenantId: string | null }
  | {
      mode: "TENANT_HOST";
      host: string;
      tenantId: string;
      organisation: {
        id: string;
        name: string;
        displayName: string | null;
        slug: string;
        status: OrgStatus;
        brandingJson: Prisma.JsonValue | null;
      };
      domainId: string | null;
    };

@Injectable()
export class TenantDomainService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService
  ) {}

  getBaseDomain(): string {
    return (
      normalizeHost(this.configService.get<string>("APP_BASE_DOMAIN")) ??
      DEFAULT_PLATFORM_BASE_DOMAIN
    );
  }

  getTlsMode(): "PROXY_MANAGED" | "UNCONFIGURED" {
    const mode = (this.configService.get<string>("DOMAIN_TLS_MODE") ?? "UNCONFIGURED").toUpperCase();
    return mode === "PROXY_MANAGED" ? "PROXY_MANAGED" : "UNCONFIGURED";
  }

  async ensureSubdomainForOrganisation(
    tx: Prisma.TransactionClient,
    tenantId: string,
    slug: string,
    actorId?: string | null,
    isActive = true
  ) {
    const baseDomain = this.getBaseDomain();
    const subdomainHost = `${slug.toLowerCase()}.${baseDomain}`;
    const existing = await tx.tenantDomain.findUnique({
      where: { domain: subdomainHost },
    });

    if (existing && existing.tenantId && existing.tenantId !== tenantId) {
      throw new ConflictException({
        code: "SUBDOMAIN_CONFLICT",
        message: "Subdomain is already claimed by another organisation",
      });
    }

    // Disable previous TENANT_SUBDOMAIN rows on slug update so old subdomains cannot hijack
    await tx.tenantDomain.updateMany({
      where: {
        tenantId,
        domainType: TenantDomainType.TENANT_SUBDOMAIN,
        domain: { not: subdomainHost },
      },
      data: {
        verificationStatus: DomainVerificationStatus.DISABLED,
        isPrimary: false,
        deactivatedAt: new Date(),
      },
    });

    const hasOtherPrimary = await tx.tenantDomain.count({
      where: { tenantId, isPrimary: true, domain: { not: subdomainHost } },
    });

    if (existing) {
      return tx.tenantDomain.update({
        where: { id: existing.id },
        data: {
          tenantId,
          verificationStatus: isActive
            ? DomainVerificationStatus.ACTIVE
            : DomainVerificationStatus.PENDING,
          sslStatus: "ACTIVE",
          verifiedAt: existing.verifiedAt ?? new Date(),
          activatedAt: isActive ? existing.activatedAt ?? new Date() : null,
          deactivatedAt: null,
        },
      });
    }

    return tx.tenantDomain.create({
      data: {
        tenantId,
        domain: subdomainHost,
        domainType: TenantDomainType.TENANT_SUBDOMAIN,
        verificationStatus: isActive
          ? DomainVerificationStatus.ACTIVE
          : DomainVerificationStatus.PENDING,
        sslStatus: "ACTIVE",
        isPrimary: hasOtherPrimary === 0,
        verifiedAt: new Date(),
        activatedAt: isActive ? new Date() : null,
        createdBy: actorId ?? null,
      },
    });
  }

  async resolveHost(rawHostHeader: string | undefined | null): Promise<HostResolutionResult> {
    if (!rawHostHeader) {
      return { mode: "PLATFORM_HOST", host: null };
    }
    const normalized = normalizeHost(rawHostHeader);
    if (!normalized) {
      return { mode: "INVALID_HOST", host: null };
    }

    const baseDomain = this.getBaseDomain();
    if (isPlatformHost(normalized, baseDomain)) {
      return { mode: "PLATFORM_HOST", host: normalized };
    }

    // Allow `<slug>.localhost` ONLY in non-production for local subdomain testing
    const isProd = this.configService.get<string>("NODE_ENV") === "production";
    if (!isProd && normalized.endsWith(".localhost")) {
      const localSlug = normalized.slice(0, -".localhost".length);
      if (localSlug && !localSlug.includes(".") && !isReservedSlug(localSlug)) {
        const org = await this.prisma.withPlatform((tx) =>
          tx.organisation.findUnique({
            where: { slug: localSlug },
            select: {
              id: true,
              name: true,
              displayName: true,
              slug: true,
              status: true,
              brandingJson: true,
              deletedAt: true,
            },
          })
        );
        if (org && !org.deletedAt) {
          return {
            mode: "TENANT_HOST",
            host: normalized,
            tenantId: org.id,
            organisation: org,
            domainId: null,
          };
        }
      }
      return { mode: "UNKNOWN_HOST", host: normalized };
    }

    const record = await this.prisma.withPlatform((tx) =>
      tx.tenantDomain.findUnique({
        where: { domain: normalized },
        include: {
          organisation: {
            select: {
              id: true,
              name: true,
              displayName: true,
              slug: true,
              status: true,
              brandingJson: true,
              deletedAt: true,
            },
          },
        },
      })
    );

    if (!record) {
      return { mode: "UNKNOWN_HOST", host: normalized };
    }

    if (record.domainType === TenantDomainType.PLATFORM && record.verificationStatus === "ACTIVE") {
      return { mode: "PLATFORM_HOST", host: normalized };
    }

    if (record.verificationStatus !== DomainVerificationStatus.ACTIVE || !record.organisation) {
      return {
        mode: "UNVERIFIED_HOST",
        host: normalized,
        status: record.verificationStatus,
        tenantId: record.tenantId,
      };
    }

    if (record.organisation.deletedAt) {
      return { mode: "UNKNOWN_HOST", host: normalized };
    }

    return {
      mode: "TENANT_HOST",
      host: normalized,
      tenantId: record.organisation.id,
      organisation: record.organisation,
      domainId: record.id,
    };
  }

  async listDomains(ctx: ServerAuthContext) {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException("Active organisation context is required");
    }
    return this.prisma.withTenant(ctx.activeTenantId, (tx) =>
      tx.tenantDomain.findMany({
        where: { tenantId: ctx.activeTenantId! },
        orderBy: [{ isPrimary: "desc" }, { domainType: "asc" }, { createdAt: "desc" }],
        select: {
          id: true,
          domain: true,
          domainType: true,
          verificationStatus: true,
          dnsRecordName: true,
          dnsRecordHint: true,
          verificationExpiresAt: true,
          verifiedAt: true,
          lastCheckedAt: true,
          lastError: true,
          sslStatus: true,
          isPrimary: true,
          activatedAt: true,
          deactivatedAt: true,
          createdAt: true,
        },
      })
    );
  }

  async addCustomDomain(ctx: ServerAuthContext, input: CreateTenantDomainInput) {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException("Active organisation context is required");
    }
    const tenantId = ctx.activeTenantId;
    const baseDomain = this.getBaseDomain();
    const normalized = normalizeHost(input.domain);

    if (!normalized || isReservedDomain(normalized, baseDomain)) {
      throw new BadRequestException({
        code: "RESERVED_OR_INVALID_DOMAIN",
        message: "This domain is reserved by the platform or invalid",
      });
    }

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const dnsRecordName = `_facility360.${normalized}`;
    const dnsRecordValue = `f360-verify=${rawToken}`;
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const created = await this.prisma.withPlatform(async (tx) => {
      const existing = await tx.tenantDomain.findUnique({
        where: { domain: normalized },
      });
      if (existing) {
        throw new ConflictException({
          code: "DOMAIN_ALREADY_REGISTERED",
          message: "Domain is already registered on Facility360",
        });
      }

      return tx.tenantDomain.create({
        data: {
          tenantId,
          domain: normalized,
          domainType: TenantDomainType.CUSTOM_DOMAIN,
          verificationStatus: DomainVerificationStatus.PENDING,
          verificationTokenHash: tokenHash,
          dnsRecordName,
          dnsRecordHint: `f360-verify=...${rawToken.slice(-8)}`,
          verificationExpiresAt: expiresAt,
          sslStatus: "NOT_PROVISIONED",
          isPrimary: false,
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CUSTOM_DOMAIN_ADDED",
      entityType: "TenantDomain",
      entityId: created.id,
      metadata: { domain: created.domain },
    });

    return {
      domain: {
        id: created.id,
        domain: created.domain,
        domainType: created.domainType,
        verificationStatus: created.verificationStatus,
        dnsRecordName: created.dnsRecordName,
        dnsRecordHint: created.dnsRecordHint,
        verificationExpiresAt: created.verificationExpiresAt,
        sslStatus: created.sslStatus,
        isPrimary: created.isPrimary,
      },
      dnsChallenge: {
        type: "TXT",
        name: dnsRecordName,
        value: dnsRecordValue,
        expiresAt,
      },
    };
  }

  async regenerateChallenge(ctx: ServerAuthContext, domainId: string) {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException("Active organisation context is required");
    }
    const tenantId = ctx.activeTenantId;
    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.tenantDomain.findFirst({
        where: { id: domainId, tenantId },
      });
      if (!existing) {
        throw new NotFoundException("Domain not found");
      }
      if (existing.domainType !== TenantDomainType.CUSTOM_DOMAIN) {
        throw new BadRequestException("Platform subdomains do not use manual DNS challenges");
      }

      return tx.tenantDomain.update({
        where: { id: existing.id },
        data: {
          verificationStatus: DomainVerificationStatus.PENDING,
          verificationTokenHash: tokenHash,
          dnsRecordName: `_facility360.${existing.domain}`,
          dnsRecordHint: `f360-verify=...${rawToken.slice(-8)}`,
          verificationExpiresAt: expiresAt,
          lastError: null,
          activatedAt: null,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CUSTOM_DOMAIN_CHALLENGE_REGENERATED",
      entityType: "TenantDomain",
      entityId: updated.id,
      metadata: { domain: updated.domain },
    });

    return {
      domainId: updated.id,
      dnsChallenge: {
        type: "TXT",
        name: updated.dnsRecordName!,
        value: `f360-verify=${rawToken}`,
        expiresAt,
      },
    };
  }

  async verifyCustomDomain(
    ctx: ServerAuthContext,
    domainId: string,
    dnsResolver: (hostname: string) => Promise<string[][]> = resolveTxt
  ) {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException("Active organisation context is required");
    }
    const tenantId = ctx.activeTenantId;

    const record = await this.prisma.withTenant(tenantId, (tx) =>
      tx.tenantDomain.findFirst({ where: { id: domainId, tenantId } })
    );
    if (!record) {
      throw new NotFoundException("Domain not found");
    }
    if (record.domainType !== TenantDomainType.CUSTOM_DOMAIN) {
      throw new BadRequestException("Only custom domains undergo external DNS verification");
    }
    if (!record.verificationTokenHash || !record.dnsRecordName) {
      throw new BadRequestException("Domain verification challenge is missing; regenerate challenge");
    }
    if (record.verificationExpiresAt && record.verificationExpiresAt < new Date()) {
      await this.prisma.withTenant(tenantId, (tx) =>
        tx.tenantDomain.update({
          where: { id: record.id },
          data: {
            verificationStatus: DomainVerificationStatus.FAILED,
            lastCheckedAt: new Date(),
            lastError: "Verification challenge expired. Regenerate a new TXT challenge.",
          },
        })
      );
      throw new BadRequestException({
        code: "CHALLENGE_EXPIRED",
        message: "Verification challenge has expired; please regenerate it.",
      });
    }

    let matched = false;
    let errorDetail: string | null = null;
    try {
      const txtRecords = await dnsResolver(record.dnsRecordName);
      const expectedBuf = Buffer.from(record.verificationTokenHash, "hex");
      for (const chunks of txtRecords) {
        const joined = chunks.join("").trim();
        const rawCandidate = joined.startsWith("f360-verify=")
          ? joined.slice("f360-verify=".length).trim()
          : joined;
        const hashBuf = crypto.createHash("sha256").update(rawCandidate).digest();
        if (hashBuf.length === expectedBuf.length && crypto.timingSafeEqual(hashBuf, expectedBuf)) {
          matched = true;
          break;
        }
      }
      if (!matched) {
        errorDetail = `No matching TXT challenge found at ${record.dnsRecordName}`;
      }
    } catch (err) {
      errorDetail = `DNS TXT lookup failed for ${record.dnsRecordName}: ${
        err instanceof Error ? err.message : "Unknown DNS error"
      }`;
    }

    const tlsMode = this.getTlsMode();
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      if (!matched) {
        return tx.tenantDomain.update({
          where: { id: record.id },
          data: {
            verificationStatus: DomainVerificationStatus.FAILED,
            lastCheckedAt: new Date(),
            lastError: errorDetail?.slice(0, 490) ?? "DNS verification failed",
          },
        });
      }

      const canActivate = tlsMode === "PROXY_MANAGED";
      return tx.tenantDomain.update({
        where: { id: record.id },
        data: {
          verificationStatus: canActivate
            ? DomainVerificationStatus.ACTIVE
            : DomainVerificationStatus.VERIFIED,
          verifiedAt: new Date(),
          lastCheckedAt: new Date(),
          sslStatus: canActivate ? "ACTIVE" : "TLS_PROVIDER_UNCONFIGURED",
          activatedAt: canActivate ? new Date() : null,
          lastError: canActivate
            ? null
            : "DNS TXT verified. Automated SSL/TLS provisioning requires edge proxy / CDN TLS (DOMAIN_TLS_MODE=PROXY_MANAGED) or platform activation.",
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: matched ? "CUSTOM_DOMAIN_VERIFIED" : "CUSTOM_DOMAIN_VERIFICATION_FAILED",
      entityType: "TenantDomain",
      entityId: updated.id,
      metadata: {
        domain: updated.domain,
        status: updated.verificationStatus,
        sslStatus: updated.sslStatus,
        error: updated.lastError,
      },
    });

    return updated;
  }

  async setPrimaryDomain(ctx: ServerAuthContext, domainId: string) {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException("Active organisation context is required");
    }
    const tenantId = ctx.activeTenantId;
    return this.prisma.withTenant(tenantId, async (tx) => {
      const target = await tx.tenantDomain.findFirst({ where: { id: domainId, tenantId } });
      if (!target) {
        throw new NotFoundException("Domain not found");
      }
      if (target.verificationStatus !== DomainVerificationStatus.ACTIVE) {
        throw new BadRequestException({
          code: "DOMAIN_NOT_ACTIVE",
          message: "Only active, verified & SSL-ready domains can be set as primary",
        });
      }
      await tx.tenantDomain.updateMany({
        where: { tenantId, isPrimary: true },
        data: { isPrimary: false },
      });
      return tx.tenantDomain.update({
        where: { id: target.id },
        data: { isPrimary: true },
      });
    });
  }

  async removeDomain(ctx: ServerAuthContext, domainId: string) {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException("Active organisation context is required");
    }
    const tenantId = ctx.activeTenantId;
    const deleted = await this.prisma.withTenant(tenantId, async (tx) => {
      const target = await tx.tenantDomain.findFirst({ where: { id: domainId, tenantId } });
      if (!target) {
        throw new NotFoundException("Domain not found");
      }
      if (target.domainType === TenantDomainType.TENANT_SUBDOMAIN) {
        throw new BadRequestException("Default platform subdomain cannot be removed");
      }
      await tx.tenantDomain.delete({ where: { id: target.id } });
      return target;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CUSTOM_DOMAIN_REMOVED",
      entityType: "TenantDomain",
      entityId: deleted.id,
      metadata: { domain: deleted.domain },
    });

    return { removed: true, id: deleted.id };
  }

  // Platform admin activation/disable for verified custom domains when SSL is externally terminated
  async platformUpdateDomainStatus(
    domainId: string,
    status: "ACTIVE" | "DISABLED" | "BLOCKED",
    sslStatus: string | undefined,
    actorId: string
  ) {
    const updated = await this.prisma.withPlatform(async (tx) => {
      const existing = await tx.tenantDomain.findUnique({ where: { id: domainId } });
      if (!existing) {
        throw new NotFoundException("Tenant domain not found");
      }
      if (
        status === "ACTIVE" &&
        existing.domainType === TenantDomainType.CUSTOM_DOMAIN &&
        !existing.verifiedAt
      ) {
        throw new BadRequestException({
          code: "DOMAIN_NOT_DNS_VERIFIED",
          message: "Custom domain must pass DNS TXT verification before activation",
        });
      }
      return tx.tenantDomain.update({
        where: { id: domainId },
        data: {
          verificationStatus: status as DomainVerificationStatus,
          sslStatus: sslStatus ?? (status === "ACTIVE" ? "ACTIVE" : existing.sslStatus),
          activatedAt: status === "ACTIVE" ? existing.activatedAt ?? new Date() : existing.activatedAt,
          deactivatedAt: status === "DISABLED" || status === "BLOCKED" ? new Date() : null,
        },
      });
    });

    await this.auditService.record({
      tenantId: updated.tenantId,
      actorId,
      action: "PLATFORM_DOMAIN_STATUS_UPDATED",
      entityType: "TenantDomain",
      entityId: updated.id,
      metadata: { domain: updated.domain, status, sslStatus: updated.sslStatus },
    });

    return updated;
  }
}
