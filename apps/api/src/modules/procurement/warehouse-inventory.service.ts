import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { roundInr } from "@facility360/billing";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertScopedPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";

@Injectable()
export class WarehouseInventoryService {
  constructor(private readonly prisma: PrismaService) {}

  // ============================================================================
  // WAREHOUSES & HIERARCHICAL STORAGE LOCATIONS
  // ============================================================================

  async listWarehouses(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.warehouse.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: {
          property: { select: { id: true, name: true } },
          stores: { select: { id: true, name: true, code: true, storeType: true } },
          _count: { select: { locations: true } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async createWarehouse(
    ctx: ServerAuthContext,
    body: { code: string; name: string; category?: string; propertyId?: string; address?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.warehouse.findFirst({ where: { tenantId, code: body.code } });
      if (existing) throw new ConflictException(`Warehouse code ${body.code} already exists.`);
      return tx.warehouse.create({
        data: {
          tenantId,
          code: body.code,
          name: body.name,
          category: body.category ?? "CENTRAL",
          propertyId: body.propertyId,
          address: body.address,
          managerId: ctx.userId,
        },
      });
    });
  }

  async listLocations(ctx: ServerAuthContext, storeId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.storageLocation.findMany({
        where: { tenantId, ...(storeId ? { storeId } : {}) },
        include: {
          store: { select: { id: true, name: true, code: true } },
          parent: { select: { id: true, code: true, locationType: true } },
        },
        orderBy: { code: "asc" },
      })
    );
  }

  async createLocation(
    ctx: ServerAuthContext,
    body: {
      storeId: string;
      warehouseId?: string;
      parentId?: string;
      locationType: string;
      code: string;
      barcode?: string;
      capacity?: number;
      allowedCategory?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const store = await tx.inventoryStore.findFirst({ where: { id: body.storeId, tenantId } });
      if (!store) throw new NotFoundException("Store not found in tenant.");
      if (body.parentId) {
        const parent = await tx.storageLocation.findFirst({
          where: { id: body.parentId, tenantId, storeId: body.storeId },
        });
        if (!parent) throw new BadRequestException("Parent location must belong to the same store.");
      }
      return tx.storageLocation.create({
        data: {
          tenantId,
          storeId: body.storeId,
          warehouseId: body.warehouseId ?? store.warehouseId,
          parentId: body.parentId,
          locationType: body.locationType,
          code: body.code,
          barcode: body.barcode,
          capacity: body.capacity,
          allowedCategory: body.allowedCategory,
        },
      });
    });
  }

  // ============================================================================
  // ITEM LOOKUP & UNIT CONVERSIONS
  // ============================================================================

  async lookupItemByCode(ctx: ServerAuthContext, code: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const item = await tx.inventoryItem.findFirst({
        where: { tenantId, OR: [{ sku: code }, { barcode: code }] },
        include: {
          conversions: true,
          balances: { include: { store: { select: { id: true, name: true, code: true } } } },
        },
      });
      if (!item) throw new NotFoundException(`No inventory item found for SKU/barcode ${code}.`);
      return item;
    });
  }

  async addUnitConversion(
    ctx: ServerAuthContext,
    itemId: string,
    body: { fromUnit: string; toUnit: string; factor: number; precision?: number }
  ) {
    const tenantId = requireTenantId(ctx);
    if (body.factor <= 0) throw new BadRequestException("Conversion factor must be positive.");
    return this.prisma.withTenant(tenantId, async (tx) => {
      const item = await tx.inventoryItem.findFirst({ where: { id: itemId, tenantId } });
      if (!item) throw new NotFoundException("Inventory item not found.");
      return tx.unitConversion.upsert({
        where: { tenantId_itemId_fromUnit_toUnit: { tenantId, itemId, fromUnit: body.fromUnit, toUnit: body.toUnit } },
        create: {
          tenantId,
          itemId,
          fromUnit: body.fromUnit,
          toUnit: body.toUnit,
          factor: body.factor,
          precision: body.precision ?? 3,
        },
        update: { factor: body.factor, precision: body.precision ?? 3 },
      });
    });
  }

  // ============================================================================
  // DETAILED GRN, QUALITY INSPECTION, BATCH/SERIAL & SUPPLIER RETURN
  // ============================================================================

  async recordDetailedGrn(
    ctx: ServerAuthContext,
    poId: string,
    body: {
      deliveryNoteRef?: string;
      notes?: string;
      lines: Array<{
        poItemId?: string;
        itemId: string;
        receivedQty: number;
        acceptedQty: number;
        rejectedQty?: number;
        batchNumber?: string;
        serialNumber?: string;
        expiryDate?: string;
        locationId?: string;
        notes?: string;
      }>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.lines?.length) throw new BadRequestException("At least one GRN line is required.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: poId, tenantId },
        include: { items: true },
      });
      if (!po) throw new NotFoundException("Purchase order not found.");
      if (!["APPROVED", "SENT_TO_VENDOR", "ACKNOWLEDGED", "PARTIALLY_RECEIVED"].includes(po.status)) {
        throw new BadRequestException("PO must be approved/sent before recording goods receipt.");
      }

      for (const line of body.lines) {
        const rej = line.rejectedQty ?? 0;
        if (line.receivedQty <= 0 || line.acceptedQty < 0 || rej < 0) {
          throw new BadRequestException("Invalid GRN quantities.");
        }
        if (Math.abs(line.acceptedQty + rej - line.receivedQty) > 0.001) {
          throw new BadRequestException("Accepted + Rejected quantity must equal Received quantity.");
        }
      }

      const grnNumber = await nextDocumentNumber(tx, tenantId, "GRN");
      const hasRejections = body.lines.some((l) => (l.rejectedQty ?? 0) > 0);

      const grn = await tx.goodsReceipt.create({
        data: {
          tenantId,
          grnNumber,
          purchaseOrderId: po.id,
          deliveryNoteRef: body.deliveryNoteRef,
          inspectionStatus: hasRejections ? "ACCEPTED_WITH_OBSERVATION" : "ACCEPTED",
          receivedById: ctx.userId,
          notes: body.notes,
          lines: {
            create: body.lines.map((l) => ({
              tenantId,
              poItemId: l.poItemId,
              itemId: l.itemId,
              receivedQty: l.receivedQty,
              acceptedQty: l.acceptedQty,
              rejectedQty: l.rejectedQty ?? 0,
              batchNumber: l.batchNumber,
              serialNumber: l.serialNumber,
              expiryDate: l.expiryDate ? new Date(l.expiryDate) : undefined,
              notes: l.notes,
            })),
          },
        },
        include: { lines: true },
      });

      for (const line of body.lines) {
        const poItem = po.items.find((pi) => pi.id === line.poItemId || pi.itemId === line.itemId);
        const unitCost = poItem ? Number(poItem.unitPriceInr) : 0;

        if (poItem && line.acceptedQty > 0) {
          await tx.purchaseOrderItem.update({
            where: { id: poItem.id },
            data: { receivedQty: Number(poItem.receivedQty) + line.acceptedQty },
          });
        }

        if (line.acceptedQty > 0) {
          await tx.stockBalance.upsert({
            where: { tenantId_storeId_itemId: { tenantId, storeId: po.storeId, itemId: line.itemId } },
            create: { tenantId, storeId: po.storeId, itemId: line.itemId, quantity: line.acceptedQty },
            update: { quantity: { increment: line.acceptedQty } },
          });

          await tx.stockMovement.create({
            data: {
              tenantId,
              storeId: po.storeId,
              itemId: line.itemId,
              movementType: "GRN_IN",
              quantity: line.acceptedQty,
              referenceNote: `${grnNumber} (${po.poNumber})`,
              performedById: ctx.userId,
            },
          });

          if (line.batchNumber || line.serialNumber || line.expiryDate) {
            await tx.inventoryBatch.create({
              data: {
                tenantId,
                itemId: line.itemId,
                storeId: po.storeId,
                locationId: line.locationId,
                vendorId: po.vendorId,
                grnId: grn.id,
                batchNumber: line.batchNumber ?? `BATCH-${grnNumber}`,
                serialNumber: line.serialNumber,
                expiryDate: line.expiryDate ? new Date(line.expiryDate) : undefined,
                quantityOnHand: line.acceptedQty,
                unitCostInr: unitCost,
                status: "AVAILABLE",
              },
            });
          }
        }

        // Rejected items go to QUARANTINE and NEVER enter available StockBalance
        if ((line.rejectedQty ?? 0) > 0) {
          await tx.inventoryBatch.create({
            data: {
              tenantId,
              itemId: line.itemId,
              storeId: po.storeId,
              locationId: line.locationId,
              vendorId: po.vendorId,
              grnId: grn.id,
              batchNumber: line.batchNumber ?? `REJ-${grnNumber}`,
              serialNumber: line.serialNumber,
              quantityOnHand: line.rejectedQty ?? 0,
              unitCostInr: unitCost,
              status: "QUARANTINE",
            },
          });
        }
      }

      const refreshedItems = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: po.id } });
      const allReceived = refreshedItems.every((i) => Number(i.receivedQty) >= Number(i.quantity));
      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: allReceived ? "FULLY_RECEIVED" : "PARTIALLY_RECEIVED" },
      });

      return grn;
    });
  }

  async recordQualityInspection(
    ctx: ServerAuthContext,
    grnId: string,
    body: { inspectionType?: string; result: string; findings?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const grn = await tx.goodsReceipt.findFirst({ where: { id: grnId, tenantId } });
      if (!grn) throw new NotFoundException("GRN not found.");

      const inspection = await tx.qualityInspection.create({
        data: {
          tenantId,
          grnId,
          inspectionType: body.inspectionType ?? "QUANTITY_AND_VISUAL",
          result: body.result,
          findings: body.findings,
          inspectorId: ctx.userId,
        },
      });
      await tx.goodsReceipt.update({
        where: { id: grnId },
        data: { inspectionStatus: body.result },
      });
      return inspection;
    });
  }

  async createSupplierReturn(
    ctx: ServerAuthContext,
    body: {
      vendorId: string;
      purchaseOrderId?: string;
      grnId?: string;
      itemId: string;
      storeId: string;
      quantity: number;
      reason: string;
      deductFromAvailableStock?: boolean;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (body.quantity <= 0) throw new BadRequestException("Return quantity must be positive.");
    return this.prisma.withTenant(tenantId, async (tx) => {
      const returnNumber = await nextDocumentNumber(tx, tenantId, "RET");

      if (body.deductFromAvailableStock) {
        const balance = await tx.stockBalance.findFirst({
          where: { tenantId, storeId: body.storeId, itemId: body.itemId },
        });
        if (!balance || Number(balance.quantity) < body.quantity) {
          throw new BadRequestException("Insufficient available stock for supplier return.");
        }
        await tx.stockBalance.update({
          where: { id: balance.id },
          data: { quantity: { decrement: body.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            tenantId,
            storeId: body.storeId,
            itemId: body.itemId,
            movementType: "SUPPLIER_RETURN",
            quantity: body.quantity,
            referenceNote: `${returnNumber}: ${body.reason}`,
            performedById: ctx.userId,
          },
        });
      }

      return tx.supplierReturn.create({
        data: {
          tenantId,
          returnNumber,
          vendorId: body.vendorId,
          purchaseOrderId: body.purchaseOrderId,
          grnId: body.grnId,
          itemId: body.itemId,
          storeId: body.storeId,
          quantity: body.quantity,
          reason: body.reason,
          status: "REQUESTED",
          createdById: ctx.userId,
        },
      });
    });
  }

  // ============================================================================
  // STOCK RESERVATIONS, TRANSFERS & PHYSICAL STOCKTAKING
  // ============================================================================

  async listReservations(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.inventoryReservation.findMany({
        where: { tenantId },
        include: {
          item: { select: { id: true, sku: true, name: true, uom: true } },
          store: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async reserveStock(
    ctx: ServerAuthContext,
    body: { itemId: string; storeId: string; locationId?: string; workOrderId?: string; quantity: number }
  ) {
    const tenantId = requireTenantId(ctx);
    if (body.quantity <= 0) throw new BadRequestException("Reservation quantity must be positive.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Lock balance row to prevent concurrent over-reservation
      const balances = await tx.$queryRaw<Array<{ id: string; quantity: string }>>`
        SELECT id, quantity::text FROM stock_balances
        WHERE tenant_id = ${tenantId}::uuid AND store_id = ${body.storeId}::uuid AND item_id = ${body.itemId}::uuid
        FOR UPDATE
      `;
      const onHand = balances[0] ? Number(balances[0].quantity) : 0;

      const activeRes = await tx.inventoryReservation.aggregate({
        where: { tenantId, storeId: body.storeId, itemId: body.itemId, status: { in: ["RESERVED", "PARTIALLY_ISSUED"] } },
        _sum: { quantityReserved: true, quantityIssued: true },
      });
      const alreadyReserved =
        Number(activeRes._sum.quantityReserved ?? 0) - Number(activeRes._sum.quantityIssued ?? 0);
      const available = onHand - alreadyReserved;

      if (available < body.quantity) {
        throw new BadRequestException(
          `Insufficient available stock to reserve. On hand: ${onHand}, Reserved: ${alreadyReserved}, Available: ${available}.`
        );
      }

      const reservation = await tx.inventoryReservation.create({
        data: {
          tenantId,
          itemId: body.itemId,
          storeId: body.storeId,
          locationId: body.locationId,
          workOrderId: body.workOrderId,
          quantityRequested: body.quantity,
          quantityReserved: body.quantity,
          status: "RESERVED",
          requestedById: ctx.userId,
          approvedById: ctx.userId,
        },
      });

      await tx.stockMovement.create({
        data: {
          tenantId,
          storeId: body.storeId,
          itemId: body.itemId,
          movementType: "RESERVATION",
          quantity: body.quantity,
          referenceNote: `Reservation ${reservation.id}`,
          performedById: ctx.userId,
        },
      });

      return reservation;
    });
  }

  async releaseReservation(ctx: ServerAuthContext, reservationId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const res = await tx.inventoryReservation.findFirst({ where: { id: reservationId, tenantId } });
      if (!res) throw new NotFoundException("Reservation not found.");
      if (["RELEASED", "ISSUED", "CANCELLED"].includes(res.status)) {
        throw new BadRequestException("Reservation is already closed.");
      }

      const remaining = Number(res.quantityReserved) - Number(res.quantityIssued);
      await tx.stockMovement.create({
        data: {
          tenantId,
          storeId: res.storeId,
          itemId: res.itemId,
          movementType: "RESERVATION_RELEASE",
          quantity: remaining,
          referenceNote: `Released reservation ${res.id}`,
          performedById: ctx.userId,
        },
      });

      return tx.inventoryReservation.update({
        where: { id: res.id },
        data: { status: "RELEASED" },
      });
    });
  }

  async listTransfers(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.stockTransfer.findMany({
        where: { tenantId },
        include: {
          sourceStore: { select: { id: true, name: true, code: true } },
          destinationStore: { select: { id: true, name: true, code: true } },
          lines: { include: { item: { select: { id: true, sku: true, name: true, uom: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createTransfer(
    ctx: ServerAuthContext,
    body: {
      sourceStoreId: string;
      destinationStoreId: string;
      notes?: string;
      lines: Array<{ itemId: string; requestedQty: number }>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (body.sourceStoreId === body.destinationStoreId) {
      throw new BadRequestException("Source and destination stores must differ.");
    }
    if (!body.lines?.length) throw new BadRequestException("At least one transfer line is required.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [src, dst] = await Promise.all([
        tx.inventoryStore.findFirst({ where: { id: body.sourceStoreId, tenantId } }),
        tx.inventoryStore.findFirst({ where: { id: body.destinationStoreId, tenantId } }),
      ]);
      if (!src || !dst) throw new NotFoundException("Source or destination store not found in tenant.");

      const transferNumber = await nextDocumentNumber(tx, tenantId, "TRF");
      return tx.stockTransfer.create({
        data: {
          tenantId,
          transferNumber,
          sourceStoreId: body.sourceStoreId,
          destinationStoreId: body.destinationStoreId,
          status: "REQUESTED",
          requestedById: ctx.userId,
          notes: body.notes,
          lines: {
            create: body.lines.map((l) => ({
              tenantId,
              itemId: l.itemId,
              requestedQty: l.requestedQty,
            })),
          },
        },
        include: { lines: true },
      });
    });
  }

  async dispatchTransfer(ctx: ServerAuthContext, transferId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const trf = await tx.stockTransfer.findFirst({
        where: { id: transferId, tenantId },
        include: { lines: true },
      });
      if (!trf) throw new NotFoundException("Stock transfer not found.");
      if (!["REQUESTED", "APPROVED"].includes(trf.status)) {
        throw new BadRequestException("Transfer cannot be dispatched from its current state.");
      }

      for (const line of trf.lines) {
        const qty = Number(line.requestedQty);
        const bal = await tx.stockBalance.findFirst({
          where: { tenantId, storeId: trf.sourceStoreId, itemId: line.itemId },
        });
        if (!bal || Number(bal.quantity) < qty) {
          throw new BadRequestException(`Insufficient stock in source store for item ${line.itemId}.`);
        }
        await tx.stockBalance.update({
          where: { id: bal.id },
          data: { quantity: { decrement: qty } },
        });
        await tx.stockTransferLine.update({
          where: { id: line.id },
          data: { dispatchedQty: qty },
        });
        await tx.stockMovement.create({
          data: {
            tenantId,
            storeId: trf.sourceStoreId,
            itemId: line.itemId,
            movementType: "STOCK_TRANSFER_OUT",
            quantity: qty,
            referenceNote: `${trf.transferNumber} -> In-Transit`,
            performedById: ctx.userId,
          },
        });
      }

      return tx.stockTransfer.update({
        where: { id: trf.id },
        data: { status: "IN_TRANSIT", approvedById: ctx.userId, dispatchedAt: new Date() },
        include: { lines: true },
      });
    });
  }

  async receiveTransfer(ctx: ServerAuthContext, transferId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const trf = await tx.stockTransfer.findFirst({
        where: { id: transferId, tenantId },
        include: { lines: true },
      });
      if (!trf) throw new NotFoundException("Stock transfer not found.");
      if (trf.status !== "IN_TRANSIT") {
        throw new BadRequestException("Only IN_TRANSIT transfers can be received.");
      }

      for (const line of trf.lines) {
        const qty = Number(line.dispatchedQty);
        await tx.stockBalance.upsert({
          where: { tenantId_storeId_itemId: { tenantId, storeId: trf.destinationStoreId, itemId: line.itemId } },
          create: { tenantId, storeId: trf.destinationStoreId, itemId: line.itemId, quantity: qty },
          update: { quantity: { increment: qty } },
        });
        await tx.stockTransferLine.update({
          where: { id: line.id },
          data: { receivedQty: qty },
        });
        await tx.stockMovement.create({
          data: {
            tenantId,
            storeId: trf.destinationStoreId,
            itemId: line.itemId,
            movementType: "STOCK_TRANSFER_IN",
            quantity: qty,
            referenceNote: `${trf.transferNumber} received`,
            performedById: ctx.userId,
          },
        });
      }

      return tx.stockTransfer.update({
        where: { id: trf.id },
        data: { status: "RECEIVED", receivedById: ctx.userId, receivedAt: new Date() },
        include: { lines: true },
      });
    });
  }

  // ============================================================================
  // PHYSICAL STOCKTAKE & ADJUSTMENT APPROVAL
  // ============================================================================

  async listStocktakes(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.stocktake.findMany({
        where: { tenantId },
        include: {
          store: { select: { id: true, name: true, code: true } },
          lines: { include: { item: { select: { id: true, sku: true, name: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async startStocktake(ctx: ServerAuthContext, body: { storeId: string; auditType?: string }) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const store = await tx.inventoryStore.findFirst({ where: { id: body.storeId, tenantId } });
      if (!store) throw new NotFoundException("Store not found.");

      const balances = await tx.stockBalance.findMany({
        where: { tenantId, storeId: body.storeId },
      });
      const auditNumber = await nextDocumentNumber(tx, tenantId, "STK");

      return tx.stocktake.create({
        data: {
          tenantId,
          auditNumber,
          storeId: body.storeId,
          auditType: body.auditType ?? "CYCLE_COUNT",
          status: "OPEN",
          startedById: ctx.userId,
          lines: {
            create: balances.map((b) => ({
              tenantId,
              itemId: b.itemId,
              bookQty: b.quantity,
            })),
          },
        },
        include: { lines: true },
      });
    });
  }

  async submitStocktakeCounts(
    ctx: ServerAuthContext,
    stocktakeId: string,
    counts: Array<{ itemId: string; countedQty: number; reason?: string }>
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const stk = await tx.stocktake.findFirst({
        where: { id: stocktakeId, tenantId },
        include: { lines: true },
      });
      if (!stk) throw new NotFoundException("Stocktake not found.");
      if (stk.status !== "OPEN") throw new BadRequestException("Stocktake is no longer open for counting.");

      for (const c of counts) {
        const line = stk.lines.find((l) => l.itemId === c.itemId);
        if (line) {
          const variance = Number(c.countedQty) - Number(line.bookQty);
          await tx.stocktakeLine.update({
            where: { id: line.id },
            data: { countedQty: c.countedQty, varianceQty: variance, reason: c.reason },
          });
        }
      }

      return tx.stocktake.update({
        where: { id: stk.id },
        data: { status: "PENDING_APPROVAL" },
        include: { lines: true },
      });
    });
  }

  async approveStocktake(ctx: ServerAuthContext, stocktakeId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const stk = await tx.stocktake.findFirst({
        where: { id: stocktakeId, tenantId },
        include: { lines: true },
      });
      if (!stk) throw new NotFoundException("Stocktake not found.");
      if (stk.status !== "PENDING_APPROVAL") {
        throw new BadRequestException("Stocktake must be PENDING_APPROVAL to post adjustments.");
      }

      for (const line of stk.lines) {
        if (line.countedQty === null || line.varianceQty === null) continue;
        const variance = Number(line.varianceQty);
        if (Math.abs(variance) < 0.001) continue;

        await tx.stockBalance.upsert({
          where: { tenantId_storeId_itemId: { tenantId, storeId: stk.storeId, itemId: line.itemId } },
          create: { tenantId, storeId: stk.storeId, itemId: line.itemId, quantity: Math.max(0, Number(line.countedQty)) },
          update: { quantity: Math.max(0, Number(line.countedQty)) },
        });

        await tx.stockMovement.create({
          data: {
            tenantId,
            storeId: stk.storeId,
            itemId: line.itemId,
            movementType: variance > 0 ? "STOCK_FOUND" : "STOCK_LOST",
            quantity: Math.abs(variance),
            referenceNote: `Stocktake ${stk.auditNumber}${line.reason ? `: ${line.reason}` : ""}`,
            performedById: ctx.userId,
          },
        });
      }

      return tx.stocktake.update({
        where: { id: stk.id },
        data: { status: "CLOSED", approvedById: ctx.userId, closedAt: new Date() },
        include: { lines: true },
      });
    });
  }

  // ============================================================================
  // ASSET PROCUREMENT INTEGRATION, VALUATION & REORDER ALERTS
  // ============================================================================

  async registerAssetFromProcurement(
    ctx: ServerAuthContext,
    body: {
      purchaseOrderId: string;
      grnId?: string;
      itemId: string;
      propertyId: string;
      categoryId: string;
      name: string;
      serialNumber?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existingRef = await tx.assetAcquisitionRef.findFirst({
        where: {
          tenantId,
          purchaseOrderId: body.purchaseOrderId,
          itemId: body.itemId,
          ...(body.serialNumber ? { serialNumber: body.serialNumber } : {}),
          status: "REGISTERED",
        },
      });
      if (existingRef) {
        throw new ConflictException("Asset has already been registered for this procurement line/serial.");
      }

      const poItem = await tx.purchaseOrderItem.findFirst({
        where: { tenantId, purchaseOrderId: body.purchaseOrderId, itemId: body.itemId },
      });
      if (!poItem) throw new NotFoundException("Purchase order item not found.");

      const assetCode = await nextDocumentNumber(tx, tenantId, "AST");
      const asset = await tx.asset.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          categoryId: body.categoryId,
          category: "PROCURED_EQUIPMENT",
          assetCode,
          qrToken: `AST-QR-${Date.now().toString(36).toUpperCase()}`,
          locationLabel: "Procured / Pending Commissioning",
          name: body.name,
          serialNumber: body.serialNumber,
          purchaseCostInr: poItem.unitPriceInr,
        },
      });

      const ref = await tx.assetAcquisitionRef.create({
        data: {
          tenantId,
          purchaseOrderId: body.purchaseOrderId,
          grnId: body.grnId,
          itemId: body.itemId,
          propertyId: body.propertyId,
          assetId: asset.id,
          serialNumber: body.serialNumber,
          acquisitionCost: poItem.unitPriceInr,
          status: "REGISTERED",
        },
      });

      return { asset, acquisitionRef: ref };
    });
  }

  async getDashboardAndReports(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        pendingReqs,
        openRfqs,
        openPos,
        balances,
        reservations,
        inTransitTransfers,
        quarantineBatches,
        openStocktakes,
      ] = await Promise.all([
        tx.purchaseRequisition.count({ where: { tenantId, status: { in: ["SUBMITTED", "PENDING_APPROVAL"] } } }),
        tx.procurementRfq.count({ where: { tenantId, status: { in: ["PUBLISHED", "UNDER_EVALUATION"] } } }),
        tx.purchaseOrder.count({ where: { tenantId, status: { in: ["APPROVED", "SENT_TO_VENDOR", "PARTIALLY_RECEIVED"] } } }),
        tx.stockBalance.findMany({
          where: { tenantId },
          include: {
            item: { select: { id: true, sku: true, name: true, reorderLevel: true, standardCostInr: true, uom: true } },
            store: { select: { id: true, name: true, code: true } },
          },
        }),
        tx.inventoryReservation.findMany({
          where: { tenantId, status: { in: ["RESERVED", "PARTIALLY_ISSUED"] } },
        }),
        tx.stockTransfer.count({ where: { tenantId, status: "IN_TRANSIT" } }),
        tx.inventoryBatch.count({ where: { tenantId, status: "QUARANTINE" } }),
        tx.stocktake.count({ where: { tenantId, status: { in: ["OPEN", "PENDING_APPROVAL"] } } }),
      ]);

      const reservedMap = new Map<string, number>();
      for (const r of reservations) {
        const key = `${r.storeId}:${r.itemId}`;
        reservedMap.set(key, (reservedMap.get(key) ?? 0) + (Number(r.quantityReserved) - Number(r.quantityIssued)));
      }

      const reorderAlerts = [];
      let totalEstimatedValueInr = 0;

      for (const b of balances) {
        const onHand = Number(b.quantity);
        const reserved = reservedMap.get(`${b.storeId}:${b.itemId}`) ?? 0;
        const available = Math.max(0, onHand - reserved);
        const unitCost = Number(b.item.standardCostInr ?? 0);
        totalEstimatedValueInr += onHand * unitCost;
        if (available <= b.item.reorderLevel) {
          reorderAlerts.push({
            itemId: b.itemId,
            sku: b.item.sku,
            name: b.item.name,
            storeId: b.storeId,
            storeName: b.store.name,
            onHand,
            reserved,
            available,
            reorderLevel: b.item.reorderLevel,
            uom: b.item.uom,
          });
        }
      }

      return {
        summary: {
          pendingRequisitions: pendingReqs,
          openRfqs,
          openPurchaseOrders: openPos,
          inTransitTransfers,
          quarantineBatches,
          openStocktakes,
          reorderAlertCount: reorderAlerts.length,
          operationalValuationInr: roundInr(totalEstimatedValueInr),
          operationalEstimateOnly: true,
        },
        reorderAlerts,
      };
    });
  }
}
