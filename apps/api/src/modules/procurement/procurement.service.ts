import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { roundInr } from "@facility360/billing";
import {
  CreateContractInput,
  CreateInventoryItemInput,
  CreatePurchaseOrderInput,
  CreateStoreInput,
  CreateVendorInput,
  StockIssueInput,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import {
  assertScopedPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { nextDocumentNumber } from "../../common/doc-number";
import { AuthorizationService } from "../auth/authorization.service";

@Injectable()
export class ProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly authorizationService?: AuthorizationService
  ) {}

  async listContracts(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.serviceContract.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: { client: true, property: true },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createContract(ctx: ServerAuthContext, dto: CreateContractInput) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, dto.propertyId);
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt) {
      throw new BadRequestException("Contract end date must be after start date.");
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const client = await tx.client.findFirst({
        where: { id: dto.clientId, tenantId, deletedAt: null },
      });
      if (!client) {
        throw new NotFoundException("Client not found in tenant.");
      }
      if (dto.propertyId) {
        const property = await tx.property.findFirst({
          where: { id: dto.propertyId, tenantId, deletedAt: null },
        });
        if (!property) {
          throw new NotFoundException("Property not found in tenant.");
        }
      }

      const existing = await tx.serviceContract.findFirst({
        where: { tenantId, contractNumber: dto.contractNumber },
      });
      if (existing) {
        throw new ConflictException(`Contract number ${dto.contractNumber} already exists.`);
      }

      const contract = await tx.serviceContract.create({
        data: {
          tenantId,
          clientId: dto.clientId,
          propertyId: dto.propertyId,
          contractNumber: dto.contractNumber,
          title: dto.title,
          contractValueInr: roundInr(dto.contractValueInr),
          startsAt,
          endsAt,
          status: "ACTIVE",
          createdBy: ctx.userId,
        },
        include: { client: true, property: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "SERVICE_CONTRACT_CREATED",
          entityType: "service_contracts",
          entityId: contract.id,
          metadata: { contractNumber: contract.contractNumber },
        },
      });

      return contract;
    });
  }

  async listVendors(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.vendor.findMany({
        where: { tenantId },
        orderBy: { name: "asc" },
      })
    );
  }

  async createVendor(ctx: ServerAuthContext, dto: CreateVendorInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.create({
        data: {
          tenantId,
          name: dto.name,
          category: dto.category,
          gstin: dto.gstin,
          contactName: dto.contactName,
          contactEmail: dto.contactEmail,
          contactPhone: dto.contactPhone,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "VENDOR_CREATED",
          entityType: "vendors",
          entityId: vendor.id,
          metadata: { name: vendor.name, category: vendor.category },
        },
      });

      return vendor;
    });
  }

  async listStores(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.inventoryStore.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: { property: true },
        orderBy: { name: "asc" },
      })
    );
  }

  async createStore(ctx: ServerAuthContext, dto: CreateStoreInput) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, dto.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.inventoryStore.findFirst({
        where: { tenantId, code: dto.code },
      });
      if (existing) {
        throw new ConflictException(`Store code ${dto.code} already exists.`);
      }
      if (dto.propertyId) {
        const property = await tx.property.findFirst({
          where: { id: dto.propertyId, tenantId, deletedAt: null },
        });
        if (!property) {
          throw new NotFoundException("Property not found in tenant.");
        }
      }
      return tx.inventoryStore.create({
        data: {
          tenantId,
          propertyId: dto.propertyId,
          name: dto.name,
          code: dto.code,
        },
        include: { property: true },
      });
    });
  }

  async listItems(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.inventoryItem.findMany({
        where: { tenantId },
        orderBy: { name: "asc" },
      })
    );
  }

  async createItem(ctx: ServerAuthContext, dto: CreateInventoryItemInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.inventoryItem.findFirst({
        where: { tenantId, sku: dto.sku },
      });
      if (existing) {
        throw new ConflictException(`SKU ${dto.sku} already exists.`);
      }
      return tx.inventoryItem.create({
        data: {
          tenantId,
          sku: dto.sku,
          name: dto.name,
          category: dto.category,
          hsnCode: dto.hsnCode,
          uom: dto.uom,
          reorderLevel: dto.reorderLevel,
        },
      });
    });
  }

  async listStockBalances(ctx: ServerAuthContext, storeId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.stockBalance.findMany({
        where: {
          tenantId,
          ...(storeId ? { storeId } : {}),
          ...(ctx.allowedPropertyIds !== null ? { store: propertyScopeWhere(ctx) } : {}),
        },
        include: { store: true, item: true },
        orderBy: { updatedAt: "desc" },
      })
    );
  }

  async listStockMovements(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.stockMovement.findMany({
        where: {
          tenantId,
          ...(ctx.allowedPropertyIds !== null ? { store: propertyScopeWhere(ctx) } : {}),
        },
        include: { store: true, item: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async issueStock(ctx: ServerAuthContext, dto: StockIssueInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const store = await tx.inventoryStore.findFirst({
        where: { id: dto.storeId, tenantId },
        select: { id: true, propertyId: true },
      });
      if (!store) {
        throw new NotFoundException("Inventory store not found in tenant.");
      }
      assertScopedPropertyAccess(ctx, store.propertyId);

      const balance = await tx.stockBalance.findUnique({
        where: {
          tenantId_storeId_itemId: {
            tenantId,
            storeId: dto.storeId,
            itemId: dto.itemId,
          },
        },
        include: { store: true, item: true },
      });
      if (!balance) {
        throw new BadRequestException("Insufficient stock balance: item is not stocked in store.");
      }

      const currentQty = Number(balance.quantity);
      if (currentQty < dto.quantity) {
        throw new BadRequestException(
          `Insufficient stock balance: available ${currentQty}, requested ${dto.quantity}.`
        );
      }

      const updatedBalance = await tx.stockBalance.update({
        where: { id: balance.id },
        data: { quantity: currentQty - dto.quantity },
        include: { store: true, item: true },
      });

      const movement = await tx.stockMovement.create({
        data: {
          tenantId,
          storeId: dto.storeId,
          itemId: dto.itemId,
          movementType: "ISSUE_OUT",
          quantity: dto.quantity,
          referenceNote: dto.referenceNote ?? "Material issue from store",
          performedById: ctx.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "STOCK_ISSUED",
          entityType: "stock_movements",
          entityId: movement.id,
          metadata: {
            storeId: dto.storeId,
            itemId: dto.itemId,
            quantity: dto.quantity,
            remainingQty: Number(updatedBalance.quantity),
          },
        },
      });

      return { balance: updatedBalance, movement };
    });
  }

  async listPurchaseOrders(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.purchaseOrder.findMany({
        where: {
          tenantId,
          ...(ctx.allowedPropertyIds !== null
            ? { OR: [propertyScopeWhere(ctx), { store: propertyScopeWhere(ctx) }] }
            : {}),
        },
        include: {
          vendor: true,
          store: true,
          property: true,
          items: { include: { item: true } },
          goodsReceipts: true,
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createPurchaseOrder(ctx: ServerAuthContext, dto: CreatePurchaseOrderInput) {
    const tenantId = requireTenantId(ctx);
    if (dto.propertyId) {
      assertScopedPropertyAccess(ctx, dto.propertyId);
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({
        where: { id: dto.vendorId, tenantId },
      });
      if (!vendor) {
        throw new NotFoundException("Vendor not found in tenant.");
      }

      const store = await tx.inventoryStore.findFirst({
        where: { id: dto.storeId, tenantId },
      });
      if (!store) {
        throw new NotFoundException("Inventory store not found in tenant.");
      }
      assertScopedPropertyAccess(ctx, dto.propertyId ?? store.propertyId);

      const itemIds = [...new Set(dto.items.map((i) => i.itemId))];
      const dbItems = await tx.inventoryItem.findMany({
        where: { tenantId, id: { in: itemIds } },
      });
      if (dbItems.length !== itemIds.length) {
        throw new NotFoundException("One or more inventory items were not found in tenant.");
      }

      const computedLines = dto.items.map((line) => {
        const lineTotalInr = roundInr(line.quantity * line.unitPriceInr);
        return {
          tenantId,
          itemId: line.itemId,
          quantity: line.quantity,
          unitPriceInr: roundInr(line.unitPriceInr),
          lineTotalInr,
        };
      });
      const subtotalInr = roundInr(computedLines.reduce((sum, l) => sum + l.lineTotalInr, 0));
      const poNumber = await nextDocumentNumber(tx, tenantId, "PO");

      const po = await tx.purchaseOrder.create({
        data: {
          tenantId,
          poNumber,
          vendorId: dto.vendorId,
          storeId: dto.storeId,
          propertyId: dto.propertyId,
          status: "DRAFT",
          subtotalInr,
          totalInr: subtotalInr,
          createdById: ctx.userId,
          items: {
            create: computedLines,
          },
        },
        include: {
          vendor: true,
          store: true,
          items: { include: { item: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "PURCHASE_ORDER_CREATED",
          entityType: "purchase_orders",
          entityId: po.id,
          metadata: { poNumber: po.poNumber, totalInr: Number(po.totalInr) },
        },
      });

      return po;
    });
  }

  async approvePurchaseOrder(ctx: ServerAuthContext, poId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: poId, tenantId },
        include: { store: { select: { propertyId: true } } },
      });
      if (!po) {
        throw new NotFoundException("Purchase order not found.");
      }
      assertScopedPropertyAccess(ctx, po.propertyId ?? po.store?.propertyId);
      if (po.status !== "DRAFT") {
        throw new ConflictException(`Purchase order ${po.poNumber} is already ${po.status}.`);
      }

      if (this.authorizationService) {
        await this.authorizationService.checkApprovalAuthority(ctx, {
          module: "PROCUREMENT",
          action: "APPROVE",
          amountInr: Number(po.totalInr),
          creatorUserId: po.createdById,
          propertyId: po.propertyId ?? po.store?.propertyId,
        });
      }

      const updated = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: "APPROVED",
          approvedById: ctx.userId,
          approvedAt: new Date(),
        },
        include: {
          vendor: true,
          store: true,
          items: { include: { item: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "PURCHASE_ORDER_APPROVED",
          entityType: "purchase_orders",
          entityId: po.id,
          metadata: { poNumber: po.poNumber },
        },
      });

      return updated;
    });
  }

  async receiveGoods(ctx: ServerAuthContext, poId: string, notes?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: poId, tenantId },
        include: { items: true, store: { select: { propertyId: true } } },
      });
      if (!po) {
        throw new NotFoundException("Purchase order not found.");
      }
      assertScopedPropertyAccess(ctx, po.propertyId ?? po.store?.propertyId);
      if (po.status !== "APPROVED" && po.status !== "PARTIALLY_RECEIVED") {
        throw new ConflictException(
          `Cannot receive GRN for purchase order in ${po.status} status. Approve the PO first.`
        );
      }

      const grnNumber = await nextDocumentNumber(tx, tenantId, "GRN");
      const grn = await tx.goodsReceipt.create({
        data: {
          tenantId,
          grnNumber,
          purchaseOrderId: po.id,
          receivedById: ctx.userId,
          notes: notes ?? `Full receipt for ${po.poNumber}`,
        },
      });

      for (const poItem of po.items) {
        const remainingQty = Number(poItem.quantity) - Number(poItem.receivedQty);
        if (remainingQty <= 0) continue;

        await tx.purchaseOrderItem.update({
          where: { id: poItem.id },
          data: { receivedQty: poItem.quantity },
        });

        await tx.stockBalance.upsert({
          where: {
            tenantId_storeId_itemId: {
              tenantId,
              storeId: po.storeId,
              itemId: poItem.itemId,
            },
          },
          update: {
            quantity: { increment: remainingQty },
          },
          create: {
            tenantId,
            storeId: po.storeId,
            itemId: poItem.itemId,
            quantity: remainingQty,
          },
        });

        await tx.stockMovement.create({
          data: {
            tenantId,
            storeId: po.storeId,
            itemId: poItem.itemId,
            movementType: "GRN_IN",
            quantity: remainingQty,
            referenceNote: `GRN ${grnNumber} (${po.poNumber})`,
            performedById: ctx.userId,
          },
        });
      }

      const updatedPo = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: "RECEIVED" },
        include: {
          vendor: true,
          store: true,
          items: { include: { item: true } },
          goodsReceipts: true,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "GRN_RECEIVED",
          entityType: "goods_receipts",
          entityId: grn.id,
          metadata: { grnNumber, poNumber: po.poNumber },
        },
      });

      return { goodsReceipt: grn, purchaseOrder: updatedPo };
    });
  }
}
