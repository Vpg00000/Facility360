import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { roundInr } from "@facility360/billing";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertScopedPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";

@Injectable()
export class SourcingRfqService {
  constructor(private readonly prisma: PrismaService) {}

  async listRequisitions(ctx: ServerAuthContext, status?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.purchaseRequisition.findMany({
        where: {
          tenantId,
          ...propertyScopeWhere(ctx),
          ...(status ? { status } : {}),
        },
        include: {
          property: { select: { id: true, name: true } },
          lines: { include: { item: { select: { id: true, sku: true, name: true, uom: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createRequisition(
    ctx: ServerAuthContext,
    body: {
      propertyId?: string;
      departmentId?: string;
      storeId?: string;
      costCentreId?: string;
      workOrderId?: string;
      category?: string;
      priority?: string;
      purpose: string;
      requiredDate?: string;
      submitImmediately?: boolean;
      lines: Array<{
        itemId?: string;
        description: string;
        uom?: string;
        requestedQty: number;
        estUnitCostInr?: number;
        isFixedAsset?: boolean;
      }>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    if (!body.lines?.length) {
      throw new BadRequestException("At least one requisition line is required.");
    }

    const estimatedTotalInr = roundInr(
      body.lines.reduce((sum, l) => sum + Number(l.requestedQty) * Number(l.estUnitCostInr ?? 0), 0)
    );

    return this.prisma.withTenant(tenantId, async (tx) => {
      let budgetCheckStatus = "BUDGET_NOT_CONFIGURED";
      if (body.costCentreId) {
        const cc = await tx.costCentre.findFirst({ where: { id: body.costCentreId, tenantId } });
        if (!cc) throw new NotFoundException("Cost centre not found.");
        const budget = Number(cc.budgetInr);
        if (budget > 0) {
          if (estimatedTotalInr > budget) budgetCheckStatus = "OVER_BUDGET";
          else if (estimatedTotalInr >= budget * 0.85) budgetCheckStatus = "BUDGET_WARNING";
          else budgetCheckStatus = "WITHIN_BUDGET";
        }
      }

      const reqNumber = await nextDocumentNumber(tx, tenantId, "REQ");
      const status = body.submitImmediately ? "SUBMITTED" : "DRAFT";

      const req = await tx.purchaseRequisition.create({
        data: {
          tenantId,
          reqNumber,
          propertyId: body.propertyId,
          departmentId: body.departmentId,
          storeId: body.storeId,
          costCentreId: body.costCentreId,
          workOrderId: body.workOrderId,
          category: body.category ?? "INVENTORY_PURCHASE",
          priority: body.priority ?? "MEDIUM",
          purpose: body.purpose,
          requiredDate: body.requiredDate ? new Date(body.requiredDate) : undefined,
          estimatedTotalInr,
          budgetCheckStatus,
          status,
          requestedById: ctx.userId,
          lines: {
            create: body.lines.map((l) => ({
              tenantId,
              itemId: l.itemId,
              description: l.description,
              uom: l.uom ?? "UNIT",
              requestedQty: l.requestedQty,
              estUnitCostInr: roundInr(l.estUnitCostInr ?? 0),
              isFixedAsset: Boolean(l.isFixedAsset),
            })),
          },
        },
        include: { lines: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "REQUISITION_CREATED",
          entityType: "purchase_requisitions",
          entityId: req.id,
          metadata: { reqNumber, status, budgetCheckStatus },
        },
      });
      return req;
    });
  }

  async transitionRequisition(
    ctx: ServerAuthContext,
    reqId: string,
    body: { action: "SUBMIT" | "APPROVE" | "REJECT" | "RETURN_FOR_CORRECTION" | "CANCEL"; reason?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.purchaseRequisition.findFirst({ where: { id: reqId, tenantId } });
      if (!req) throw new NotFoundException("Purchase requisition not found.");

      let nextStatus = req.status;
      if (body.action === "SUBMIT") {
        if (!["DRAFT", "RETURNED_FOR_CORRECTION"].includes(req.status)) {
          throw new BadRequestException("Only draft or returned requisitions can be submitted.");
        }
        nextStatus = "SUBMITTED";
      } else if (body.action === "APPROVE") {
        if (!["SUBMITTED", "PENDING_REVIEW", "PENDING_APPROVAL"].includes(req.status)) {
          throw new BadRequestException("Requisition is not awaiting approval.");
        }
        // Segregation of duties: requester cannot approve their own requisition
        if (req.requestedById === ctx.userId) {
          throw new ForbiddenException("Segregation of duties: requester cannot approve their own requisition.");
        }
        nextStatus = "APPROVED";
      } else if (body.action === "REJECT") {
        if (!body.reason?.trim()) throw new BadRequestException("Rejection reason is required.");
        nextStatus = "REJECTED";
      } else if (body.action === "RETURN_FOR_CORRECTION") {
        if (!body.reason?.trim()) throw new BadRequestException("Correction note is required.");
        nextStatus = "RETURNED_FOR_CORRECTION";
      } else if (body.action === "CANCEL") {
        nextStatus = "CANCELLED";
      }

      const updated = await tx.purchaseRequisition.update({
        where: { id: reqId },
        data: {
          status: nextStatus,
          approvedById: body.action === "APPROVE" ? ctx.userId : req.approvedById,
          approvedAt: body.action === "APPROVE" ? new Date() : req.approvedAt,
          rejectionReason: body.reason ?? req.rejectionReason,
        },
        include: { lines: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: `REQUISITION_${body.action}`,
          entityType: "purchase_requisitions",
          entityId: reqId,
          metadata: { previousStatus: req.status, nextStatus, reason: body.reason ?? null },
        },
      });
      return updated;
    });
  }

  // ============================================================================
  // RFQ & QUOTATION MANAGEMENT
  // ============================================================================

  async listRfqs(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.procurementRfq.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: {
          lines: { include: { item: { select: { id: true, sku: true, name: true } } } },
          vendors: { include: { vendor: { select: { id: true, name: true, verificationStatus: true } } } },
          quotations: {
            select: {
              id: true,
              vendorId: true,
              quoteNumber: true,
              landedTotalInr: true,
              status: true,
              isLate: true,
              submittedAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createRfq(
    ctx: ServerAuthContext,
    body: {
      requisitionId?: string;
      propertyId?: string;
      title: string;
      description?: string;
      closingDate: string;
      vendorIds: string[];
      lines: Array<{ itemId?: string; description: string; uom?: string; quantity: number }>;
      publishImmediately?: boolean;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    if (!body.lines?.length) throw new BadRequestException("At least one RFQ line is required.");
    if (!body.vendorIds?.length) throw new BadRequestException("At least one vendor must be invited.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendors = await tx.vendor.findMany({
        where: { id: { in: body.vendorIds }, tenantId },
      });
      if (vendors.length !== body.vendorIds.length) {
        throw new NotFoundException("One or more vendors not found in tenant.");
      }
      const suspended = vendors.find((v) => v.verificationStatus === "SUSPENDED" || !v.isActive);
      if (suspended) {
        throw new BadRequestException(`Vendor ${suspended.name} is suspended/inactive and cannot be invited.`);
      }

      const rfqNumber = await nextDocumentNumber(tx, tenantId, "RFQ");
      const status = body.publishImmediately ? "PUBLISHED" : "DRAFT";

      const rfq = await tx.procurementRfq.create({
        data: {
          tenantId,
          rfqNumber,
          requisitionId: body.requisitionId,
          propertyId: body.propertyId,
          title: body.title,
          description: body.description,
          closingDate: new Date(body.closingDate),
          status,
          createdById: ctx.userId,
          lines: {
            create: body.lines.map((l) => ({
              tenantId,
              itemId: l.itemId,
              description: l.description,
              uom: l.uom ?? "UNIT",
              quantity: l.quantity,
            })),
          },
          vendors: {
            create: body.vendorIds.map((vendorId) => ({
              tenantId,
              vendorId,
              status: "INVITED",
            })),
          },
        },
        include: { lines: true, vendors: true },
      });

      if (body.requisitionId) {
        await tx.purchaseRequisition.updateMany({
          where: { id: body.requisitionId, tenantId, status: "APPROVED" },
          data: { status: "SOURCING" },
        });
      }

      return rfq;
    });
  }

  async submitQuotation(
    ctx: ServerAuthContext,
    rfqId: string,
    body: {
      vendorId: string;
      quoteNumber: string;
      validityDate?: string;
      deliveryDays?: number;
      paymentTerms?: string;
      warrantyMonths?: number;
      discountInr?: number;
      freightInr?: number;
      notes?: string;
      lines: Array<{
        rfqLineId?: string;
        itemId?: string;
        description: string;
        quantity: number;
        unitPriceInr: number;
        taxRatePct?: number;
      }>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.lines?.length) throw new BadRequestException("Quotation lines are required.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const rfq = await tx.procurementRfq.findFirst({ where: { id: rfqId, tenantId } });
      if (!rfq) throw new NotFoundException("RFQ not found.");
      if (["AWARDED", "CANCELLED"].includes(rfq.status)) {
        throw new BadRequestException("Cannot submit quotation for a closed/awarded RFQ.");
      }

      const invite = await tx.rfqVendor.findFirst({
        where: { tenantId, rfqId, vendorId: body.vendorId },
      });
      if (!invite) throw new ForbiddenException("Vendor was not invited to this RFQ.");

      // Server-side arithmetic calculation
      let subtotalInr = 0;
      let taxInr = 0;
      const computedLines = body.lines.map((l) => {
        if (l.quantity <= 0 || l.unitPriceInr < 0) {
          throw new BadRequestException("Quantity must be positive and unit price non-negative.");
        }
        const lineBase = roundInr(l.quantity * l.unitPriceInr);
        const lineTax = roundInr(lineBase * ((l.taxRatePct ?? 0) / 100));
        subtotalInr += lineBase;
        taxInr += lineTax;
        return {
          tenantId,
          rfqLineId: l.rfqLineId,
          itemId: l.itemId,
          description: l.description,
          quantity: l.quantity,
          unitPriceInr: roundInr(l.unitPriceInr),
          taxRatePct: l.taxRatePct ?? 0,
          lineTotalInr: roundInr(lineBase + lineTax),
        };
      });

      const discountInr = roundInr(body.discountInr ?? 0);
      const freightInr = roundInr(body.freightInr ?? 0);
      const landedTotalInr = roundInr(Math.max(0, subtotalInr - discountInr + freightInr + taxInr));
      const isLate = new Date() > rfq.closingDate;

      const quotation = await tx.vendorQuotation.upsert({
        where: { tenantId_rfqId_vendorId: { tenantId, rfqId, vendorId: body.vendorId } },
        create: {
          tenantId,
          rfqId,
          vendorId: body.vendorId,
          quoteNumber: body.quoteNumber,
          validityDate: body.validityDate ? new Date(body.validityDate) : undefined,
          deliveryDays: body.deliveryDays,
          paymentTerms: body.paymentTerms,
          warrantyMonths: body.warrantyMonths,
          subtotalInr: roundInr(subtotalInr),
          discountInr,
          freightInr,
          taxInr: roundInr(taxInr),
          landedTotalInr,
          isLate,
          status: "SUBMITTED",
          notes: body.notes,
          lines: { create: computedLines },
        },
        update: {
          quoteNumber: body.quoteNumber,
          deliveryDays: body.deliveryDays,
          paymentTerms: body.paymentTerms,
          warrantyMonths: body.warrantyMonths,
          subtotalInr: roundInr(subtotalInr),
          discountInr,
          freightInr,
          taxInr: roundInr(taxInr),
          landedTotalInr,
          isLate,
          submittedAt: new Date(),
          notes: body.notes,
          lines: { deleteMany: {}, create: computedLines },
        },
        include: { lines: true },
      });

      await tx.rfqVendor.update({
        where: { id: invite.id },
        data: { respondedAt: new Date(), status: "RESPONDED" },
      });

      return quotation;
    });
  }

  async compareQuotations(ctx: ServerAuthContext, rfqId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const rfq = await tx.procurementRfq.findFirst({
        where: { id: rfqId, tenantId },
        include: {
          lines: true,
          quotations: {
            include: {
              vendor: {
                select: {
                  id: true,
                  name: true,
                  vendorCode: true,
                  verificationStatus: true,
                  evaluations: { select: { overallScore: true } },
                },
              },
              lines: true,
            },
            orderBy: { landedTotalInr: "asc" },
          },
        },
      });
      if (!rfq) throw new NotFoundException("RFQ not found.");

      const comparison = rfq.quotations.map((q, index) => {
        const evals = q.vendor.evaluations;
        const avgScore = evals.length > 0
          ? Number((evals.reduce((s, e) => s + Number(e.overallScore), 0) / evals.length).toFixed(2))
          : null;
        return {
          quotationId: q.id,
          vendorId: q.vendorId,
          vendorName: q.vendor.name,
          quoteNumber: q.quoteNumber,
          rankByLandedCost: index + 1,
          subtotalInr: Number(q.subtotalInr),
          discountInr: Number(q.discountInr),
          freightInr: Number(q.freightInr),
          taxInr: Number(q.taxInr),
          landedTotalInr: Number(q.landedTotalInr),
          deliveryDays: q.deliveryDays,
          warrantyMonths: q.warrantyMonths,
          paymentTerms: q.paymentTerms,
          isLate: q.isLate,
          vendorRating: avgScore,
          lines: q.lines,
        };
      });

      return {
        rfqId: rfq.id,
        rfqNumber: rfq.rfqNumber,
        title: rfq.title,
        status: rfq.status,
        awardedVendorId: rfq.awardedVendorId,
        comparison,
      };
    });
  }

  async awardRfqAndCreatePo(
    ctx: ServerAuthContext,
    rfqId: string,
    body: { vendorId: string; rationale: string; storeId?: string; createPo?: boolean }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.rationale?.trim()) {
      throw new BadRequestException("Documented commercial/technical rationale is required to award an RFQ.");
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const rfq = await tx.procurementRfq.findFirst({ where: { id: rfqId, tenantId } });
      if (!rfq) throw new NotFoundException("RFQ not found.");
      if (rfq.status === "AWARDED") throw new BadRequestException("RFQ has already been awarded.");

      const quotation = await tx.vendorQuotation.findFirst({
        where: { tenantId, rfqId, vendorId: body.vendorId },
        include: { lines: true },
      });
      if (!quotation) throw new NotFoundException("Selected vendor has no quotation for this RFQ.");

      await tx.procurementRfq.update({
        where: { id: rfqId },
        data: {
          status: "AWARDED",
          awardedVendorId: body.vendorId,
          awardRationale: body.rationale,
          awardedById: ctx.userId,
          awardedAt: new Date(),
        },
      });

      await tx.vendorQuotation.update({
        where: { id: quotation.id },
        data: { status: "ACCEPTED_FOR_EVALUATION" },
      });

      let createdPo = null;
      if (body.createPo && body.storeId) {
        const poNumber = await nextDocumentNumber(tx, tenantId, "PO");
        const itemLines = quotation.lines.filter((l) => l.itemId);
        if (itemLines.length === 0) {
          throw new BadRequestException("Cannot auto-create PO without mapped inventory item IDs.");
        }
        createdPo = await tx.purchaseOrder.create({
          data: {
            tenantId,
            poNumber,
            vendorId: body.vendorId,
            storeId: body.storeId,
            propertyId: rfq.propertyId,
            requisitionId: rfq.requisitionId,
            rfqId: rfq.id,
            quotationId: quotation.id,
            status: "DRAFT",
            subtotalInr: quotation.subtotalInr,
            discountInr: quotation.discountInr,
            freightInr: quotation.freightInr,
            taxInr: quotation.taxInr,
            totalInr: quotation.landedTotalInr,
            paymentTerms: quotation.paymentTerms,
            createdById: ctx.userId,
            items: {
              create: itemLines.map((l) => ({
                tenantId,
                itemId: l.itemId!,
                quantity: l.quantity,
                unitPriceInr: l.unitPriceInr,
                lineTotalInr: l.lineTotalInr,
              })),
            },
          },
          include: { items: true },
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "RFQ_AWARDED",
          entityType: "procurement_rfqs",
          entityId: rfqId,
          metadata: { vendorId: body.vendorId, quotationId: quotation.id, poId: createdPo?.id ?? null },
        },
      });

      return { rfqId, awardedVendorId: body.vendorId, quotationId: quotation.id, purchaseOrder: createdPo };
    });
  }

  async amendPurchaseOrder(
    ctx: ServerAuthContext,
    poId: string,
    body: { reason: string; expectedDeliveryAt?: string; paymentTerms?: string; freightInr?: number }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.reason?.trim()) throw new BadRequestException("Amendment reason is required.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({ where: { id: poId, tenantId } });
      if (!po) throw new NotFoundException("Purchase order not found.");

      const previousJson = {
        expectedDeliveryAt: po.expectedDeliveryAt,
        paymentTerms: po.paymentTerms,
        freightInr: Number(po.freightInr),
        totalInr: Number(po.totalInr),
      };
      const nextFreight = body.freightInr !== undefined ? roundInr(body.freightInr) : Number(po.freightInr);
      const nextTotal = roundInr(Number(po.subtotalInr) - Number(po.discountInr) + nextFreight + Number(po.taxInr));
      const updatedJson = {
        expectedDeliveryAt: body.expectedDeliveryAt ?? po.expectedDeliveryAt,
        paymentTerms: body.paymentTerms ?? po.paymentTerms,
        freightInr: nextFreight,
        totalInr: nextTotal,
      };

      const nextCount = po.amendmentCount + 1;
      await tx.purchaseOrderAmendment.create({
        data: {
          tenantId,
          purchaseOrderId: poId,
          amendmentNo: nextCount,
          reason: body.reason,
          previousJson,
          updatedJson,
          amendedById: ctx.userId,
        },
      });

      return tx.purchaseOrder.update({
        where: { id: poId },
        data: {
          expectedDeliveryAt: body.expectedDeliveryAt ? new Date(body.expectedDeliveryAt) : po.expectedDeliveryAt,
          paymentTerms: body.paymentTerms ?? po.paymentTerms,
          freightInr: nextFreight,
          totalInr: nextTotal,
          amendmentCount: nextCount,
        },
        include: { amendments: { orderBy: { amendmentNo: "desc" } } },
      });
    });
  }

  async dispatchPurchaseOrder(ctx: ServerAuthContext, poId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({ where: { id: poId, tenantId } });
      if (!po) throw new NotFoundException("Purchase order not found.");
      if (po.status !== "APPROVED") {
        throw new BadRequestException("Only APPROVED purchase orders can be dispatched to vendor.");
      }
      return tx.purchaseOrder.update({
        where: { id: poId },
        data: { status: "SENT_TO_VENDOR", sentAt: new Date() },
      });
    });
  }
}
