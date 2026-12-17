import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Prisma,
  PropertyCategory,
  PropertyStructureType,
  SpaceCategory,
  UnitType,
} from "@facility360/database";
import {
  PropertyCategoryCode,
  PropertyLifecycleStatus,
  UNIVERSAL_SPACE_TYPE_CATALOGUE,
} from "@facility360/shared-types";
import {
  ApplyPropertyTemplateInput,
  BulkImportPropertyDataInput,
  CreateCustomPropertyTypeInput,
  CreatePropertyTemplateInput,
  CreateSpaceInput,
  CreateStructureNodeInput,
  MoveStructureNodeInput,
  UpdateSpaceInput,
  UpdateStructureNodeInput,
  UpsertOnboardingDraftInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { EntitlementService } from "../saas/entitlement.service";
import { PropertiesService } from "./properties.service";

interface BlueprintNode {
  code: string;
  name: string;
  nodeType: string;
  parentCode?: string;
  areaValue?: number;
  capacity?: number;
  propertyTypeOverrideCode?: string;
}

@Injectable()
export class PropertyUniversalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly entitlementService: EntitlementService,
    private readonly propertiesService: PropertiesService
  ) {}

  private requireTenantId(ctx: ServerAuthContext): string {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException({
        code: "TENANT_CONTEXT_REQUIRED",
        message: "Active organisation context is required",
      });
    }
    return ctx.activeTenantId;
  }

  private async ensurePropertyExists(
    tx: Prisma.TransactionClient,
    tenantId: string,
    propertyId: string
  ) {
    const prop = await tx.property.findFirst({
      where: { id: propertyId, tenantId, deletedAt: null },
      select: { id: true, category: true, name: true, code: true, enabledModulesJson: true },
    });
    if (!prop) {
      throw new NotFoundException({
        code: "PROPERTY_NOT_FOUND",
        message: "Property not found in this organisation",
      });
    }
    return prop;
  }

  // ── 1. UNIVERSAL PROPERTY TYPE & SPACE TYPE CATALOGUE ──────────────────────

  async listPropertyTypes(
    ctx: ServerAuthContext,
    filters: { category?: string; q?: string; includeInactive?: boolean }
  ) {
    const tenantId = this.requireTenantId(ctx);
    const search = filters.q?.trim().toLowerCase();

    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.propertyTypeDefinition.findMany({
        where: {
          OR: [{ tenantId: null }, { tenantId }],
          ...(filters.includeInactive ? {} : { isActive: true }),
          ...(filters.category ? { category: filters.category as PropertyCategory } : {}),
        },
        orderBy: [{ isSystem: "desc" }, { category: "asc" }, { name: "asc" }],
      })
    );

    const filtered = search
      ? rows.filter(
          (r) =>
            r.name.toLowerCase().includes(search) ||
            r.code.toLowerCase().includes(search) ||
            (r.description ?? "").toLowerCase().includes(search)
        )
      : rows;

    return {
      propertyTypes: filtered,
      spaceTypes: UNIVERSAL_SPACE_TYPE_CATALOGUE,
      total: filtered.length,
    };
  }

  async createCustomPropertyType(
    ctx: ServerAuthContext,
    input: CreateCustomPropertyTypeInput
  ) {
    const tenantId = this.requireTenantId(ctx);

    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.propertyTypeDefinition.findFirst({
        where: {
          OR: [{ tenantId: null }, { tenantId }],
          code: input.code,
        },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException({
          code: "PROPERTY_TYPE_CODE_EXISTS",
          message: `Property type code "${input.code}" already exists`,
        });
      }

      return tx.propertyTypeDefinition.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          category: input.category as PropertyCategory,
          description: input.description ?? null,
          suggestedHierarchyJson: input.suggestedHierarchy as unknown as Prisma.InputJsonValue,
          supportedModulesJson: input.supportedModules as unknown as Prisma.InputJsonValue,
          defaultMeasurementUnit: input.defaultMeasurementUnit,
          facilityFeaturesJson: input.facilityFeatures as unknown as Prisma.InputJsonValue,
          isSystem: false,
          isActive: true,
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CUSTOM_PROPERTY_TYPE_CREATED",
      entityType: "PropertyTypeDefinition",
      entityId: created.id,
      metadata: { code: created.code, category: created.category },
    });

    return created;
  }

  // ── 2. FLEXIBLE PHYSICAL HIERARCHY ENGINE ─────────────────────────────────

  async getPropertyHierarchy(ctx: ServerAuthContext, propertyId: string) {
    const tenantId = this.requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.ensurePropertyExists(tx, tenantId, propertyId);
      const nodes = await tx.propertyStructureNode.findMany({
        where: { tenantId, propertyId, deletedAt: null },
        orderBy: [{ displayOrder: "asc" }, { code: "asc" }],
      });
      return nodes;
    });
  }

  async createStructureNode(
    ctx: ServerAuthContext,
    propertyId: string,
    input: Omit<CreateStructureNodeInput, "propertyId">
  ) {
    const tenantId = this.requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    const node = await this.prisma.withTenant(tenantId, async (tx) => {
      await this.ensurePropertyExists(tx, tenantId, propertyId);

      const dup = await tx.propertyStructureNode.findUnique({
        where: { tenantId_propertyId_code: { tenantId, propertyId, code: input.code } },
      });
      if (dup && !dup.deletedAt) {
        throw new ConflictException({
          code: "STRUCTURE_CODE_EXISTS",
          message: `Structure code "${input.code}" already exists in this property`,
        });
      }

      if (input.parentId) {
        const parent = await tx.propertyStructureNode.findFirst({
          where: { id: input.parentId, tenantId, propertyId, deletedAt: null },
          select: { id: true },
        });
        if (!parent) {
          throw new NotFoundException({
            code: "PARENT_NODE_NOT_FOUND",
            message: "Parent hierarchy node does not exist in this property",
          });
        }
      }

      return tx.propertyStructureNode.create({
        data: {
          tenantId,
          propertyId,
          parentId: input.parentId ?? null,
          nodeType: input.nodeType as PropertyStructureType,
          code: input.code,
          name: input.name,
          propertyTypeOverrideCode: input.propertyTypeOverrideCode ?? null,
          displayOrder: input.displayOrder,
          areaValue: input.areaValue ?? null,
          areaUnit: input.areaUnit,
          capacity: input.capacity ?? null,
          status: input.status,
          metadataJson: (input.metadataJson ?? {}) as Prisma.InputJsonValue,
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PROPERTY_STRUCTURE_CREATED",
      entityType: "PropertyStructureNode",
      entityId: node.id,
      metadata: { propertyId, nodeType: node.nodeType, code: node.code },
    });

    return node;
  }

  async updateStructureNode(
    ctx: ServerAuthContext,
    nodeId: string,
    input: UpdateStructureNodeInput
  ) {
    const tenantId = this.requireTenantId(ctx);

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.propertyStructureNode.findFirst({
        where: { id: nodeId, tenantId, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException({
          code: "STRUCTURE_NODE_NOT_FOUND",
          message: "Structure node not found",
        });
      }
      assertPropertyAccess(ctx, existing.propertyId);

      if (input.status === "RETIRED") {
        const activeChildren = await tx.propertyStructureNode.count({
          where: { tenantId, parentId: nodeId, deletedAt: null, status: { not: "RETIRED" } },
        });
        if (activeChildren > 0) {
          throw new BadRequestException({
            code: "ACTIVE_CHILDREN_EXIST",
            message: `Cannot retire structure while ${activeChildren} active child node(s) exist`,
          });
        }
      }

      return tx.propertyStructureNode.update({
        where: { id: nodeId },
        data: {
          ...(input.nodeType ? { nodeType: input.nodeType as PropertyStructureType } : {}),
          ...(input.code ? { code: input.code } : {}),
          ...(input.name ? { name: input.name } : {}),
          ...(input.propertyTypeOverrideCode !== undefined
            ? { propertyTypeOverrideCode: input.propertyTypeOverrideCode }
            : {}),
          ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          ...(input.areaValue !== undefined ? { areaValue: input.areaValue } : {}),
          ...(input.areaUnit ? { areaUnit: input.areaUnit } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.status ? { status: input.status } : {}),
          ...(input.metadataJson ? { metadataJson: input.metadataJson as Prisma.InputJsonValue } : {}),
          updatedBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PROPERTY_STRUCTURE_UPDATED",
      entityType: "PropertyStructureNode",
      entityId: updated.id,
      metadata: { propertyId: updated.propertyId, status: updated.status },
    });

    return updated;
  }

  async moveStructureNode(
    ctx: ServerAuthContext,
    nodeId: string,
    input: MoveStructureNodeInput
  ) {
    const tenantId = this.requireTenantId(ctx);

    const result = await this.prisma.withTenant(tenantId, async (tx) => {
      const node = await tx.propertyStructureNode.findFirst({
        where: { id: nodeId, tenantId, deletedAt: null },
      });
      if (!node) {
        throw new NotFoundException({
          code: "STRUCTURE_NODE_NOT_FOUND",
          message: "Structure node not found",
        });
      }
      assertPropertyAccess(ctx, node.propertyId);

      if (input.newParentId === nodeId) {
        throw new BadRequestException({
          code: "CIRCULAR_HIERARCHY",
          message: "A structure node cannot be its own parent",
        });
      }

      if (input.newParentId) {
        const targetParent = await tx.propertyStructureNode.findFirst({
          where: {
            id: input.newParentId,
            tenantId,
            propertyId: node.propertyId,
            deletedAt: null,
          },
        });
        if (!targetParent) {
          throw new NotFoundException({
            code: "INVALID_TARGET_PARENT",
            message: "Target parent node must belong to the same tenant and property",
          });
        }

        // Application-level ancestor walk before DB trigger fires (clear validation error)
        let cursor: string | null = targetParent.parentId;
        let guard = 0;
        while (cursor && guard < 50) {
          if (cursor === nodeId) {
            throw new BadRequestException({
              code: "CIRCULAR_HIERARCHY",
              message: "Cannot move a parent node inside one of its own descendants",
            });
          }
          const parentRow = await tx.propertyStructureNode.findFirst({
            where: { id: cursor, tenantId },
            select: { parentId: true },
          });
          cursor = parentRow?.parentId ?? null;
          guard += 1;
        }
      }

      const [childCount, spaceCount, occupancyCount] = await Promise.all([
        tx.propertyStructureNode.count({ where: { tenantId, parentId: nodeId, deletedAt: null } }),
        tx.propertySpace.count({ where: { tenantId, structureNodeId: nodeId, deletedAt: null } }),
        node.legacyUnitId
          ? tx.propertyOccupancy.count({
              where: { tenantId, unitId: node.legacyUnitId, isActive: true },
            })
          : Promise.resolve(0),
      ]);

      const impact = { childNodes: childCount, linkedSpaces: spaceCount, activeOccupancies: occupancyCount };
      if ((childCount > 0 || spaceCount > 0 || occupancyCount > 0) && !input.confirmDependencyImpact) {
        throw new ConflictException({
          code: "DEPENDENCY_CONFIRMATION_REQUIRED",
          message: "Moving this node impacts existing child structures/spaces/occupancies; confirm impact to proceed",
          details: impact,
        });
      }

      const moved = await tx.propertyStructureNode.update({
        where: { id: nodeId },
        data: { parentId: input.newParentId, updatedBy: ctx.userId },
      });

      return { moved, impact };
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PROPERTY_STRUCTURE_MOVED",
      entityType: "PropertyStructureNode",
      entityId: nodeId,
      metadata: {
        newParentId: input.newParentId,
        reason: input.reason ?? null,
        impact: result.impact,
      },
    });

    return result;
  }

  // ── 3. UNIVERSAL PHYSICAL SPACES ──────────────────────────────────────────

  async listSpaces(ctx: ServerAuthContext, propertyId: string, spaceCategory?: string) {
    const tenantId = this.requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.ensurePropertyExists(tx, tenantId, propertyId);
      return tx.propertySpace.findMany({
        where: {
          tenantId,
          propertyId,
          deletedAt: null,
          ...(spaceCategory ? { spaceCategory: spaceCategory as SpaceCategory } : {}),
        },
        include: {
          structureNode: { select: { id: true, code: true, name: true, nodeType: true } },
        },
        orderBy: [{ spaceCategory: "asc" }, { spaceCode: "asc" }],
      });
    });
  }

  async createSpace(
    ctx: ServerAuthContext,
    propertyId: string,
    input: Omit<CreateSpaceInput, "propertyId">
  ) {
    const tenantId = this.requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    const space = await this.prisma.withTenant(tenantId, async (tx) => {
      await this.ensurePropertyExists(tx, tenantId, propertyId);

      const dup = await tx.propertySpace.findUnique({
        where: { tenantId_propertyId_spaceCode: { tenantId, propertyId, spaceCode: input.spaceCode } },
      });
      if (dup && !dup.deletedAt) {
        throw new ConflictException({
          code: "SPACE_CODE_EXISTS",
          message: `Space code "${input.spaceCode}" already exists in this property`,
        });
      }

      if (input.structureNodeId) {
        const node = await tx.propertyStructureNode.findFirst({
          where: { id: input.structureNodeId, tenantId, propertyId, deletedAt: null },
        });
        if (!node) {
          throw new NotFoundException({
            code: "STRUCTURE_NODE_NOT_FOUND",
            message: "Parent structure node does not belong to this property",
          });
        }
      }

      if (input.floorPlanAttachmentId) {
        const media = await tx.mediaAttachment.findFirst({
          where: { id: input.floorPlanAttachmentId, tenantId, deletedAt: null },
        });
        if (!media) {
          throw new NotFoundException({
            code: "FLOOR_PLAN_NOT_FOUND",
            message: "Floor-plan attachment not found in this organisation",
          });
        }
      }

      return tx.propertySpace.create({
        data: {
          tenantId,
          propertyId,
          structureNodeId: input.structureNodeId ?? null,
          floorId: input.floorId ?? null,
          unitId: input.unitId ?? null,
          spaceCode: input.spaceCode,
          name: input.name,
          spaceCategory: input.spaceCategory as SpaceCategory,
          spaceType: input.spaceType,
          areaValue: input.areaValue ?? null,
          areaUnit: input.areaUnit,
          capacity: input.capacity ?? null,
          usageClassification: input.usageClassification ?? null,
          availabilityStatus: input.availabilityStatus,
          operationalStatus: input.operationalStatus,
          isAccessible: input.isAccessible,
          description: input.description ?? null,
          floorPlanAttachmentId: input.floorPlanAttachmentId ?? null,
          attributesJson: (input.attributesJson ?? {}) as Prisma.InputJsonValue,
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PROPERTY_SPACE_CREATED",
      entityType: "PropertySpace",
      entityId: space.id,
      metadata: { propertyId, spaceCode: space.spaceCode, spaceCategory: space.spaceCategory },
    });

    return space;
  }

  async updateSpace(ctx: ServerAuthContext, spaceId: string, input: UpdateSpaceInput) {
    const tenantId = this.requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.propertySpace.findFirst({
        where: { id: spaceId, tenantId, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException({
          code: "SPACE_NOT_FOUND",
          message: "Space not found",
        });
      }
      assertPropertyAccess(ctx, existing.propertyId);

      return tx.propertySpace.update({
        where: { id: spaceId },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.spaceCategory ? { spaceCategory: input.spaceCategory as SpaceCategory } : {}),
          ...(input.spaceType ? { spaceType: input.spaceType } : {}),
          ...(input.areaValue !== undefined ? { areaValue: input.areaValue } : {}),
          ...(input.areaUnit ? { areaUnit: input.areaUnit } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.usageClassification !== undefined ? { usageClassification: input.usageClassification } : {}),
          ...(input.availabilityStatus ? { availabilityStatus: input.availabilityStatus } : {}),
          ...(input.operationalStatus ? { operationalStatus: input.operationalStatus } : {}),
          ...(input.isAccessible !== undefined ? { isAccessible: input.isAccessible } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.attributesJson ? { attributesJson: input.attributesJson as Prisma.InputJsonValue } : {}),
          updatedBy: ctx.userId,
        },
      });
    });
  }

  // ── 4. PROPERTY TEMPLATES (PREVIEW, CREATE, SAFE ADDITIVE APPLY) ───────────

  async listTemplates(ctx: ServerAuthContext, category?: string) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.propertyTemplate.findMany({
        where: {
          OR: [{ tenantId: null }, { tenantId }],
          isActive: true,
          ...(category ? { category: category as PropertyCategory } : {}),
        },
        orderBy: [{ isSystem: "desc" }, { category: "asc" }, { name: "asc" }, { version: "desc" }],
      })
    );
  }

  async createTemplate(ctx: ServerAuthContext, input: CreatePropertyTemplateInput) {
    const tenantId = this.requireTenantId(ctx);

    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const latest = await tx.propertyTemplate.findFirst({
        where: { tenantId, code: input.code },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const nextVersion = (latest?.version ?? 0) + 1;

      return tx.propertyTemplate.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          category: input.category as PropertyCategory,
          primaryTypeCode: input.primaryTypeCode ?? null,
          version: nextVersion,
          structureBlueprintJson: input.structureBlueprintJson as Prisma.InputJsonValue,
          amenitiesBlueprintJson: (input.amenitiesBlueprintJson ?? []) as Prisma.InputJsonValue,
          modulesBlueprintJson: (input.modulesBlueprintJson ?? {}) as Prisma.InputJsonValue,
          isSystem: false,
          isActive: true,
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PROPERTY_TEMPLATE_CREATED",
      entityType: "PropertyTemplate",
      entityId: created.id,
      metadata: { code: created.code, version: created.version },
    });

    return created;
  }

  async previewTemplate(
    ctx: ServerAuthContext,
    propertyId: string,
    templateId: string
  ) {
    const tenantId = this.requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.ensurePropertyExists(tx, tenantId, propertyId);
      const tpl = await tx.propertyTemplate.findFirst({
        where: { id: templateId, OR: [{ tenantId: null }, { tenantId }], isActive: true },
      });
      if (!tpl) {
        throw new NotFoundException({
          code: "TEMPLATE_NOT_FOUND",
          message: "Property template not found",
        });
      }

      const existingNodes = await tx.propertyStructureNode.findMany({
        where: { tenantId, propertyId, deletedAt: null },
        select: { code: true },
      });
      const existingCodes = new Set(existingNodes.map((n) => n.code));
      const blueprintNodes = (tpl.structureBlueprintJson as unknown as BlueprintNode[]) ?? [];

      return {
        template: tpl,
        willCreateNodes: blueprintNodes.filter((b) => !existingCodes.has(b.code)),
        skippedExistingCodes: blueprintNodes
          .filter((b) => existingCodes.has(b.code))
          .map((b) => b.code),
        existingDataPreserved: true,
      };
    });
  }

  async applyTemplate(
    ctx: ServerAuthContext,
    propertyId: string,
    input: ApplyPropertyTemplateInput
  ) {
    const tenantId = this.requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    const outcome = await this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await this.ensurePropertyExists(tx, tenantId, propertyId);
      const tpl = await tx.propertyTemplate.findFirst({
        where: { id: input.templateId, OR: [{ tenantId: null }, { tenantId }], isActive: true },
      });
      if (!tpl) {
        throw new NotFoundException({
          code: "TEMPLATE_NOT_FOUND",
          message: "Property template not found",
        });
      }

      let structuresCreated = 0;
      let amenitiesCreated = 0;

      if (input.sections.includes("STRUCTURES")) {
        const existingNodes = await tx.propertyStructureNode.findMany({
          where: { tenantId, propertyId, deletedAt: null },
          select: { id: true, code: true },
        });
        const codeToId = new Map(existingNodes.map((n) => [n.code, n.id]));
        const blueprint = (tpl.structureBlueprintJson as unknown as BlueprintNode[]) ?? [];

        // Create parents before children (up to 3 passes covers multi-depth blueprints safely)
        let pending = blueprint.filter((b) => !codeToId.has(b.code));
        for (let pass = 0; pass < 5 && pending.length > 0; pass += 1) {
          const nextPending: BlueprintNode[] = [];
          for (const item of pending) {
            if (item.parentCode && !codeToId.has(item.parentCode)) {
              nextPending.push(item);
              continue;
            }
            const created = await tx.propertyStructureNode.create({
              data: {
                tenantId,
                propertyId,
                parentId: item.parentCode ? codeToId.get(item.parentCode)! : null,
                nodeType: item.nodeType as PropertyStructureType,
                code: item.code,
                name: item.name,
                propertyTypeOverrideCode: item.propertyTypeOverrideCode ?? null,
                areaValue: item.areaValue ?? null,
                capacity: item.capacity ?? null,
                displayOrder: structuresCreated + 1,
                createdBy: ctx.userId,
              },
            });
            codeToId.set(created.code, created.id);
            structuresCreated += 1;
          }
          if (nextPending.length === pending.length) break;
          pending = nextPending;
        }
      }

      if (input.sections.includes("AMENITIES") && Array.isArray(tpl.amenitiesBlueprintJson)) {
        const existingAmenities = await tx.amenity.findMany({
          where: { tenantId, propertyId },
          select: { name: true },
        });
        const names = new Set(existingAmenities.map((a) => a.name.toLowerCase()));
        for (const item of tpl.amenitiesBlueprintJson as Array<{
          name: string;
          category?: string;
          capacity?: number;
          feePerSlotInr?: number;
        }>) {
          if (!item?.name || names.has(item.name.toLowerCase())) continue;
          await tx.amenity.create({
            data: {
              tenantId,
              propertyId,
              name: item.name,
              category: item.category ?? "GENERAL",
              capacity: item.capacity ?? 20,
              feePerSlotInr: item.feePerSlotInr ?? 0,
            },
          });
          names.add(item.name.toLowerCase());
          amenitiesCreated += 1;
        }
      }

      if (input.sections.includes("MODULES") && tpl.modulesBlueprintJson) {
        const currentMods =
          (prop.enabledModulesJson as Record<string, boolean> | null) ?? {};
        const merged = {
          ...(tpl.modulesBlueprintJson as Record<string, boolean>),
          ...currentMods,
        };
        await tx.property.update({
          where: { id: propertyId },
          data: { enabledModulesJson: merged as Prisma.InputJsonValue, updatedBy: ctx.userId },
        });
      }

      return { templateId: tpl.id, templateCode: tpl.code, structuresCreated, amenitiesCreated };
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PROPERTY_TEMPLATE_APPLIED",
      entityType: "Property",
      entityId: propertyId,
      metadata: outcome,
    });

    return outcome;
  }

  // ── 5. PERSISTENT PROPERTY ONBOARDING DRAFTS ──────────────────────────────

  async listOnboardingDrafts(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.propertyOnboardingDraft.findMany({
        where: { tenantId, status: "DRAFT" },
        orderBy: { updatedAt: "desc" },
        take: 25,
      })
    );
  }

  async saveOrActivateOnboardingDraft(
    ctx: ServerAuthContext,
    input: UpsertOnboardingDraftInput
  ) {
    const tenantId = this.requireTenantId(ctx);
    const p = input.payloadJson as Record<string, unknown>;

    if (!input.activateNow) {
      return this.prisma.withTenant(tenantId, async (tx) => {
        if (input.draftId) {
          const existing = await tx.propertyOnboardingDraft.findFirst({
            where: { id: input.draftId, tenantId },
          });
          if (!existing) {
            throw new NotFoundException({
              code: "ONBOARDING_DRAFT_NOT_FOUND",
              message: "Onboarding draft not found",
            });
          }
          return tx.propertyOnboardingDraft.update({
            where: { id: existing.id },
            data: {
              stepIndex: input.stepIndex,
              primaryTypeCode: input.primaryTypeCode ?? existing.primaryTypeCode,
              propertyName: input.propertyName ?? existing.propertyName,
              propertyCode: input.propertyCode ?? existing.propertyCode,
              payloadJson: input.payloadJson as Prisma.InputJsonValue,
            },
          });
        }
        return tx.propertyOnboardingDraft.create({
          data: {
            tenantId,
            createdByUserId: ctx.userId,
            stepIndex: input.stepIndex,
            primaryTypeCode: input.primaryTypeCode ?? null,
            propertyName: input.propertyName ?? null,
            propertyCode: input.propertyCode ?? null,
            payloadJson: input.payloadJson as Prisma.InputJsonValue,
            status: "DRAFT",
          },
        });
      });
    }

    // Activate & provision real Property record using PropertiesService
    const required = ["name", "code", "categoryCode", "addressLine1", "city", "state", "postalCode"];
    for (const key of required) {
      if (!p[key] || typeof p[key] !== "string") {
        throw new BadRequestException({
          code: "INCOMPLETE_ONBOARDING_PAYLOAD",
          message: `Field "${key}" is required to activate property`,
        });
      }
    }

    const createdProperty = await this.propertiesService.createProperty(ctx, {
      name: String(p.name),
      code: String(p.code),
      categoryCode: p.categoryCode as PropertyCategoryCode,
      primaryTypeCode: (p.primaryTypeCode as string) ?? input.primaryTypeCode,
      secondaryTypeCodes: Array.isArray(p.secondaryTypeCodes)
        ? (p.secondaryTypeCodes as string[])
        : undefined,
      isMixedUse: Boolean(p.isMixedUse),
      description: typeof p.description === "string" ? p.description : undefined,
      clientId: typeof p.clientId === "string" && p.clientId ? p.clientId : undefined,
      portfolioId: typeof p.portfolioId === "string" && p.portfolioId ? p.portfolioId : undefined,
      addressLine1: String(p.addressLine1),
      locality: typeof p.locality === "string" ? p.locality : undefined,
      city: String(p.city),
      state: String(p.state),
      country: typeof p.country === "string" ? p.country : "India",
      postalCode: String(p.postalCode),
      timezone: typeof p.timezone === "string" ? p.timezone : "Asia/Kolkata",
      latitude: typeof p.latitude === "number" ? p.latitude : undefined,
      longitude: typeof p.longitude === "number" ? p.longitude : undefined,
      ownerPartyName: typeof p.ownerPartyName === "string" ? p.ownerPartyName : undefined,
      contractReference: typeof p.contractReference === "string" ? p.contractReference : undefined,
      lifecycleStatus: (p.lifecycleStatus as PropertyLifecycleStatus) ?? PropertyLifecycleStatus.ACTIVE,
    });

    if (input.draftId) {
      await this.prisma.withTenant(tenantId, (tx) =>
        tx.propertyOnboardingDraft.updateMany({
          where: { id: input.draftId, tenantId },
          data: {
            status: "COMPLETED",
            createdPropertyId: createdProperty.id,
            stepIndex: 10,
          },
        })
      );
    }

    return { draftStatus: "COMPLETED", property: createdProperty };
  }

  // ── 6. CONTROLLED BULK CSV IMPORT & ERROR REPORT ──────────────────────────

  getImportCsvTemplate(importType: string) {
    const templates: Record<string, string> = {
      PROPERTIES:
        "name,code,categoryCode,primaryTypeCode,addressLine1,city,state,postalCode,country\nGreen Acres Villas,GAV-01,RESIDENTIAL,VILLA,12 Palm Avenue,Pune,Maharashtra,411001,India\n",
      STRUCTURES:
        "code,name,nodeType,parentCode,areaValue,capacity\nTWR-N,North Tower,TOWER,,120000,\nFLR-N1,First Floor,FLOOR,TWR-N,12000,\n",
      UNITS:
        "buildingCode,floorNumber,unitNumber,unitType,occupancyStatus,areaSqft\nMAIN,1,101,APARTMENT,VACANT,1450\n",
      SPACES:
        "spaceCode,name,spaceCategory,spaceType,structureNodeCode,areaValue,capacity\nDOCK-02,South Loading Bay,WAREHOUSE,LOADING_BAY,,850,4\n",
      PARKING_SPACES:
        "slotCode,slotType,evEnabled\nB1-01,FOUR_WHEELER,true\n",
    };
    if (!templates[importType]) {
      throw new BadRequestException({
        code: "INVALID_IMPORT_TYPE",
        message: "Unsupported CSV import template type",
      });
    }
    return { importType, csvTemplate: templates[importType] };
  }

  private parseCsvLines(csvContent: string): Array<{ rowNum: number; cols: string[] }> {
    const rawLines = csvContent
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    return rawLines.map((line, idx) => ({
      rowNum: idx + 1,
      cols: line.split(",").map((c) => c.trim().replace(/^"|"$/g, "")),
    }));
  }

  async listImportJobs(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.propertyImportJob.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 25,
      })
    );
  }

  async runCsvImport(ctx: ServerAuthContext, input: BulkImportPropertyDataInput) {
    const tenantId = this.requireTenantId(ctx);
    if (!input.fileName.toLowerCase().endsWith(".csv")) {
      throw new BadRequestException({
        code: "INVALID_FILE_TYPE",
        message: "Only UTF-8 CSV files are accepted for property bulk imports",
      });
    }

    const lines = this.parseCsvLines(input.csvContent);
    if (lines.length < 2) {
      throw new BadRequestException({
        code: "EMPTY_CSV",
        message: "CSV must include a header row and at least one data row",
      });
    }
    if (lines.length > 2001) {
      throw new BadRequestException({
        code: "ROW_LIMIT_EXCEEDED",
        message: "Maximum 2000 rows per batch import",
      });
    }

    const headers = lines[0].cols;
    const dataRows = lines.slice(1);
    const errors: Array<{ row: number; code?: string; message: string }> = [];
    let succeededRows = 0;

    if (input.importType !== "PROPERTIES") {
      if (!input.propertyId) {
        throw new BadRequestException({
          code: "PROPERTY_ID_REQUIRED",
          message: `propertyId is required when importing ${input.importType}`,
        });
      }
      assertPropertyAccess(ctx, input.propertyId);
    }

    const job = await this.prisma.withTenant(tenantId, async (tx) => {
      if (input.propertyId) {
        await this.ensurePropertyExists(tx, tenantId, input.propertyId);
      }

      if (input.importType === "PROPERTIES") {
        const currentCount = await tx.property.count({ where: { tenantId, deletedAt: null } });
        await this.entitlementService.assertEntitlement(tenantId, "mod_properties", currentCount);
      }

      const seenCodes = new Set<string>();

      for (const r of dataRows) {
        const rowMap: Record<string, string> = {};
        headers.forEach((h, idx) => {
          rowMap[h] = r.cols[idx] ?? "";
        });

        try {
          if (input.importType === "PROPERTIES") {
            const { name, code, categoryCode, addressLine1, city, state, postalCode } = rowMap;
            if (!name || !code || !categoryCode || !addressLine1 || !city || !state || !postalCode) {
              throw new Error("Missing required column(s): name,code,categoryCode,addressLine1,city,state,postalCode");
            }
            if (!Object.values(PropertyCategory).includes(categoryCode as PropertyCategory)) {
              throw new Error(`Invalid categoryCode "${categoryCode}"`);
            }
            if (seenCodes.has(code)) throw new Error(`Duplicate code "${code}" inside CSV batch`);
            seenCodes.add(code);

            const exists = await tx.property.findUnique({
              where: { tenantId_code: { tenantId, code } },
            });
            if (exists) throw new Error(`Property code "${code}" already exists`);

            if (!input.dryRun) {
              await tx.property.create({
                data: {
                  tenantId,
                  name,
                  code,
                  category: categoryCode as PropertyCategory,
                  primaryTypeCode: rowMap.primaryTypeCode || null,
                  addressLine1,
                  city,
                  state,
                  postalCode,
                  country: rowMap.country || "India",
                  hierarchyConfig: [],
                  createdBy: ctx.userId,
                },
              });
            }
            succeededRows += 1;
          } else if (input.importType === "STRUCTURES") {
            const { code, name, nodeType, parentCode } = rowMap;
            if (!code || !name || !nodeType) {
              throw new Error("Missing required column(s): code,name,nodeType");
            }
            if (!Object.values(PropertyStructureType).includes(nodeType as PropertyStructureType)) {
              throw new Error(`Invalid nodeType "${nodeType}"`);
            }
            if (seenCodes.has(code)) throw new Error(`Duplicate structure code "${code}" in CSV`);
            seenCodes.add(code);

            let parentId: string | null = null;
            if (parentCode) {
              const parent = await tx.propertyStructureNode.findUnique({
                where: {
                  tenantId_propertyId_code: {
                    tenantId,
                    propertyId: input.propertyId!,
                    code: parentCode,
                  },
                },
              });
              if (!parent) throw new Error(`Parent structure "${parentCode}" not found in property`);
              parentId = parent.id;
            }

            const dup = await tx.propertyStructureNode.findUnique({
              where: { tenantId_propertyId_code: { tenantId, propertyId: input.propertyId!, code } },
            });
            if (dup) throw new Error(`Structure code "${code}" already exists`);

            if (!input.dryRun) {
              await tx.propertyStructureNode.create({
                data: {
                  tenantId,
                  propertyId: input.propertyId!,
                  parentId,
                  nodeType: nodeType as PropertyStructureType,
                  code,
                  name,
                  areaValue: rowMap.areaValue ? Number(rowMap.areaValue) : null,
                  capacity: rowMap.capacity ? Number(rowMap.capacity) : null,
                  createdBy: ctx.userId,
                },
              });
            }
            succeededRows += 1;
          } else if (input.importType === "SPACES") {
            const { spaceCode, name, spaceCategory, spaceType } = rowMap;
            if (!spaceCode || !name || !spaceCategory || !spaceType) {
              throw new Error("Missing required column(s): spaceCode,name,spaceCategory,spaceType");
            }
            if (!Object.values(SpaceCategory).includes(spaceCategory as SpaceCategory)) {
              throw new Error(`Invalid spaceCategory "${spaceCategory}"`);
            }
            if (seenCodes.has(spaceCode)) throw new Error(`Duplicate spaceCode "${spaceCode}"`);
            seenCodes.add(spaceCode);

            const dup = await tx.propertySpace.findUnique({
              where: { tenantId_propertyId_spaceCode: { tenantId, propertyId: input.propertyId!, spaceCode } },
            });
            if (dup) throw new Error(`Space code "${spaceCode}" already exists`);

            if (!input.dryRun) {
              await tx.propertySpace.create({
                data: {
                  tenantId,
                  propertyId: input.propertyId!,
                  spaceCode,
                  name,
                  spaceCategory: spaceCategory as SpaceCategory,
                  spaceType,
                  areaValue: rowMap.areaValue ? Number(rowMap.areaValue) : null,
                  capacity: rowMap.capacity ? Number(rowMap.capacity) : null,
                  createdBy: ctx.userId,
                },
              });
            }
            succeededRows += 1;
          } else if (input.importType === "UNITS") {
            const { buildingCode, floorNumber, unitNumber, unitType } = rowMap;
            if (!buildingCode || !floorNumber || !unitNumber || !unitType) {
              throw new Error("Missing required column(s): buildingCode,floorNumber,unitNumber,unitType");
            }
            if (!Object.values(UnitType).includes(unitType as UnitType)) {
              throw new Error(`Invalid unitType "${unitType}"`);
            }
            const bldg = await tx.building.findUnique({
              where: { tenantId_propertyId_code: { tenantId, propertyId: input.propertyId!, code: buildingCode } },
            });
            if (!bldg) throw new Error(`Building code "${buildingCode}" not found in property`);
            const floor = await tx.floor.findUnique({
              where: { tenantId_buildingId_floorNumber: { tenantId, buildingId: bldg.id, floorNumber: Number(floorNumber) } },
            });
            if (!floor) throw new Error(`Floor ${floorNumber} not found in building "${buildingCode}"`);
            const dup = await tx.unit.findUnique({
              where: { tenantId_floorId_unitNumber: { tenantId, floorId: floor.id, unitNumber } },
            });
            if (dup) throw new Error(`Unit "${unitNumber}" already exists on floor ${floorNumber}`);
            if (!input.dryRun) {
              await tx.unit.create({
                data: {
                  tenantId,
                  floorId: floor.id,
                  unitNumber,
                  unitType: unitType as UnitType,
                  areaSqft: rowMap.areaSqft ? Number(rowMap.areaSqft) : null,
                  createdBy: ctx.userId,
                },
              });
            }
            succeededRows += 1;
          } else if (input.importType === "PARKING_SPACES") {
            const { slotCode } = rowMap;
            if (!slotCode) throw new Error("Missing required column: slotCode");
            if (seenCodes.has(slotCode)) throw new Error(`Duplicate slotCode "${slotCode}"`);
            seenCodes.add(slotCode);
            const dup = await tx.parkingSpace.findUnique({
              where: { tenantId_propertyId_slotCode: { tenantId, propertyId: input.propertyId!, slotCode } },
            });
            if (dup) throw new Error(`Parking slot "${slotCode}" already exists`);
            if (!input.dryRun) {
              await tx.parkingSpace.create({
                data: {
                  tenantId,
                  propertyId: input.propertyId!,
                  slotCode,
                  slotType: rowMap.slotType || "FOUR_WHEELER",
                  evEnabled: rowMap.evEnabled === "true",
                },
              });
            }
            succeededRows += 1;
          }
        } catch (err) {
          errors.push({
            row: r.rowNum,
            code: rowMap.code || rowMap.spaceCode || rowMap.unitNumber || rowMap.slotCode,
            message: err instanceof Error ? err.message : "Invalid row",
          });
        }
      }

      const status =
        input.dryRun
          ? "VALIDATED_DRY_RUN"
          : errors.length === 0
            ? "COMPLETED"
            : succeededRows > 0
              ? "PARTIAL_SUCCESS"
              : "FAILED";

      return tx.propertyImportJob.create({
        data: {
          tenantId,
          propertyId: input.propertyId ?? null,
          importType: input.importType,
          fileName: input.fileName,
          status,
          totalRows: dataRows.length,
          succeededRows,
          failedRows: errors.length,
          errorReportJson: errors as unknown as Prisma.InputJsonValue,
          createdByUserId: ctx.userId,
          completedAt: new Date(),
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PROPERTY_BULK_IMPORT",
      entityType: "PropertyImportJob",
      entityId: job.id,
      metadata: {
        importType: input.importType,
        dryRun: input.dryRun,
        totalRows: job.totalRows,
        succeededRows: job.succeededRows,
        failedRows: job.failedRows,
      },
    });

    return job;
  }
}
