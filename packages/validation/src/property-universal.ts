import { z } from "zod";
import {
  HierarchyLevel,
  OccupancyStatus,
  OwnershipPartyRole,
  PropertyCategoryCode,
  PropertyLifecycleStatus,
  SpaceCategoryCode,
  UnitType,
} from "@facility360/shared-types";

export const propertyLifecycleEnumSchema = z.nativeEnum(PropertyLifecycleStatus);
export const propertyStructureTypeEnumSchema = z.nativeEnum(HierarchyLevel);
export const spaceCategoryEnumSchema = z.nativeEnum(SpaceCategoryCode);
export const ownershipRoleEnumSchema = z.nativeEnum(OwnershipPartyRole);

export const propertyExtendedProfileFieldsSchema = z.object({
  primaryTypeCode: z.string().min(2).max(60).optional(),
  secondaryTypeCodes: z.array(z.string().min(2).max(60)).max(15).optional(),
  isMixedUse: z.boolean().optional(),
  description: z.string().max(2000).optional(),
  registrationNumber: z.string().max(80).optional(),
  locality: z.string().max(120).optional(),
  district: z.string().max(120).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  mapReference: z.string().max(255).optional(),
  geofenceRadiusMeters: z.number().int().min(10).max(50000).optional(),
  geofencePolygonJson: z.unknown().optional(),
  landAreaValue: z.number().positive().max(1000000000).optional(),
  landAreaUnit: z.enum(["SQFT", "SQM", "ACRES", "HECTARES"]).optional(),
  builtUpAreaValue: z.number().positive().max(1000000000).optional(),
  carpetAreaValue: z.number().positive().max(1000000000).optional(),
  constructionYear: z.number().int().min(1800).max(2100).optional(),
  completionDate: z.string().datetime().optional(),
  condition: z.enum(["EXCELLENT", "GOOD", "FAIR", "NEEDS_MAINTENANCE", "UNDER_REPAIR"]).optional(),
  usageStatus: z.enum(["OCCUPIED", "PARTIALLY_OCCUPIED", "VACANT", "UNDER_FITOUT", "RESERVED"]).optional(),
  lifecycleStatus: propertyLifecycleEnumSchema.optional(),
  managementStartDate: z.string().datetime().optional(),
  managementEndDate: z.string().datetime().optional(),
  operationalManagerId: z.string().uuid().optional().nullable(),
  operatingHoursJson: z.record(z.unknown()).optional(),
  emergencyContactJson: z
    .object({
      emergencyPhone: z.string().max(30).optional(),
      securityPhone: z.string().max(30).optional(),
      receptionPhone: z.string().max(30).optional(),
      maintenancePhone: z.string().max(30).optional(),
    })
    .optional(),
  enabledModulesJson: z.record(z.boolean()).optional(),
  ownerPartyName: z.string().min(2).max(160).optional(),
  contractReference: z.string().max(80).optional(),
});

export const updatePropertySchema = propertyExtendedProfileFieldsSchema.extend({
  name: z.string().min(2).max(160).optional(),
  categoryCode: z.nativeEnum(PropertyCategoryCode).optional(),
  portfolioId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  businessUnitId: z.string().uuid().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  addressLine1: z.string().min(3).max(200).optional(),
  city: z.string().min(2).max(80).optional(),
  state: z.string().min(2).max(80).optional(),
  country: z.string().min(2).max(80).optional(),
  postalCode: z.string().min(3).max(16).optional(),
  timezone: z.string().min(2).max(64).optional(),
  hierarchyConfig: z
    .array(
      z.object({
        level: propertyStructureTypeEnumSchema,
        label: z.string().min(1).max(60),
        enabled: z.boolean(),
      })
    )
    .optional(),
});

export const transitionPropertyLifecycleSchema = z.object({
  toStatus: propertyLifecycleEnumSchema,
  reason: z.string().max(500).optional(),
});

export const upsertPortfolioSchema = z.object({
  name: z.string().min(2).max(150),
  code: z.string().min(2).max(40).optional(),
  region: z.string().max(80).optional(),
  description: z.string().max(300).optional(),
  parentPortfolioId: z.string().uuid().optional().nullable(),
  managerId: z.string().uuid().optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export const createPropertySiteSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(40),
  siteType: z.string().min(2).max(40).default("OPERATIONAL"),
  managerName: z.string().max(120).optional(),
  managerPhone: z.string().max(20).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  geofenceRadiusMeters: z.number().int().min(10).max(50000).optional(),
});

export const createTowerSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(1).max(120),
  code: z.string().min(1).max(40),
});

export const createStructureNodeSchema = z.object({
  propertyId: z.string().uuid(),
  parentId: z.string().uuid().optional().nullable(),
  nodeType: propertyStructureTypeEnumSchema,
  code: z.string().min(1).max(60),
  name: z.string().min(1).max(160),
  propertyTypeOverrideCode: z.string().max(60).optional().nullable(),
  displayOrder: z.number().int().min(0).max(10000).default(0),
  areaValue: z.number().nonnegative().max(100000000).optional(),
  areaUnit: z.enum(["SQFT", "SQM"]).default("SQFT"),
  capacity: z.number().int().min(0).max(1000000).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "UNDER_MAINTENANCE", "RETIRED"]).default("ACTIVE"),
  metadataJson: z.record(z.unknown()).optional(),
});

export const updateStructureNodeSchema = createStructureNodeSchema
  .omit({ propertyId: true, parentId: true })
  .partial();

export const moveStructureNodeSchema = z.object({
  newParentId: z.string().uuid().nullable(),
  reason: z.string().max(500).optional(),
  confirmDependencyImpact: z.boolean().default(false),
});

export const createSpaceSchema = z.object({
  propertyId: z.string().uuid(),
  structureNodeId: z.string().uuid().optional().nullable(),
  floorId: z.string().uuid().optional().nullable(),
  unitId: z.string().uuid().optional().nullable(),
  spaceCode: z.string().min(1).max(60),
  name: z.string().min(1).max(160),
  spaceCategory: spaceCategoryEnumSchema,
  spaceType: z.string().min(2).max(60),
  areaValue: z.number().nonnegative().max(100000000).optional(),
  areaUnit: z.enum(["SQFT", "SQM"]).default("SQFT"),
  capacity: z.number().int().min(0).max(100000).optional(),
  usageClassification: z.string().max(60).optional(),
  availabilityStatus: z.enum(["AVAILABLE", "OCCUPIED", "RESERVED", "UNDER_MAINTENANCE", "UNAVAILABLE"]).default("AVAILABLE"),
  operationalStatus: z.enum(["ACTIVE", "INACTIVE", "RETIRED"]).default("ACTIVE"),
  isAccessible: z.boolean().default(false),
  description: z.string().max(1000).optional(),
  floorPlanAttachmentId: z.string().uuid().optional().nullable(),
  attributesJson: z.record(z.unknown()).optional(),
});

export const updateSpaceSchema = createSpaceSchema.omit({ propertyId: true }).partial();

export const createOwnershipHistorySchema = z.object({
  partyRole: ownershipRoleEnumSchema,
  partyName: z.string().min(2).max(160),
  clientId: z.string().uuid().optional().nullable(),
  contractReference: z.string().max(80).optional(),
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().optional().nullable(),
  isCurrent: z.boolean().default(true),
  notes: z.string().max(500).optional(),
});

export const upsertOnboardingDraftSchema = z.object({
  draftId: z.string().uuid().optional(),
  stepIndex: z.number().int().min(1).max(10).default(1),
  primaryTypeCode: z.string().max(60).optional(),
  propertyName: z.string().max(160).optional(),
  propertyCode: z.string().max(40).optional(),
  payloadJson: z.record(z.unknown()),
  activateNow: z.boolean().default(false),
});

export const createPropertyTemplateSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[A-Z0-9_]+$/),
  name: z.string().min(2).max(150),
  description: z.string().max(500).optional(),
  category: z.nativeEnum(PropertyCategoryCode),
  primaryTypeCode: z.string().max(60).optional(),
  structureBlueprintJson: z.array(z.record(z.unknown())).min(1),
  amenitiesBlueprintJson: z.array(z.record(z.unknown())).optional(),
  modulesBlueprintJson: z.record(z.boolean()).optional(),
});

export const applyPropertyTemplateSchema = z.object({
  templateId: z.string().uuid(),
  sections: z.array(z.enum(["STRUCTURES", "AMENITIES", "MODULES"])).min(1).default(["STRUCTURES", "MODULES"]),
});

export const createCustomPropertyTypeSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[A-Z0-9_]+$/),
  name: z.string().min(2).max(120),
  category: z.nativeEnum(PropertyCategoryCode),
  description: z.string().max(500).optional(),
  defaultMeasurementUnit: z.enum(["SQFT", "SQM"]).default("SQFT"),
  suggestedHierarchy: z.array(propertyStructureTypeEnumSchema).min(1),
  supportedModules: z.array(z.string()).default(["mod_properties"]),
  facilityFeatures: z.array(z.string()).default([]),
});

export const bulkImportPropertyDataSchema = z.object({
  importType: z.enum(["PROPERTIES", "STRUCTURES", "UNITS", "SPACES", "PARKING_SPACES"]),
  propertyId: z.string().uuid().optional(),
  fileName: z.string().min(1).max(180),
  csvContent: z.string().min(3).max(2_000_000),
  dryRun: z.boolean().default(false),
});

export const directoryQuerySchema = z.object({
  q: z.string().max(120).optional(),
  category: z.nativeEnum(PropertyCategoryCode).optional(),
  primaryTypeCode: z.string().max(60).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  lifecycleStatus: propertyLifecycleEnumSchema.optional(),
  portfolioId: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  businessUnitId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  isMixedUse: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["createdAt", "name", "city", "code"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;
export type TransitionPropertyLifecycleInput = z.infer<typeof transitionPropertyLifecycleSchema>;
export type UpsertPortfolioInput = z.infer<typeof upsertPortfolioSchema>;
export type CreatePropertySiteInput = z.infer<typeof createPropertySiteSchema>;
export type CreateTowerInput = z.infer<typeof createTowerSchema>;
export type CreateStructureNodeInput = z.infer<typeof createStructureNodeSchema>;
export type UpdateStructureNodeInput = z.infer<typeof updateStructureNodeSchema>;
export type MoveStructureNodeInput = z.infer<typeof moveStructureNodeSchema>;
export type CreateSpaceInput = z.infer<typeof createSpaceSchema>;
export type UpdateSpaceInput = z.infer<typeof updateSpaceSchema>;
export type CreateOwnershipHistoryInput = z.infer<typeof createOwnershipHistorySchema>;
export type UpsertOnboardingDraftInput = z.infer<typeof upsertOnboardingDraftSchema>;
export type CreatePropertyTemplateInput = z.infer<typeof createPropertyTemplateSchema>;
export type ApplyPropertyTemplateInput = z.infer<typeof applyPropertyTemplateSchema>;
export type CreateCustomPropertyTypeInput = z.infer<typeof createCustomPropertyTypeSchema>;
export type BulkImportPropertyDataInput = z.infer<typeof bulkImportPropertyDataSchema>;
export type DirectoryQueryInput = z.infer<typeof directoryQuerySchema>;
export type ExtendedUnitCreate = { unitType: UnitType; occupancyStatus: OccupancyStatus };
