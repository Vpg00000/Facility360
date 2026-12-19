import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

const ALLOWED_CONTRACT_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["PENDING_APPROVAL", "DRAFT", "CANCELLED"],
  PENDING_APPROVAL: ["APPROVED", "UNDER_REVIEW", "CANCELLED"],
  APPROVED: ["PENDING_SIGNATURE", "ACTIVE", "CANCELLED"],
  PENDING_SIGNATURE: ["PARTIALLY_SIGNED", "FULLY_SIGNED", "CANCELLED"],
  PARTIALLY_SIGNED: ["FULLY_SIGNED", "CANCELLED"],
  FULLY_SIGNED: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["SUSPENDED", "EXPIRING", "RENEWAL_IN_PROGRESS", "EXPIRED", "TERMINATED", "ARCHIVED"],
  SUSPENDED: ["ACTIVE", "TERMINATED"],
  EXPIRING: ["RENEWAL_IN_PROGRESS", "EXPIRED", "TERMINATED"],
  RENEWAL_IN_PROGRESS: ["ACTIVE", "EXPIRED", "TERMINATED"],
  EXPIRED: ["RENEWAL_IN_PROGRESS", "ARCHIVED"],
  TERMINATED: ["ARCHIVED"],
  CANCELLED: ["ARCHIVED"],
};

@Injectable()
export class ContractsService {
  constructor(private readonly prisma: PrismaService) {}

  async listClauses(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractClause.findMany({ where: { tenantId }, orderBy: [{ category: "asc" }, { code: "asc" }] }),
    );
  }

  async createClause(
    ctx: ServerAuthContext,
    dto: { code: string; title: string; category: string; content: string; version?: number },
  ) {
    const tenantId = requireTenantId(ctx);
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.contractClause.findFirst({
        where: { tenantId, code, version: dto.version ?? 1 },
      });
      if (existing) throw new ConflictException(`Clause ${code} v${dto.version ?? 1} already exists`);
      return tx.contractClause.create({
        data: {
          tenantId,
          code,
          title: dto.title.trim(),
          category: dto.category.trim().toUpperCase(),
          content: dto.content.trim(),
          version: dto.version ?? 1,
          ownerId: ctx.userId,
        },
      });
    });
  }

  async listTemplates(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractTemplate.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
    );
  }

  async createTemplate(
    ctx: ServerAuthContext,
    dto: {
      code: string;
      name: string;
      category: string;
      bodyTemplate: string;
      variables: string[];
      clauseIds?: string[];
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const latest = await tx.contractTemplate.findFirst({
        where: { tenantId, code },
        orderBy: { version: "desc" },
      });
      return tx.contractTemplate.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          category: dto.category.trim().toUpperCase(),
          version: (latest?.version ?? 0) + 1,
          bodyTemplate: dto.bodyTemplate,
          variablesJson: dto.variables as any,
          clauseIdsJson: dto.clauseIds ? (dto.clauseIds as any) : undefined,
          createdById: ctx.userId,
        },
      });
    });
  }

  async listContracts(ctx: ServerAuthContext, status?: string, category?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractLifecycle.findMany({
        where: {
          tenantId,
          ...(status ? { status } : {}),
          ...(category ? { category } : {}),
        },
        include: {
          _count: { select: { amendments: true, obligations: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 100,
      }),
    );
  }

  async createContract(
    ctx: ServerAuthContext,
    dto: {
      title: string;
      category: string;
      contractType: string;
      serviceContractId?: string;
      templateId?: string;
      propertyId?: string;
      clientId?: string;
      vendorId?: string;
      counterpartyName: string;
      counterpartyEmail?: string;
      contractValueInr?: number;
      paymentTerms?: string;
      billingCycle?: string;
      effectiveDate?: string;
      expiryDate?: string;
      renewalDate?: string;
      renewalPolicy?: string;
      variables?: Record<string, string>;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const contractNumber = await nextDocumentNumber(tx as any, tenantId, "CTR");
      let generatedContent: string | undefined;

      if (dto.templateId) {
        const tpl = await tx.contractTemplate.findFirst({ where: { id: dto.templateId, tenantId } });
        if (!tpl) throw new NotFoundException("Contract template not found");
        let rendered = tpl.bodyTemplate;
        const vars = dto.variables ?? {};
        for (const [k, v] of Object.entries(vars)) {
          rendered = rendered.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, "g"), String(v));
        }
        const unfilled = rendered.match(/\{\{[^}]+\}\}/g);
        if (unfilled && unfilled.length > 0) {
          throw new BadRequestException(`Unfilled contract template variables: ${unfilled.join(", ")}`);
        }
        generatedContent = rendered;
      }

      return tx.contractLifecycle.create({
        data: {
          tenantId,
          contractNumber,
          title: dto.title.trim(),
          category: dto.category.trim().toUpperCase(),
          contractType: dto.contractType.trim().toUpperCase(),
          serviceContractId: dto.serviceContractId,
          templateId: dto.templateId,
          propertyId: dto.propertyId,
          clientId: dto.clientId,
          vendorId: dto.vendorId,
          counterpartyName: dto.counterpartyName.trim(),
          counterpartyEmail: dto.counterpartyEmail?.trim(),
          contractValueInr: dto.contractValueInr !== undefined ? dto.contractValueInr : null,
          paymentTerms: dto.paymentTerms?.trim(),
          billingCycle: dto.billingCycle?.trim(),
          effectiveDate: dto.effectiveDate ? new Date(dto.effectiveDate) : null,
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
          renewalDate: dto.renewalDate ? new Date(dto.renewalDate) : null,
          renewalPolicy: dto.renewalPolicy ?? "MANUAL_APPROVAL",
          status: "DRAFT",
          signatureStatus: "NOT_STARTED",
          generatedContent,
          ownerId: ctx.userId,
        },
      });
    });
  }

  async getContractDetail(ctx: ServerAuthContext, contractId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const contract = await tx.contractLifecycle.findFirst({
        where: { id: contractId, tenantId },
        include: {
          amendments: { orderBy: { createdAt: "desc" } },
          obligations: { orderBy: { dueDate: "asc" } },
        },
      });
      if (!contract) throw new NotFoundException("Contract not found");
      const signatures = await tx.signatureRequest.findMany({
        where: { tenantId, contractId },
        include: { participants: { orderBy: { signingOrder: "asc" } } },
        orderBy: { createdAt: "desc" },
      });
      return { ...contract, signatures };
    });
  }

  async transitionStatus(
    ctx: ServerAuthContext,
    contractId: string,
    dto: { targetStatus: string; requireSignatureBeforeActive?: boolean },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const contract = await tx.contractLifecycle.findFirst({ where: { id: contractId, tenantId } });
      if (!contract) throw new NotFoundException("Contract not found");

      const allowed = ALLOWED_CONTRACT_TRANSITIONS[contract.status] ?? [];
      if (!allowed.includes(dto.targetStatus)) {
        throw new BadRequestException(`Invalid contract transition from ${contract.status} to ${dto.targetStatus}`);
      }
      if (dto.targetStatus === "APPROVED" && contract.ownerId === ctx.userId) {
        // Allow only if tenant policy permits or enforce SoD when value >= 100000
        if (contract.contractValueInr && Number(contract.contractValueInr) >= 100000) {
          throw new ForbiddenException("Separation of duties: contract owner cannot self-approve high-value contracts");
        }
      }
      if (
        dto.targetStatus === "ACTIVE" &&
        dto.requireSignatureBeforeActive !== false &&
        contract.status === "APPROVED" &&
        contract.signatureStatus !== "COMPLETED"
      ) {
        throw new BadRequestException("Contract must be digitally signed before activation unless signature is waived");
      }

      return tx.contractLifecycle.update({
        where: { id: contractId },
        data: {
          status: dto.targetStatus,
          ...(dto.targetStatus === "APPROVED" ? { approvedById: ctx.userId, approvedAt: new Date() } : {}),
        },
      });
    });
  }

  async createAmendment(
    ctx: ServerAuthContext,
    contractId: string,
    dto: {
      amendmentType: string;
      summary: string;
      newTermsJson: Record<string, unknown>;
      effectiveDate: string;
      documentId?: string;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const contract = await tx.contractLifecycle.findFirst({ where: { id: contractId, tenantId } });
      if (!contract) throw new NotFoundException("Contract not found");

      const count = await tx.contractAmendment.count({ where: { tenantId, contractId } });
      const amendmentNumber = `${contract.contractNumber}-AMD-${String(count + 1).padStart(2, "0")}`;

      return tx.contractAmendment.create({
        data: {
          tenantId,
          contractId,
          amendmentNumber,
          amendmentType: dto.amendmentType.trim().toUpperCase(),
          summary: dto.summary.trim(),
          previousTermsJson: {
            contractValueInr: contract.contractValueInr ? Number(contract.contractValueInr) : null,
            expiryDate: contract.expiryDate,
            paymentTerms: contract.paymentTerms,
            billingCycle: contract.billingCycle,
          },
          newTermsJson: dto.newTermsJson as any,
          effectiveDate: new Date(dto.effectiveDate),
          documentId: dto.documentId,
          status: "DRAFT",
          requestedById: ctx.userId,
        },
      });
    });
  }

  async approveAmendment(ctx: ServerAuthContext, amendmentId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const amendment = await tx.contractAmendment.findFirst({ where: { id: amendmentId, tenantId } });
      if (!amendment) throw new NotFoundException("Amendment not found");
      if (amendment.requestedById === ctx.userId) {
        throw new ForbiddenException("Separation of duties: requester cannot approve their own contract amendment");
      }

      const updated = await tx.contractAmendment.update({
        where: { id: amendmentId },
        data: { status: "APPLIED", approvedById: ctx.userId, approvedAt: new Date() },
      });

      const terms = (amendment.newTermsJson ?? {}) as Record<string, any>;
      const contractPatch: Record<string, any> = {};
      if (terms.contractValueInr !== undefined) contractPatch.contractValueInr = Number(terms.contractValueInr);
      if (terms.expiryDate) contractPatch.expiryDate = new Date(terms.expiryDate);
      if (terms.paymentTerms) contractPatch.paymentTerms = String(terms.paymentTerms);
      if (Object.keys(contractPatch).length > 0) {
        await tx.contractLifecycle.update({ where: { id: amendment.contractId }, data: contractPatch });
      }
      return updated;
    });
  }

  async createObligation(
    ctx: ServerAuthContext,
    contractId: string,
    dto: { title: string; description?: string; responsibleParty: string; dueDate: string; frequency?: string },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const contract = await tx.contractLifecycle.findFirst({ where: { id: contractId, tenantId } });
      if (!contract) throw new NotFoundException("Contract not found");
      return tx.contractObligation.create({
        data: {
          tenantId,
          contractId,
          title: dto.title.trim(),
          description: dto.description?.trim(),
          responsibleParty: dto.responsibleParty.trim(),
          dueDate: new Date(dto.dueDate),
          frequency: dto.frequency ?? "ONE_TIME",
          status: "PENDING",
        },
      });
    });
  }

  async completeObligation(ctx: ServerAuthContext, obligationId: string, evidenceDocumentId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const ob = await tx.contractObligation.findFirst({ where: { id: obligationId, tenantId } });
      if (!ob) throw new NotFoundException("Contract obligation not found");
      return tx.contractObligation.update({
        where: { id: obligationId },
        data: {
          status: "VERIFIED",
          evidenceDocumentId,
          completedAt: new Date(),
        },
      });
    });
  }

  async getDashboardSummary(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const now = new Date();
    const in60Days = new Date(now.getTime() + 60 * 86400_000);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [total, active, pendingApproval, pendingSignature, expiringSoon, overdueObligations] = await Promise.all([
        tx.contractLifecycle.count({ where: { tenantId } }),
        tx.contractLifecycle.count({ where: { tenantId, status: "ACTIVE" } }),
        tx.contractLifecycle.count({ where: { tenantId, status: { in: ["UNDER_REVIEW", "PENDING_APPROVAL"] } } }),
        tx.contractLifecycle.count({ where: { tenantId, status: { in: ["PENDING_SIGNATURE", "PARTIALLY_SIGNED"] } } }),
        tx.contractLifecycle.count({ where: { tenantId, status: "ACTIVE", expiryDate: { gte: now, lte: in60Days } } }),
        tx.contractObligation.count({ where: { tenantId, status: "PENDING", dueDate: { lt: now } } }),
      ]);
      return { total, active, pendingApproval, pendingSignature, expiringSoon, overdueObligations };
    });
  }
}
