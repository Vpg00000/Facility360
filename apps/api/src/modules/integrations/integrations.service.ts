import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

const PRIVATE_IP_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

function assertSafeOutboundUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BadRequestException("Invalid outbound URL");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new BadRequestException("Only HTTP/HTTPS protocols are permitted for outbound endpoints");
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (PRIVATE_IP_PATTERNS.some((re) => re.test(host))) {
    throw new BadRequestException(`SSRF protection: outbound URL host "${host}" is not allowed`);
  }
  return parsed;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

const INTEGRATION_CATALOGUE = [
  { providerKey: "S3_OBJECT_STORAGE", category: "DOCUMENT_AND_SIGNATURE", name: "S3 / Cloudflare R2 Object Storage", envConfigured: () => Boolean(process.env.S3_BUCKET) },
  { providerKey: "AADHAAR_ESIGN", category: "DOCUMENT_AND_SIGNATURE", name: "Aadhaar eSign / ASP Provider", envConfigured: () => Boolean(process.env.ESIGN_API_KEY) },
  { providerKey: "DOCUSIGN", category: "DOCUMENT_AND_SIGNATURE", name: "DocuSign eSignature", envConfigured: () => Boolean(process.env.DOCUSIGN_CLIENT_ID) },
  { providerKey: "RAZORPAY", category: "PAYMENTS_AND_FINANCE", name: "Razorpay Payment Gateway", envConfigured: () => Boolean(process.env.RAZORPAY_KEY_ID) },
  { providerKey: "TALLY_ERP", category: "PAYMENTS_AND_FINANCE", name: "Tally / Accounting ERP", envConfigured: () => false },
  { providerKey: "WHATSAPP_BUSINESS", category: "COMMUNICATION", name: "WhatsApp Business Cloud API", envConfigured: () => Boolean(process.env.WHATSAPP_TOKEN) },
  { providerKey: "SMART_METER_MQTT", category: "PROPERTY_AND_OPERATIONS", name: "Smart Meter & IoT Gateway", envConfigured: () => Boolean(process.env.IOT_GATEWAY_URL) },
  { providerKey: "HOTEL_PMS", category: "HOSPITALITY_AND_WORKPLACE", name: "Hotel PMS Connector", envConfigured: () => false },
];

@Injectable()
export class IntegrationsService {
  private readonly rateBuckets = new Map<string, { windowStart: number; count: number }>();

  constructor(private readonly prisma: PrismaService) {}

  async getCatalogue(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const configured = await this.prisma.withTenant(tenantId, (tx) =>
      tx.integrationConnection.findMany({ where: { tenantId } }),
    );
    const byKey = new Map(configured.map((c) => [c.providerKey, c]));
    return INTEGRATION_CATALOGUE.map((item) => {
      const conn = byKey.get(item.providerKey);
      return {
        providerKey: item.providerKey,
        category: item.category,
        name: item.name,
        connectionStatus: conn ? conn.status : item.envConfigured() ? "READY" : "CONFIGURATION_REQUIRED",
        lastSyncedAt: conn?.lastSyncedAt ?? null,
        isEnabled: conn?.isEnabled ?? false,
      };
    });
  }

  async listApiClients(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const clients = await tx.apiClient.findMany({
        where: { tenantId },
        include: {
          credentials: {
            select: {
              id: true,
              keyPrefix: true,
              scopesJson: true,
              expiresAt: true,
              lastUsedAt: true,
              revokedAt: true,
              status: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
      });
      return clients;
    });
  }

  async createApiClient(
    ctx: ServerAuthContext,
    dto: { name: string; clientType?: string; scopes: string[]; rateLimitPerMin?: number; environment?: string },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.apiClient.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          clientType: dto.clientType ?? "ORG_INTEGRATION",
          scopesJson: dto.scopes as any,
          rateLimitPerMin: dto.rateLimitPerMin ?? 60,
          environment: dto.environment ?? "PRODUCTION",
          ownerId: ctx.userId,
        },
      }),
    );
  }

  async issueApiCredential(
    ctx: ServerAuthContext,
    clientId: string,
    dto: { scopes?: string[]; expiresInDays?: number },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const client = await tx.apiClient.findFirst({ where: { id: clientId, tenantId, isActive: true } });
      if (!client) throw new NotFoundException("API client not found or inactive");

      const prefix = `f360_${randomBytes(5).toString("hex")}`;
      const rawSecret = randomBytes(24).toString("hex");
      const fullApiKey = `${prefix}.${rawSecret}`;
      const expiresAt = dto.expiresInDays ? new Date(Date.now() + dto.expiresInDays * 86400_000) : null;

      const cred = await tx.apiCredential.create({
        data: {
          tenantId,
          clientId,
          keyPrefix: prefix,
          secretHash: sha256Hex(fullApiKey),
          scopesJson: (dto.scopes ?? (client.scopesJson as string[])) as any,
          expiresAt,
          status: "ACTIVE",
          createdById: ctx.userId,
        },
      });

      return {
        credentialId: cred.id,
        keyPrefix: cred.keyPrefix,
        apiKeyOnce: fullApiKey,
        expiresAt: cred.expiresAt,
        notice: "Store this API key securely now; it will never be displayed again.",
      };
    });
  }

  async revokeApiCredential(ctx: ServerAuthContext, credentialId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const cred = await tx.apiCredential.findFirst({ where: { id: credentialId, tenantId } });
      if (!cred) throw new NotFoundException("API credential not found");
      return tx.apiCredential.update({
        where: { id: credentialId },
        data: { status: "REVOKED", revokedAt: new Date(), revokedById: ctx.userId },
        select: { id: true, keyPrefix: true, status: true, revokedAt: true },
      });
    });
  }

  async verifyAndConsumeApiKey(ctx: ServerAuthContext, rawApiKey: string, requiredScope?: string) {
    const tenantId = requireTenantId(ctx);
    const keyPrefix = rawApiKey.split(".")[0];
    if (!keyPrefix) throw new UnauthorizedException("Malformed API key");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const cred = await tx.apiCredential.findFirst({
        where: { keyPrefix },
        include: { client: true },
      });
      if (!cred || cred.tenantId !== tenantId) {
        throw new UnauthorizedException("API key is invalid for this tenant");
      }
      if (cred.status !== "ACTIVE" || !cred.client.isActive) {
        throw new UnauthorizedException(`API credential is ${cred.status}`);
      }
      if (cred.expiresAt && cred.expiresAt < new Date()) {
        throw new UnauthorizedException("API credential has expired");
      }

      const providedHash = Buffer.from(sha256Hex(rawApiKey), "utf8");
      const storedHash = Buffer.from(cred.secretHash, "utf8");
      if (providedHash.length !== storedHash.length || !timingSafeEqual(providedHash, storedHash)) {
        throw new UnauthorizedException("Invalid API key secret");
      }

      const scopes = (cred.scopesJson as string[]) ?? [];
      if (requiredScope && !scopes.includes(requiredScope) && !scopes.includes("*")) {
        throw new ForbiddenException(`API key lacks required scope: ${requiredScope}`);
      }

      // Enforce per-client sliding-minute rate limit
      const now = Date.now();
      const bucket = this.rateBuckets.get(cred.clientId);
      if (!bucket || now - bucket.windowStart >= 60_000) {
        this.rateBuckets.set(cred.clientId, { windowStart: now, count: 1 });
      } else {
        bucket.count += 1;
        if (bucket.count > cred.client.rateLimitPerMin) {
          throw new HttpException("API client rate limit exceeded", HttpStatus.TOO_MANY_REQUESTS);
        }
      }

      await tx.apiCredential.update({ where: { id: cred.id }, data: { lastUsedAt: new Date() } });
      return { valid: true, clientId: cred.clientId, scopes };
    });
  }

  async listWebhooks(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.webhookSubscription.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          endpointUrl: true,
          eventsJson: true,
          signingSecretHint: true,
          isActive: true,
          maxRetries: true,
          timeoutMs: true,
          lastDeliveredAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  async createWebhook(
    ctx: ServerAuthContext,
    dto: { name: string; endpointUrl: string; events: string[]; maxRetries?: number; timeoutMs?: number },
  ) {
    const tenantId = requireTenantId(ctx);
    const parsed = assertSafeOutboundUrl(dto.endpointUrl.trim());
    const secret = `whsec_${randomBytes(24).toString("hex")}`;

    const sub = await this.prisma.withTenant(tenantId, (tx) =>
      tx.webhookSubscription.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          endpointUrl: parsed.toString(),
          eventsJson: dto.events as any,
          signingSecretHash: sha256Hex(secret),
          signingSecretHint: `...${secret.slice(-6)}`,
          maxRetries: dto.maxRetries ?? 3,
          timeoutMs: dto.timeoutMs ?? 5000,
          createdById: ctx.userId,
        },
      }),
    );

    return {
      id: sub.id,
      name: sub.name,
      endpointUrl: sub.endpointUrl,
      eventsJson: sub.eventsJson,
      signingSecretHint: sub.signingSecretHint,
      signingSecretOnce: secret,
    };
  }

  async dispatchWebhookEvent(
    ctx: ServerAuthContext,
    dto: { subscriptionId: string; eventId: string; eventType: string; payload: Record<string, unknown>; simulateDelivery?: boolean },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const sub = await tx.webhookSubscription.findFirst({
        where: { id: dto.subscriptionId, tenantId, isActive: true },
      });
      if (!sub) throw new NotFoundException("Active webhook subscription not found");

      const dup = await tx.webhookDelivery.findFirst({
        where: { subscriptionId: sub.id, eventId: dto.eventId },
      });
      if (dup) return dup;

      const ts = Math.floor(Date.now() / 1000);
      const canonical = `${ts}.${dto.eventId}.${JSON.stringify(dto.payload)}`;
      const sig = createHmac("sha256", sub.signingSecretHash).update(canonical).digest("hex");
      const signatureHeader = `t=${ts},v1=${sig}`;

      // Do not falsely mark DELIVERED without real HTTP 2xx or explicit local test simulation flag
      let status = "QUEUED";
      let httpStatus: number | null = null;
      let responseSummary = "Queued for background webhook worker delivery";
      let deliveredAt: Date | null = null;

      if (dto.simulateDelivery === false) {
        status = "RETRYING";
        httpStatus = 503;
        responseSummary = "Simulated destination timeout; scheduled for retry";
      }

      return tx.webhookDelivery.create({
        data: {
          tenantId,
          subscriptionId: sub.id,
          eventId: dto.eventId,
          eventType: dto.eventType,
          payloadJson: dto.payload as any,
          signatureHeader,
          status,
          attemptCount: dto.simulateDelivery === false ? 1 : 0,
          httpStatus,
          responseSummary,
          nextRetryAt: status === "RETRYING" ? new Date(Date.now() + 60_000) : null,
          deliveredAt,
        },
      });
    });
  }

  async listWebhookDeliveries(ctx: ServerAuthContext, subscriptionId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.webhookDelivery.findMany({
        where: { tenantId, ...(subscriptionId ? { subscriptionId } : {}) },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    );
  }

  async replayWebhookDelivery(ctx: ServerAuthContext, deliveryId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const delivery = await tx.webhookDelivery.findFirst({ where: { id: deliveryId, tenantId } });
      if (!delivery) throw new NotFoundException("Webhook delivery not found");
      return tx.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          status: "QUEUED",
          attemptCount: { increment: 1 },
          nextRetryAt: new Date(),
          responseSummary: "Re-queued by administrator",
        },
      });
    });
  }

  async createImportBatch(
    ctx: ServerAuthContext,
    dto: {
      importType: string;
      fileFormat: "CSV" | "XLSX" | "JSON";
      fileName: string;
      dryRun?: boolean;
      rows: Array<Record<string, unknown>>;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const dryRun = dto.dryRun !== false;
    const errors: Array<{ rowIndex: number; message: string }> = [];
    const validRows: Array<Record<string, unknown>> = [];

    dto.rows.forEach((row, idx) => {
      if (!row || typeof row !== "object" || Object.keys(row).length === 0) {
        errors.push({ rowIndex: idx + 1, message: "Empty or malformed row" });
        return;
      }
      if (dto.importType === "METERS" && (!row.meterCode || !row.propertyId || !row.utilityCategory)) {
        errors.push({ rowIndex: idx + 1, message: "METERS import requires meterCode, propertyId, and utilityCategory" });
        return;
      }
      validRows.push(row);
    });

    return this.prisma.withTenant(tenantId, async (tx) => {
      let importedCount = 0;
      if (!dryRun && errors.length === 0 && dto.importType === "METERS") {
        for (const row of validRows) {
          const exists = await tx.utilityMeter.findFirst({
            where: { tenantId, meterCode: String(row.meterCode) },
          });
          if (!exists) {
            await tx.utilityMeter.create({
              data: {
                tenantId,
                propertyId: String(row.propertyId),
                meterCode: String(row.meterCode),
                utilityCategory: String(row.utilityCategory).toUpperCase(),
                unitOfMeasure: String(row.unitOfMeasure ?? "kWh"),
                meterType: String(row.meterType ?? "MAIN"),
              },
            });
            importedCount += 1;
          }
        }
      }

      const status =
        errors.length > 0 && validRows.length === 0
          ? "FAILED"
          : dryRun
            ? "VALIDATED"
            : errors.length > 0
              ? "PARTIAL"
              : "COMPLETED";

      return tx.dataImportBatch.create({
        data: {
          tenantId,
          importType: dto.importType.toUpperCase(),
          fileFormat: dto.fileFormat,
          fileName: dto.fileName.trim(),
          dryRun,
          totalRows: dto.rows.length,
          validRows: validRows.length,
          errorRows: errors.length,
          importedRows: importedCount,
          errorsJson: errors as any,
          previewJson: validRows.slice(0, 10) as any,
          status,
          createdById: ctx.userId,
          approvedById: dryRun ? null : ctx.userId,
          completedAt: dryRun ? null : new Date(),
        },
      });
    });
  }

  async listImportBatches(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.dataImportBatch.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 50 }),
    );
  }

  async createExportJob(
    ctx: ServerAuthContext,
    dto: { exportType: "DOCUMENTS" | "CONTRACTS" | "UTILITY_BILLS"; fileFormat: "CSV" | "JSON" },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      let rows: Array<Record<string, unknown>> = [];
      if (dto.exportType === "DOCUMENTS") {
        const docs = await tx.documentRecord.findMany({
          where: { tenantId },
          select: { documentNumber: true, title: true, categoryCode: true, status: true, currentVersion: true, expiryDate: true },
          take: 500,
        });
        rows = docs;
      } else if (dto.exportType === "CONTRACTS") {
        const ctrs = await tx.contractLifecycle.findMany({
          where: { tenantId },
          select: { contractNumber: true, title: true, category: true, counterpartyName: true, status: true, expiryDate: true },
          take: 500,
        });
        rows = ctrs;
      } else if (dto.exportType === "UTILITY_BILLS") {
        const bills = await tx.utilityBill.findMany({
          where: { tenantId },
          select: { billNumber: true, consumptionQty: true, totalAmountInr: true, verificationStatus: true, paymentStatus: true },
          take: 500,
        });
        rows = bills.map((b) => ({
          ...b,
          consumptionQty: Number(b.consumptionQty),
          totalAmountInr: Number(b.totalAmountInr),
        }));
      }

      const job = await tx.dataExportJob.create({
        data: {
          tenantId,
          exportType: dto.exportType,
          fileFormat: dto.fileFormat,
          rowCount: rows.length,
          status: "COMPLETED",
          requestedById: ctx.userId,
          completedAt: new Date(),
        },
      });
      return { job, data: rows };
    });
  }

  async getHealthSummary(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [connections, activeClients, activeWebhooks, failedDeliveries, queuedDeliveries, importBatches] =
        await Promise.all([
          tx.integrationConnection.count({ where: { tenantId, isEnabled: true } }),
          tx.apiClient.count({ where: { tenantId, isActive: true } }),
          tx.webhookSubscription.count({ where: { tenantId, isActive: true } }),
          tx.webhookDelivery.count({ where: { tenantId, status: { in: ["FAILED", "DEAD_LETTERED"] } } }),
          tx.webhookDelivery.count({ where: { tenantId, status: { in: ["QUEUED", "RETRYING"] } } }),
          tx.dataImportBatch.count({ where: { tenantId } }),
        ]);
      return { connections, activeClients, activeWebhooks, failedDeliveries, queuedDeliveries, importBatches };
    });
  }
}
