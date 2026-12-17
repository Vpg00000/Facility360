import { z } from "zod";
import {
  HierarchyLevel,
  KycDocumentType,
  OccupancyStatus,
  OrganisationTypeCode,
  PropertyCategoryCode,
  ScopeType,
  UnitType,
} from "@facility360/shared-types";

export const uuidSchema = z.string().uuid();

export const strongPasswordSchema = z
  .string()
  .min(10, "Password or passphrase must be at least 10 characters")
  .max(128, "Password must be at most 128 characters");

export const loginSchema = z
  .object({
    email: z.string().email().max(255).optional(),
    identifier: z.string().min(3).max(255).optional(),
    password: z.string().min(8).max(128),
    mfaCode: z
      .string()
      .regex(/^(\d{6}|[0-9A-Fa-f]{4}-?[0-9A-Fa-f]{4}-?[0-9A-Fa-f]{4})$/)
      .optional(),
    deviceName: z.string().min(1).max(120).optional(),
    deviceId: z.string().min(1).max(120).optional(),
  })
  .refine((d) => Boolean(d.email || d.identifier), {
    message: "Email or phone identifier is required",
  });

export const RESERVED_TENANT_SLUGS = new Set([
  "www",
  "app",
  "admin",
  "api",
  "platform",
  "support",
  "status",
  "docs",
  "mail",
  "cdn",
  "static",
  "auth",
  "login",
  "register",
  "portal",
  "super-admin",
  "org-admin",
  "property-admin",
  "workforce",
  "settings",
  "billing",
  "webhook",
  "webhooks",
  "ns1",
  "ns2",
  "ftp",
  "smtp",
  "localhost",
  "system",
  "root",
  "internal",
]);

export const addressSchema = z.object({
  line1: z.string().min(2).max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  country: z.string().min(2).max(80).default("India"),
  postalCode: z.string().min(3).max(16),
});

export const orgTypeEnumSchema = z.nativeEnum(OrganisationTypeCode);

export const registerOrganisationSchema = z.object({
  organisationName: z.string().min(2).max(150),
  displayName: z.string().min(2).max(160).optional(),
  legalName: z.string().min(2).max(200).optional(),
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens")
    .refine((val) => !RESERVED_TENANT_SLUGS.has(val.toLowerCase()), "This tenant slug is reserved"),
  orgType: orgTypeEnumSchema,
  businessType: z.string().max(80).optional(),
  registrationNumber: z.string().max(80).optional(),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid Indian GSTIN")
    .optional()
    .or(z.literal("")),
  pan: z
    .string()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid Indian PAN")
    .optional()
    .or(z.literal("")),
  registeredAddress: addressSchema.optional(),
  operationalAddress: addressSchema.optional(),
  officialEmail: z.string().email().max(255).optional().or(z.literal("")),
  officialPhone: z
    .string()
    .regex(/^\+?[1-9]\d{7,14}$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
  website: z.string().url().max(255).optional().or(z.literal("")),
  contactPersonName: z.string().min(2).max(120).optional(),
  description: z.string().max(1500).optional(),
  expectedPropertyCount: z.number().int().min(0).max(100000).optional(),
  expectedUserCount: z.number().int().min(0).max(1000000).optional(),
  operationalScale: z.string().max(60).optional(),
  submitForReview: z.boolean().optional(),
  draftToken: z.string().min(16).max(128).optional(),
  ownerFullName: z.string().min(2).max(120),
  ownerEmail: z.string().email().max(255),
  ownerPhone: z
    .string()
    .regex(/^\+?[1-9]\d{7,14}$/, "Invalid phone number")
    .optional(),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(128)
    .regex(/[A-Z]/, "Must contain uppercase letter")
    .regex(/[a-z]/, "Must contain lowercase letter")
    .regex(/[0-9]/, "Must contain number"),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: "Privacy consent acceptance is required" }),
  }),
});

export const acceptInvitationSchema = z.object({
  token: z.string().min(16).max(128),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(128)
    .regex(/[A-Z]/, "Must contain uppercase letter")
    .regex(/[a-z]/, "Must contain lowercase letter")
    .regex(/[0-9]/, "Must contain number")
    .optional(),
  fullName: z.string().min(2).max(120).optional(),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: "Privacy consent acceptance is required" }),
  }),
});

export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

export const inviteMemberSchema = z.object({
  email: z.string().email().max(255),
  fullName: z.string().min(2).max(120),
  roleCode: z.string().min(2).max(60),
  scopeType: z.nativeEnum(ScopeType).optional(),
  propertyId: z.string().uuid().optional(),
  businessUnitId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  unitId: z.string().uuid().optional(),
});

export const createCustomRoleSchema = z.object({
  code: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[A-Z0-9_]+$/),
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  tier: z.enum(["ORGANISATION", "PROPERTY", "WORKFORCE", "OCCUPANT"]),
  defaultScopeType: z.nativeEnum(ScopeType).optional(),
  requiresMfa: z.boolean().optional(),
  permissionCodes: z.array(z.string()).min(1),
});

import {
  propertyExtendedProfileFieldsSchema,
} from "./property-universal";

export const hierarchyNodeConfigSchema = z.object({
  level: z.nativeEnum(HierarchyLevel),
  label: z.string().min(1).max(60),
  enabled: z.boolean(),
});

export const createPropertySchema = propertyExtendedProfileFieldsSchema.extend({
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(40),
  categoryCode: z.nativeEnum(PropertyCategoryCode),
  clientId: z.string().uuid().optional(),
  portfolioId: z.string().uuid().optional(),
  businessUnitId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  country: z.string().default("India"),
  postalCode: z.string().min(4).max(12),
  addressLine1: z.string().min(3).max(200),
  timezone: z.string().default("Asia/Kolkata"),
  hierarchyConfig: z.array(hierarchyNodeConfigSchema).optional(),
});

export const createBuildingSchema = z.object({
  propertyId: z.string().uuid(),
  siteId: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  code: z.string().min(1).max(40),
  totalFloors: z.number().int().min(1).max(200).default(1),
});

export const createFloorSchema = z.object({
  buildingId: z.string().uuid(),
  floorNumber: z.number().int().min(-10).max(200),
  label: z.string().min(1).max(60),
});

export const createUnitSchema = z.object({
  floorId: z.string().uuid(),
  unitNumber: z.string().min(1).max(40),
  unitType: z.nativeEnum(UnitType),
  occupancyStatus: z.nativeEnum(OccupancyStatus).default(OccupancyStatus.VACANT),
  areaSqft: z.number().positive().max(1000000).optional(),
});

export const createClientSchema = z.object({
  name: z.string().min(2).max(160),
  gstin: z.string().max(20).optional(),
  contactName: z.string().min(2).max(120),
  contactEmail: z.string().email(),
  contactPhone: z.string().min(7).max(20).optional(),
});

// ==========================================
// PHASE 2: PROPERTY & COMMUNITY SCHEMAS
// ==========================================

export const createOccupantSchema = z.object({
  propertyId: z.string().uuid(),
  unitId: z.string().uuid(),
  fullName: z.string().min(2).max(150),
  email: z.string().email().max(255),
  phone: z.string().min(7).max(20).optional(),
  occupancyRole: z.enum(["OWNER", "TENANT", "RESIDENT", "FAMILY_MEMBER", "OFFICE_EMPLOYEE"]),
  moveInDate: z.string().datetime().optional(),
  delegatedPermissions: z
    .object({
      canViewDues: z.boolean().default(false),
      canPayMaintenance: z.boolean().default(false),
      canApproveVisitors: z.boolean().default(true),
    })
    .optional(),
});

export const createVisitorInviteSchema = z.object({
  propertyId: z.string().uuid(),
  unitId: z.string().uuid().optional(),
  visitorName: z.string().min(2).max(120),
  visitorPhone: z.string().min(7).max(20),
  purpose: z.string().min(2).max(160),
  vehicleNumber: z.string().max(24).optional(),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime(),
});

export const createComplaintSchema = z.object({
  propertyId: z.string().uuid(),
  unitId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(2000),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
});

export const updateComplaintStatusSchema = z.object({
  status: z.enum([
    "ACKNOWLEDGED",
    "IN_PROGRESS",
    "PENDING_VERIFICATION",
    "RESOLVED",
    "CLOSED",
    "REOPENED",
  ]),
  assignedToId: z.string().uuid().optional(),
  resolutionNotes: z.string().max(1000).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  feedback: z.string().max(500).optional(),
});

export const createNoticeSchema = z.object({
  propertyId: z.string().uuid(),
  title: z.string().min(3).max(160),
  body: z.string().min(5).max(4000),
  category: z.enum(["GENERAL", "MAINTENANCE", "EVENT", "EMERGENCY", "FINANCE"]).default("GENERAL"),
  isPinned: z.boolean().default(false),
});

export const createPollSchema = z.object({
  propertyId: z.string().uuid(),
  question: z.string().min(5).max(300),
  allowMultipleChoices: z.boolean().default(false),
  closesAt: z.string().datetime(),
  options: z.array(z.string().min(1).max(120)).min(2).max(10),
});

export const createMaintenanceBillSchema = z.object({
  propertyId: z.string().uuid(),
  unitId: z.string().uuid(),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM format"),
  amountInr: z.number().positive().max(10000000),
  taxInr: z.number().min(0).max(10000000).default(0),
  lateFeeInr: z.number().min(0).max(1000000).default(0),
  dueDate: z.string().datetime(),
});

export const payMaintenanceBillSchema = z.object({
  amountInr: z.number().positive(),
  paymentMethod: z.enum(["UPI", "CARD", "NETBANKING", "NEFT", "CASH", "CHEQUE"]),
  referenceNo: z.string().min(2).max(80).optional(),
});

export const createEventSchema = z.object({
  propertyId: z.string().uuid(),
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(3000),
  category: z.enum(["FESTIVAL", "CULTURAL", "SPORTS", "FITNESS", "CONFERENCE", "WORKSHOP", "COMMUNITY", "MEETING"]),
  location: z.string().min(2).max(160),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  maxCapacity: z.number().int().min(1).max(50000),
  registrationFeeInr: z.number().min(0).max(500000).default(0),
});

export const registerEventSchema = z.object({
  guestCount: z.number().int().min(0).max(20).default(0),
});

export const eventPaymentSchema = z.object({
  reference: z.string().min(3).max(120),
});

export const createAmenitySchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2).max(120),
  category: z.enum(["CLUBHOUSE", "BANQUET", "POOL", "GYM", "SPORTS_COURT", "MEETING_ROOM", "GUEST_ROOM"]),
  capacity: z.number().int().min(1).max(1000),
  feePerSlotInr: z.number().min(0).max(500000).default(0),
  requiresApproval: z.boolean().default(false),
});

export const bookAmenitySchema = z.object({
  amenityId: z.string().uuid(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  purpose: z.string().max(200).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterOrganisationInput = z.infer<typeof registerOrganisationSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type CreateCustomRoleInput = z.infer<typeof createCustomRoleSchema>;
export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type CreateFloorInput = z.infer<typeof createFloorSchema>;
export type CreateUnitInput = z.infer<typeof createUnitSchema>;
export type CreateClientInput = z.infer<typeof createClientSchema>;

export type CreateOccupantInput = z.infer<typeof createOccupantSchema>;
export type CreateVisitorInviteInput = z.infer<typeof createVisitorInviteSchema>;
export type CreateComplaintInput = z.infer<typeof createComplaintSchema>;
export type UpdateComplaintStatusInput = z.infer<typeof updateComplaintStatusSchema>;
export type CreateNoticeInput = z.infer<typeof createNoticeSchema>;
export type CreatePollInput = z.infer<typeof createPollSchema>;
export type CreateMaintenanceBillInput = z.infer<typeof createMaintenanceBillSchema>;
export type PayMaintenanceBillInput = z.infer<typeof payMaintenanceBillSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type RegisterEventInput = z.infer<typeof registerEventSchema>;
export type EventPaymentInput = z.infer<typeof eventPaymentSchema>;
export const paymentReferenceSchema = eventPaymentSchema;
export type PaymentReferenceInput = EventPaymentInput;
export type CreateAmenityInput = z.infer<typeof createAmenitySchema>;
export type BookAmenityInput = z.infer<typeof bookAmenitySchema>;

// ==========================================
// PHASE 3: FACILITY OPERATIONS, ASSETS, WORKFORCE, HOUSEKEEPING & SLA
// ==========================================

export const createAssetSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2).max(160),
  category: z.enum(["ELECTRICAL", "HVAC", "PLUMBING", "ELEVATOR", "DG_POWER", "FIRE_SAFETY", "PUMP", "IT_EQUIPMENT", "OTHER"]),
  serialNumber: z.string().max(80).optional(),
  locationLabel: z.string().min(2).max(160),
  amcVendorName: z.string().max(160).optional(),
  warrantyEnd: z.string().datetime().optional(),
  purchaseCostInr: z.number().nonnegative().optional(),
  assetCode: z.string().min(2).max(40).optional(),
  description: z.string().max(5000).optional(),
  subcategory: z.string().max(60).optional(),
  assetType: z.string().max(40).optional(),
  classification: z.string().max(40).optional(),
  categoryId: z.string().uuid().optional(),
  criticality: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  lifecycleStatus: z.enum(["REQUESTED", "ORDERED", "RECEIVED", "UNDER_INSPECTION", "REGISTERED", "INSTALLED", "COMMISSIONED", "IN_SERVICE", "UNDER_MAINTENANCE", "UNDER_REPAIR", "TEMPORARILY_OUT_OF_SERVICE", "UNDER_CALIBRATION", "TRANSFER_PENDING", "RETIRED", "DISPOSED", "SOLD", "LOST", "STOLEN", "ARCHIVED"]).optional(),
  operationalStatus: z.string().max(30).optional(),
  manufacturer: z.string().max(120).optional(),
  brand: z.string().max(120).optional(),
  model: z.string().max(120).optional(),
  modelNumber: z.string().max(80).optional(),
  countryOfOrigin: z.string().max(60).optional(),
  manufacturingDate: z.string().datetime().optional(),
  acquisitionDate: z.string().datetime().optional(),
  acquisitionMethod: z.string().max(30).optional(),
  purchaseRef: z.string().max(80).optional(),
  poId: z.string().uuid().optional(),
  grnId: z.string().uuid().optional(),
  vendorId: z.string().uuid().optional(),
  acquisitionCostInr: z.number().nonnegative().optional(),
  currency: z.string().length(3).optional(),
  taxRef: z.string().max(80).optional(),
  invoiceRef: z.string().max(80).optional(),
  buildingId: z.string().uuid().optional(),
  floorId: z.string().uuid().optional(),
  unitId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  custodianId: z.string().uuid().optional(),
  custodianType: z.enum(["USER", "DEPARTMENT", "TEAM", "VENDOR", "PROPERTY"]).optional(),
  assetManagerId: z.string().uuid().optional(),
  commissioningDate: z.string().datetime().optional(),
  usefulLifeMonths: z.number().int().positive().optional(),
  capitalizedAt: z.string().datetime().optional(),
  residualValueInr: z.number().nonnegative().optional(),
  depreciationMethod: z.string().max(30).optional(),
  costCenter: z.string().max(80).optional(),
  ledgerRef: z.string().max(80).optional(),
  parentAssetId: z.string().uuid().optional(),
  isSerialized: z.boolean().optional(),
  condition: z.enum(["NEW", "EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL", "UNUSABLE", "RETIRED"]).optional(),
  notes: z.string().max(5000).optional(),
});

export const updateAssetSchema = createAssetSchema.omit({ propertyId: true }).partial();

export const createAssetCategorySchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  description: z.string().max(5000).optional(),
  parentId: z.string().uuid().optional(),
  depreciationEligible: z.boolean().optional(),
  maintenanceApplicable: z.boolean().optional(),
  calibrationApplicable: z.boolean().optional(),
  warrantyApplicable: z.boolean().optional(),
  defaultCriticality: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  applicablePropertyTypes: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

export const lifecycleTransitionSchema = z.object({
  toStatus: z.enum(["REQUESTED", "ORDERED", "RECEIVED", "UNDER_INSPECTION", "REGISTERED", "INSTALLED", "COMMISSIONED", "IN_SERVICE", "UNDER_MAINTENANCE", "UNDER_REPAIR", "TEMPORARILY_OUT_OF_SERVICE", "UNDER_CALIBRATION", "TRANSFER_PENDING", "RETIRED", "DISPOSED", "SOLD", "LOST", "STOLEN", "ARCHIVED"]),
  reason: z.string().max(2000).optional(),
  reference: z.string().max(160).optional(),
});

export const assetCustodySchema = z.object({
  custodianType: z.enum(["USER", "DEPARTMENT", "TEAM", "VENDOR", "PROPERTY"]),
  custodianId: z.string().uuid(),
  custodianName: z.string().max(160).optional(),
  startAt: z.string().datetime().optional(),
  notes: z.string().max(2000).optional(),
});

export const assetMovementSchema = z.object({
  movementType: z.enum(["INTERNAL_TRANSFER", "PROPERTY_TRANSFER", "LOCATION_CHANGE", "TEMPORARY_LOAN", "LOAN_RETURN", "STORE_ISSUE", "STORE_RECEIPT", "OTHER"]),
  toLocationJson: z.record(z.unknown()),
  reason: z.string().max(2000).optional(),
  propertyId: z.string().uuid().optional(),
  responsibleId: z.string().uuid().optional(),
  plannedAt: z.string().datetime().optional(),
});

export const assetWarrantySchema = z.object({
  provider: z.string().max(160).optional(),
  warrantyType: z.string().max(60).optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  coverage: z.string().max(5000).optional(),
  documentRef: z.string().max(160).optional(),
});

export const assetAmcSchema = z.object({
  name: z.string().min(2).max(160),
  contractRef: z.string().max(80).optional(),
  amcType: z.enum(["COMPREHENSIVE", "NON_COMPREHENSIVE", "PREVENTIVE", "BREAKDOWN_SUPPORT", "VENDOR_SERVICE", "EQUIPMENT_SUPPORT", "OTHER"]).optional(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  assetIds: z.array(z.string().uuid()).optional(),
  amountInr: z.number().nonnegative().optional(),
  serviceFrequency: z.string().max(40).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "EXPIRING_SOON", "EXPIRED", "RENEWED", "TERMINATED"]).optional(),
});

export const calibrationSchema = z.object({
  calibrationType: z.string().max(60).optional(),
  intervalDays: z.number().int().positive().optional(),
  lastCalibratedAt: z.string().datetime().optional(),
  nextDueAt: z.string().datetime().optional(),
  provider: z.string().max(160).optional(),
  status: z.enum(["NOT_REQUIRED", "DUE", "SCHEDULED", "IN_PROGRESS", "PASSED", "FAILED", "OVERDUE", "OUT_OF_SERVICE"]).optional(),
});

export const calibrationRecordSchema = z.object({
  performedAt: z.string().datetime(),
  provider: z.string().max(160).optional(),
  result: z.enum(["PASSED", "FAILED", "INCONCLUSIVE"]),
  certificateKey: z.string().max(200).optional(),
  measurement: z.string().max(120).optional(),
  tolerance: z.string().max(60).optional(),
  nextDueAt: z.string().datetime().optional(),
  performedById: z.string().uuid().optional(),
  notes: z.string().max(5000).optional(),
});

export const assetAuditSchema = z.object({
  name: z.string().min(2).max(160),
  propertyId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  scope: z.string().max(120).optional(),
  method: z.string().max(60).optional(),
  auditorIds: z.array(z.string().uuid()).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
});

export const assetDisposalSchema = z.object({
  reason: z.enum(["END_OF_LIFE", "BEYOND_ECONOMICAL_REPAIR", "OBSOLETE", "DAMAGED", "LOST", "STOLEN", "REPLACED", "SOLD", "DONATED", "RECYCLED", "OTHER"]),
  method: z.enum(["SALE", "RECYCLE", "SCRAP", "DONATION", "RETURN_TO_VENDOR", "DESTRUCTION", "OTHER"]).optional(),
  recommendation: z.string().max(5000).optional(),
  estimatedValueInr: z.number().nonnegative().optional(),
});

export const createPmScheduleSchema = z.object({
  propertyId: z.string().uuid(),
  assetId: z.string().uuid(),
  title: z.string().min(3).max(160),
  frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL"]),
  nextDueAt: z.string().datetime(),
  checklistTemplate: z.array(z.string().min(1)).min(1),
});

export const createWorkOrderSchema = z.object({
  propertyId: z.string().uuid(),
  complaintId: z.string().uuid().optional(),
  assetId: z.string().uuid().optional(),
  assignedToId: z.string().uuid().optional(),
  teamId: z.string().uuid().optional(),
  title: z.string().min(3).max(160),
  description: z.string().min(3).max(2000),
  type: z.enum(["CORRECTIVE", "PREVENTIVE", "INSPECTION", "REACTIVE", "PREDICTIVE", "SHUTDOWN"]).default("CORRECTIVE"),
  priority: z.enum(["LOW", "MEDIUM", "NORMAL", "HIGH", "URGENT", "CRITICAL"]).default("NORMAL"),
  category: z.enum([
    "ELECTRICAL", "PLUMBING", "HVAC", "LIFT", "FIRE_SAFETY", "CIVIL",
    "SECURITY", "IT_NETWORK", "ELEVATOR", "GENERATOR", "SOLAR", "WATER_TREATMENT",
    "CLEANING", "PEST_CONTROL", "LANDSCAPING", "OTHER",
  ]).optional(),
  safetyPermitRequired: z.boolean().optional(),
  checklist: z.array(z.object({ step: z.string(), done: z.boolean().default(false) })).optional(),
});

export const createHousekeepingZoneSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2).max(120),
  floorLabel: z.string().min(1).max(80),
  frequency: z.enum(["DAILY", "TWICE_DAILY", "WEEKLY"]).default("DAILY"),
  checklistTemplate: z.array(z.string().min(1)).min(1),
});

export const submitHousekeepingLogSchema = z.object({
  zoneId: z.string().uuid(),
  checklistResults: z.array(z.object({ task: z.string(), completed: z.boolean() })).min(1),
});

export const verifyHousekeepingLogSchema = z.object({
  qualityScore: z.number().int().min(1).max(100),
  notes: z.string().max(500).optional(),
});

export const createEmployeeSchema = z.object({
  fullName: z.string().min(2).max(150),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional(),
  employeeCode: z.string().min(2).max(40),
  department: z.string().min(2).max(80),
  designation: z.string().min(2).max(80),
  primaryPropertyId: z.string().uuid().optional(),
  roleCode: z.enum(["TECHNICIAN", "HOUSEKEEPING_STAFF", "SECURITY_GUARD", "SITE_SUPERVISOR", "STOREKEEPER"]).default("TECHNICIAN"),
});

export const createShiftSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2).max(100),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  geofenceLat: z.number().min(-90).max(90).optional(),
  geofenceLng: z.number().min(-180).max(180).optional(),
  geofenceRadiusMeters: z.number().int().min(20).max(10000).default(250),
});

export const createLeaveRequestSchema = z.object({
  employeeId: z.string().uuid(),
  leaveType: z.enum(["CASUAL", "SICK", "ANNUAL", "MATERNITY", "PATERNITY", "UNPAID", "OTHER"]),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  reason: z.string().max(2000).optional(),
});

export const createOvertimeRequestSchema = z.object({
  employeeId: z.string().uuid(),
  workDate: z.string().datetime(),
  minutes: z.number().int().positive().max(1440),
  reason: z.string().max(2000).optional(),
});

export const updateLeaveOvertimeStatusSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "CANCELLED", "PAID"]),
  reason: z.string().max(2000).optional(),
});

export const attendanceCheckInSchema = z.object({
  propertyId: z.string().uuid(),
  shiftId: z.string().uuid().optional(),
  geoLat: z.number().min(-90).max(90).optional(),
  geoLng: z.number().min(-180).max(180).optional(),
  verificationMethod: z.enum(["GEO", "QR", "MANUAL"]).default("GEO"),
});

export const createSlaPolicySchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(40),
  targetType: z.enum(["COMPLAINT", "WORK_ORDER"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
  description: z.string().max(500).optional(),
  timezone: z.string().max(40).optional(),
  firstResponseTargetMinutes: z.number().int().positive().optional(),
  resolutionTargetMinutes: z.number().int().positive().optional(),
  acknowledgementTargetMinutes: z.number().int().positive().optional(),
  assignmentTargetMinutes: z.number().int().positive().optional(),
  pauseRulesJson: z.record(z.unknown()).optional(),
  escalationRulesJson: z.record(z.unknown()).optional(),
  warningThresholdsJson: z.record(z.unknown()).optional(),
});

export const createPatrolCheckpointSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2).max(120),
  locationLabel: z.string().min(2).max(160),
});

export const createSosEventSchema = z.object({
  propertyId: z.string().uuid(),
  locationLabel: z.string().min(2).max(160),
  message: z.string().min(3).max(500),
});

export type CreateAssetInput = z.infer<typeof createAssetSchema>;
export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;
export type CreateAssetCategoryInput = z.infer<typeof createAssetCategorySchema>;
export type LifecycleTransitionInput = z.infer<typeof lifecycleTransitionSchema>;
export type AssetCustodyInput = z.infer<typeof assetCustodySchema>;
export type AssetMovementInput = z.infer<typeof assetMovementSchema>;
export type AssetWarrantyInput = z.infer<typeof assetWarrantySchema>;
export type AssetAmcInput = z.infer<typeof assetAmcSchema>;
export type CalibrationInput = z.infer<typeof calibrationSchema>;
export type CalibrationRecordInput = z.infer<typeof calibrationRecordSchema>;
export type AssetAuditInput = z.infer<typeof assetAuditSchema>;
export type AssetDisposalInput = z.infer<typeof assetDisposalSchema>;
export type CreatePmScheduleInput = z.infer<typeof createPmScheduleSchema>;
export type CreateWorkOrderInput = z.infer<typeof createWorkOrderSchema>;
export type UpdateWorkOrderInput = z.infer<typeof updateWorkOrderSchema>;
export type CreateHousekeepingZoneInput = z.infer<typeof createHousekeepingZoneSchema>;
export type SubmitHousekeepingLogInput = z.infer<typeof submitHousekeepingLogSchema>;
export type VerifyHousekeepingLogInput = z.infer<typeof verifyHousekeepingLogSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type CreateShiftInput = z.infer<typeof createShiftSchema>;
export type CreateLeaveRequestInput = z.infer<typeof createLeaveRequestSchema>;
export type CreateOvertimeRequestInput = z.infer<typeof createOvertimeRequestSchema>;
export type UpdateLeaveOvertimeStatusInput = z.infer<typeof updateLeaveOvertimeStatusSchema>;
export type AttendanceCheckInInput = z.infer<typeof attendanceCheckInSchema>;
export type CreateSlaPolicyInput = z.infer<typeof createSlaPolicySchema>;
export type CreatePatrolCheckpointInput = z.infer<typeof createPatrolCheckpointSchema>;
export type CreateSosEventInput = z.infer<typeof createSosEventSchema>;

// ==========================================
// PHASE 4: OFFICE & WORKPLACE MANAGEMENT
// ==========================================

export const createDepartmentSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(30),
  headUserId: z.string().uuid().optional(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  isActive: z.boolean().optional(),
  headUserId: z.string().uuid().nullable().optional(),
});

export const createWorkstationSchema = z.object({
  propertyId: z.string().uuid(),
  floorId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  deskCode: z.string().min(2).max(40),
  isHotDesk: z.boolean().default(true),
  hasMonitor: z.boolean().default(true),
});

export const bookWorkstationSchema = z.object({
  workstationId: z.string().uuid(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export const createMeetingRoomSchema = z.object({
  propertyId: z.string().uuid(),
  floorId: z.string().uuid().optional(),
  name: z.string().min(2).max(120),
  roomCode: z.string().min(2).max(40),
  capacity: z.number().int().min(1).max(500),
  hasAv: z.boolean().default(true),
  hasVideoConf: z.boolean().default(true),
});

export const bookMeetingRoomSchema = z.object({
  meetingRoomId: z.string().uuid(),
  title: z.string().min(2).max(160),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  attendeeCount: z.number().int().min(1).max(500).default(2),
});

export const reserveParkingSchema = z.object({
  parkingSpaceId: z.string().uuid(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  vehicleNumber: z.string().min(4).max(24),
});

export const createWorkplaceRequestSchema = z.object({
  propertyId: z.string().uuid(),
  requestType: z.enum(["PANTRY", "IT_SUPPORT", "HOUSEKEEPING", "OFFICE_EQUIPMENT", "SEATING"]),
  title: z.string().min(3).max(160),
  description: z.string().min(3).max(1000),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
});

export const updateWorkplaceRequestSchema = z.object({
  status: z.enum(["IN_PROGRESS", "FULFILLED", "CANCELLED"]),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
export type CreateWorkstationInput = z.infer<typeof createWorkstationSchema>;
export type BookWorkstationInput = z.infer<typeof bookWorkstationSchema>;
export type CreateMeetingRoomInput = z.infer<typeof createMeetingRoomSchema>;
export type BookMeetingRoomInput = z.infer<typeof bookMeetingRoomSchema>;
export type ReserveParkingInput = z.infer<typeof reserveParkingSchema>;
export type CreateWorkplaceRequestInput = z.infer<typeof createWorkplaceRequestSchema>;
export type UpdateWorkplaceRequestInput = z.infer<typeof updateWorkplaceRequestSchema>;

// ==========================================
// PHASE 5: BUSINESS OPERATIONS ERP (PROCUREMENT, INVENTORY, GST, LEDGER)
// ==========================================

export const createContractSchema = z.object({
  clientId: z.string().uuid(),
  propertyId: z.string().uuid().optional(),
  contractNumber: z.string().min(2).max(60),
  title: z.string().min(3).max(160),
  contractValueInr: z.number().positive(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export const createVendorSchema = z.object({
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(80),
  gstin: z.string().max(20).optional(),
  contactName: z.string().min(2).max(120),
  contactEmail: z.string().email(),
  contactPhone: z.string().min(7).max(20).optional(),
});

export const createStoreSchema = z.object({
  propertyId: z.string().uuid().optional(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(40),
});

export const createInventoryItemSchema = z.object({
  sku: z.string().min(2).max(60),
  name: z.string().min(2).max(160),
  category: z.string().min(2).max(60),
  hsnCode: z.string().min(4).max(16),
  uom: z.string().min(1).max(20).default("UNIT"),
  reorderLevel: z.number().int().min(0).default(5),
});

export const stockIssueSchema = z.object({
  storeId: z.string().uuid(),
  itemId: z.string().uuid(),
  quantity: z.number().positive(),
  referenceNote: z.string().max(200).optional(),
});

export const createPurchaseOrderSchema = z.object({
  vendorId: z.string().uuid(),
  storeId: z.string().uuid(),
  propertyId: z.string().uuid().optional(),
  items: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        quantity: z.number().positive(),
        unitPriceInr: z.number().positive(),
      })
    )
    .min(1),
});

export const createTaxRuleSchema = z.object({
  hsnSacCode: z.string().min(4).max(16),
  description: z.string().min(2).max(160),
  ratePercent: z.number().min(0).max(50),
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().optional(),
});

export const erpLineInputSchema = z.object({
  description: z.string().min(2).max(200),
  hsnSacCode: z.string().min(4).max(16),
  quantity: z.number().positive(),
  unitPriceInr: z.number().positive(),
});

export const createQuotationSchema = z.object({
  clientId: z.string().uuid().optional(),
  propertyId: z.string().uuid().optional(),
  customerName: z.string().min(2).max(160),
  supplierState: z.string().min(2).max(80).default("Maharashtra"),
  placeOfSupplyState: z.string().min(2).max(80).default("Maharashtra"),
  validUntil: z.string().datetime(),
  lines: z.array(erpLineInputSchema).min(1),
});

export const createErpInvoiceSchema = z.object({
  clientId: z.string().uuid().optional(),
  propertyId: z.string().uuid().optional(),
  costCentreId: z.string().uuid().optional(),
  customerName: z.string().min(2).max(160),
  customerGstin: z.string().max(20).optional(),
  supplierState: z.string().min(2).max(80).default("Maharashtra"),
  placeOfSupplyState: z.string().min(2).max(80).default("Maharashtra"),
  invoiceChannel: z.enum(["STANDARD", "POS"]).default("STANDARD"),
  issueNow: z.boolean().default(true),
  dueDate: z.string().datetime().optional(),
  lines: z.array(erpLineInputSchema).min(1),
});

export const createCreditDebitNoteSchema = z.object({
  invoiceId: z.string().uuid(),
  noteType: z.enum(["CREDIT", "DEBIT"]),
  reason: z.string().min(3).max(300),
  amountInr: z.number().positive(),
  taxInr: z.number().min(0).default(0),
});

export const createExpenseSchema = z.object({
  propertyId: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  costCentreId: z.string().uuid().optional(),
  vendorId: z.string().uuid().optional(),
  category: z.string().min(2).max(80),
  description: z.string().min(2).max(300),
  amountInr: z.number().positive(),
  taxInr: z.number().min(0).default(0),
  expenseDate: z.string().datetime(),
});

export type CreateContractInput = z.infer<typeof createContractSchema>;
export type CreateVendorInput = z.infer<typeof createVendorSchema>;
export type CreateStoreInput = z.infer<typeof createStoreSchema>;
export type CreateInventoryItemInput = z.infer<typeof createInventoryItemSchema>;
export type StockIssueInput = z.infer<typeof stockIssueSchema>;
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;
export type CreateTaxRuleInput = z.infer<typeof createTaxRuleSchema>;
export type CreateQuotationInput = z.infer<typeof createQuotationSchema>;
export type CreateErpInvoiceInput = z.infer<typeof createErpInvoiceSchema>;
export type CreateCreditDebitNoteInput = z.infer<typeof createCreditDebitNoteSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

// ==========================================
// PHASE 6: SAAS COMMERCIALISATION, BILLING, WHITE-LABEL & SUPPORT
// ==========================================

export const upsertPlanSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(100),
  description: z.string().max(400).optional(),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  basePriceInr: z.number().min(0),
  isPublic: z.boolean().default(true),
  features: z
    .array(
      z.object({
        featureKey: z.string().min(2).max(80),
        isEnabled: z.boolean().default(true),
        limitValue: z.number().int().min(0).nullable().default(null),
      })
    )
    .default([]),
});

export const updateTenantSubscriptionSchema = z.object({
  planId: z.string().uuid().optional(),
  status: z.enum(["TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED_READONLY", "CANCELLED"]),
  periodDays: z.number().int().min(1).max(730).default(30),
});

export const upsertEntitlementOverrideSchema = z.object({
  featureKey: z.string().min(2).max(80),
  isEnabled: z.boolean(),
  limitValue: z.number().int().min(0).nullable().default(null),
  effectiveTo: z.string().datetime().nullable().optional(),
});

export const createCheckoutSchema = z.object({
  planId: z.string().uuid(),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
});

export const verifyPaymentSchema = z.object({
  gatewayOrderId: z.string().min(4).max(120),
  gatewayPaymentId: z.string().min(4).max(120),
  gatewaySignature: z.string().min(10).max(256),
});

export const activateAddonSchema = z.object({
  addonCode: z.string().min(2).max(60),
  quantity: z.number().int().min(1).max(100).default(1),
});

export const updateWhiteLabelSchema = z.object({
  logoText: z.string().min(2).max(80),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  customDomain: z.string().max(120).optional(),
  supportEmail: z.string().email().optional(),
  hideFacility360PoweredBy: z.boolean().default(false),
});

export const createSupportTicketSchema = z.object({
  subject: z.string().min(4).max(180),
  category: z.enum(["BILLING", "TECHNICAL", "ONBOARDING", "ACCESS", "FEATURE_REQUEST"]).default("TECHNICAL"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  description: z.string().min(5).max(3000),
});

export const replySupportTicketSchema = z.object({
  message: z.string().min(2).max(2000),
});

export const updateSupportTicketSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]),
  resolutionNotes: z.string().max(1000).optional(),
});

export type UpsertPlanInput = z.infer<typeof upsertPlanSchema>;
export type UpdateTenantSubscriptionInput = z.infer<typeof updateTenantSubscriptionSchema>;
export type UpsertEntitlementOverrideInput = z.infer<typeof upsertEntitlementOverrideSchema>;
export type CreateCheckoutInput = z.infer<typeof createCheckoutSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type ActivateAddonInput = z.infer<typeof activateAddonSchema>;
export type UpdateWhiteLabelInput = z.infer<typeof updateWhiteLabelSchema>;
export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;
export type ReplySupportTicketInput = z.infer<typeof replySupportTicketSchema>;
export type UpdateSupportTicketInput = z.infer<typeof updateSupportTicketSchema>;

// ==========================================
// PHASE 7: MOBILE DEVICE PUSH & OFFLINE SYNC
// ==========================================

export const registerMobileDeviceSchema = z.object({
  platform: z.enum(["IOS", "ANDROID"]),
  appVariant: z.enum(["CUSTOMER", "WORKFORCE"]),
  pushToken: z.string().min(8).max(300),
  deviceName: z.string().min(2).max(120).optional(),
  biometricEnabled: z.boolean().default(false),
});

export const mobileSyncActionSchema = z.object({
  idempotencyKey: z.string().min(8).max(120),
  actionType: z.enum([
    "WORK_ORDER_UPDATE",
    "WORK_ORDER_CHECKLIST",
    "METER_READING_SUBMIT",
    "ATTENDANCE_CHECKIN",
    "HOUSEKEEPING_LOG",
    "PATROL_SCAN",
  ]),
  payload: z.record(z.unknown()),
  clientTimestamp: z.string().datetime(),
});

export const mobileSyncBatchSchema = z.object({
  mutations: z.array(mobileSyncActionSchema).min(1).max(50),
});

export type RegisterMobileDeviceInput = z.infer<typeof registerMobileDeviceSchema>;
export type MobileSyncActionInput = z.infer<typeof mobileSyncActionSchema>;
export type MobileSyncBatchInput = z.infer<typeof mobileSyncBatchSchema>;

// ==========================================
// PHASE 8: INTELLIGENCE, UTILITIES IOT, INTEGRATIONS & DPDP PRIVACY
// ==========================================

export const recordUtilityReadingSchema = z.object({
  propertyId: z.string().uuid(),
  meterCode: z.string().min(2).max(60),
  utilityType: z.enum(["ELECTRICITY", "WATER", "DIESEL", "SOLAR"]),
  readingValue: z.number().nonnegative(),
  unit: z.enum(["KWH", "KL", "LITRES"]).default("KWH"),
  source: z.enum(["MANUAL", "SMART_METER_IOT"]).default("MANUAL"),
  recordedAt: z.string().datetime().optional(),
});

export const upsertIntegrationSchema = z.object({
  providerKey: z.enum(["SMART_METER_MQTT", "RAZORPAY", "WHATSAPP_CLOUD", "BIOMETRIC_DEVICE"]),
  displayName: z.string().min(2).max(120),
  endpointUrl: z.string().url().optional(),
  apiKeyHint: z.string().max(40).optional(),
  isEnabled: z.boolean().default(true),
  configJson: z.record(z.unknown()).optional(),
});

export const askAiSchema = z.object({
  question: z.string().min(3).max(600),
  propertyId: z.string().uuid().optional(),
});

export const dpdpAnonymiseSchema = z.object({
  reason: z.string().min(4).max(300),
  // Required only for platform-level global anonymisation (step-up auth).
  password: z.string().min(8).max(128).optional(),
});

export type RecordUtilityReadingInput = z.infer<typeof recordUtilityReadingSchema>;
export type UpsertIntegrationInput = z.infer<typeof upsertIntegrationSchema>;
export type AskAiInput = z.infer<typeof askAiSchema>;
export type DpdpAnonymiseInput = z.infer<typeof dpdpAnonymiseSchema>;

// ==========================================
// PHASE 10: CENTRAL NOTIFICATIONS & MULTI-LANGUAGE LOCALE
// ==========================================

export const sendNotificationSchema = z.object({
  targetUserId: z.string().uuid().optional(),
  channel: z.enum(["IN_APP", "EMAIL", "SMS", "WHATSAPP", "PUSH"]).default("IN_APP"),
  category: z.enum(["COMPLAINT", "WORK_ORDER", "SLA", "VISITOR", "PAYMENT", "EVENT", "EMERGENCY"]).default("WORK_ORDER"),
  title: z.string().min(2).max(160),
  body: z.string().min(2).max(1000),
  entityType: z.string().max(60).optional(),
  entityId: z.string().uuid().optional(),
  dedupeKey: z.string().min(4).max(120).optional(),
});

export const broadcastNotificationSchema = z.object({
  propertyId: z.string().uuid().optional(),
  roleCodes: z.array(z.string().min(2).max(60)).max(10).optional(),
  channel: z.enum(["IN_APP", "EMAIL", "SMS", "WHATSAPP", "PUSH"]).default("IN_APP"),
  category: z.enum(["COMPLAINT", "WORK_ORDER", "SLA", "VISITOR", "PAYMENT", "EVENT", "EMERGENCY", "GENERAL"]).default("GENERAL"),
  title: z.string().min(2).max(160),
  body: z.string().min(2).max(1000),
  entityType: z.string().max(60).optional(),
  entityId: z.string().uuid().optional(),
  dedupeKey: z.string().min(4).max(120).optional(),
});

export const categoryNotificationPrefsSchema = z.object({
  category: z.enum(["COMPLAINT", "WORK_ORDER", "SLA", "VISITOR", "PAYMENT", "EVENT", "EMERGENCY", "GENERAL", "STORAGE"]),
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  whatsappEnabled: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
});

export const updateNotificationPrefsSchema = z.object({
  inAppEnabled: z.boolean().default(true),
  emailEnabled: z.boolean().default(true),
  smsEnabled: z.boolean().default(false),
  whatsappEnabled: z.boolean().default(false),
  pushEnabled: z.boolean().default(true),
});

export const updateLocaleSchema = z.object({
  preferredLocale: z.enum(["en-IN", "hi-IN"]),
});

export type SendNotificationInput = z.infer<typeof sendNotificationSchema>;
export type BroadcastNotificationInput = z.infer<typeof broadcastNotificationSchema>;
export type UpdateNotificationPrefsInput = z.infer<typeof updateNotificationPrefsSchema>;
export type CategoryNotificationPrefsInput = z.infer<typeof categoryNotificationPrefsSchema>;
export type UpdateLocaleInput = z.infer<typeof updateLocaleSchema>;

// ==========================================
// COMMUNITY FEED, MODERATION & STORAGE
// ==========================================

export const updateBirthdayProfileSchema = z.object({
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").optional().nullable(),
  anniversaryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  showBirthdayOnFeed: z.boolean().optional(),
  showAnniversaryOnFeed: z.boolean().optional(),
  birthdayConsentAccepted: z.boolean().optional(),
});

export const upsertFeedSettingsSchema = z.object({
  propertyId: z.string().uuid(),
  moderationPolicy: z.enum(["PRE_APPROVAL", "POST_AND_REPORT"]),
  allowResidentPosts: z.boolean().default(true),
  allowPhotoPosts: z.boolean().default(true),
  allowVideoPosts: z.boolean().default(true),
  allowComments: z.boolean().default(true),
  allowReactions: z.boolean().default(true),
  autoFlagReportCount: z.number().int().min(1).max(20).default(3),
  maxPostMediaCount: z.number().int().min(1).max(20).default(10),
  maxVideoMb: z.number().int().min(10).max(500).default(100),
  birthdayPostsEnabled: z.boolean().default(true),
  anniversaryPostsEnabled: z.boolean().default(false),
});

export const createFeedPostSchema = z.object({
  propertyId: z.string().uuid(),
  buildingId: z.string().uuid().optional(),
  floorId: z.string().uuid().optional(),
  postType: z.enum([
    "TEXT", "PHOTO", "VIDEO", "EVENT_SHARE",
    "BIRTHDAY", "ANNIVERSARY", "SYSTEM_NOTICE", "ACHIEVEMENT", "POLL_SHARE",
  ]).default("TEXT"),
  visibility: z.enum(["PROPERTY", "BUILDING", "FLOOR", "PRIVATE"]).default("PROPERTY"),
  recipientIds: z.array(z.string().uuid()).max(50).default([]),
  content: z.string().min(1).max(5000).optional(),
  mediaKeys: z.array(z.string().min(5).max(300)).max(10).default([]),
  linkedEventId: z.string().uuid().optional(),
  linkedPollId: z.string().uuid().optional(),
  allowComments: z.boolean().default(true),
  allowReactions: z.boolean().default(true),
}).superRefine((v, ctx) => {
  if (v.visibility === "BUILDING" && !v.buildingId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "buildingId is required for BUILDING visibility", path: ["buildingId"] });
  }
  if (v.visibility === "FLOOR" && !v.floorId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "floorId is required for FLOOR visibility", path: ["floorId"] });
  }
  if (v.visibility !== "PRIVATE" && v.recipientIds.length > 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "recipientIds are only valid for PRIVATE visibility", path: ["recipientIds"] });
  }
}).refine(
  (v) => v.content || v.mediaKeys.length > 0 || v.linkedEventId || v.linkedPollId,
  { message: "Post must have content, media, or a linked event/poll" }
);

export const listFeedPostsSchema = z.object({
  propertyId: z.string().uuid(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  postType: z.enum([
    "TEXT", "PHOTO", "VIDEO", "EVENT_SHARE",
    "BIRTHDAY", "ANNIVERSARY", "SYSTEM_NOTICE", "ACHIEVEMENT", "POLL_SHARE",
  ]).optional(),
  status: z.enum(["PENDING_APPROVAL", "PUBLISHED", "REJECTED", "HIDDEN", "REMOVED"]).optional(),
});

export const reactToPostSchema = z.object({
  reaction: z.enum(["LIKE", "HEART", "CLAP", "CELEBRATE", "SUPPORT"]),
});

export const addCommentSchema = z.object({
  content: z.string().min(1).max(2000),
  parentId: z.string().uuid().optional(),
});

export const reportPostSchema = z.object({
  reason: z.enum([
    "SPAM", "OFFENSIVE", "MISINFORMATION",
    "PRIVACY_VIOLATION", "INAPPROPRIATE_MEDIA", "OTHER",
  ]),
  detail: z.string().max(500).optional(),
});

export const moderatePostSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "HIDE", "REMOVE", "PIN", "UNPIN"]),
  note: z.string().max(500).optional(),
});

export const reviewReportSchema = z.object({
  action: z.enum(["ACTION_TAKEN", "DISMISSED"]),
  reviewNote: z.string().max(500).optional(),
});

export const blockUserSchema = z.object({
  propertyId: z.string().uuid(),
  blockedUserId: z.string().uuid(),
});

export const presignUploadSchema = z.object({
  propertyId: z.string().uuid().optional(),
  category: z.enum([
    "FEED_IMAGE", "FEED_VIDEO", "COMPLAINT_ATTACHMENT",
    "WORK_ORDER_EVIDENCE", "DOCUMENT", "PROFILE_AVATAR",
    "EMPLOYEE_DOCUMENT", "VENDOR_DOCUMENT",
    "ORG_KYC_DOCUMENT", "ORG_BRANDING",
  ]),
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(3).max(80),
  sizeBytes: z.number().int().positive().max(500 * 1024 * 1024), // 500 MB hard cap
});

export const confirmUploadSchema = z.object({
  objectKey: z.string().min(5).max(300),
  entityType: z.string().min(2).max(60),
  entityId: z.string().uuid().optional(),
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
  durationSecs: z.number().int().positive().optional(),
});

export const setStorageQuotaSchema = z.object({
  tenantId: z.string().uuid(),
  quotaBytes: z.number().int().positive(),
});

export type UpdateBirthdayProfileInput = z.infer<typeof updateBirthdayProfileSchema>;
export type UpsertFeedSettingsInput = z.infer<typeof upsertFeedSettingsSchema>;
export type CreateFeedPostInput = z.infer<typeof createFeedPostSchema>;
export type ListFeedPostsInput = z.infer<typeof listFeedPostsSchema>;
export type ReactToPostInput = z.infer<typeof reactToPostSchema>;
export type AddCommentInput = z.infer<typeof addCommentSchema>;
export type ReportPostInput = z.infer<typeof reportPostSchema>;
export type ModeratePostInput = z.infer<typeof moderatePostSchema>;
export type ReviewReportInput = z.infer<typeof reviewReportSchema>;
export type BlockUserInput = z.infer<typeof blockUserSchema>;
export type PresignUploadInput = z.infer<typeof presignUploadSchema>;
export type ConfirmUploadInput = z.infer<typeof confirmUploadSchema>;
export type SetStorageQuotaInput = z.infer<typeof setStorageQuotaSchema>;

// ==========================================
// MASTER PROMPT 02: MULTI-TENANCY, LIFECYCLE, HIERARCHY & DOMAINS
// ==========================================

export const registrationDraftSaveSchema = z.object({
  draftToken: z.string().min(16).max(128).optional(),
  organisationName: z.string().min(2).max(150).optional(),
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens")
    .refine((val) => !RESERVED_TENANT_SLUGS.has(val.toLowerCase()), "This tenant slug is reserved")
    .optional(),
  orgType: orgTypeEnumSchema.optional(),
  ownerEmail: z.string().email().max(255).optional(),
  payload: z.record(z.unknown()),
});

export const registrationDraftVerifyEmailSchema = z.object({
  draftToken: z.string().min(16).max(128),
  code: z.string().min(6).max(16),
});

export const switchOrganisationSchema = z.object({
  tenantId: z.string().uuid(),
});

export const updateMemberStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED", "DEACTIVATED"]),
  memberType: z.string().min(2).max(40).optional(),
});

export const assignMemberRoleSchema = z.object({
  roleCode: z.string().min(2).max(60),
  scopeType: z.nativeEnum(ScopeType).default(ScopeType.ORGANISATION),
  scopeEntityId: z.string().uuid().optional(),
  validFrom: z.string().datetime().optional(),
  validUntil: z.string().datetime().optional(),
  approvalLimitInr: z.number().nonnegative().max(1000000000).optional(),
});

export const updateOrganisationProfileSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  displayName: z.string().min(2).max(160).optional(),
  legalName: z.string().min(2).max(200).optional(),
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens")
    .refine((val) => !RESERVED_TENANT_SLUGS.has(val.toLowerCase()), "This tenant slug is reserved")
    .optional(),
  businessType: z.string().max(80).optional(),
  registrationNumber: z.string().max(80).optional(),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid Indian GSTIN")
    .optional()
    .or(z.literal("")),
  pan: z
    .string()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid Indian PAN")
    .optional()
    .or(z.literal("")),
  registeredAddress: addressSchema.optional(),
  operationalAddress: addressSchema.optional(),
  officialEmail: z.string().email().max(255).optional().or(z.literal("")),
  officialPhone: z.string().max(30).optional(),
  website: z.string().url().max(255).optional().or(z.literal("")),
  contactPersonName: z.string().max(120).optional(),
  description: z.string().max(2000).optional(),
  expectedPropertyCount: z.number().int().min(0).max(100000).optional(),
  expectedUserCount: z.number().int().min(0).max(1000000).optional(),
  operationalScale: z.string().max(60).optional(),
  defaultLocale: z.string().min(2).max(16).optional(),
  defaultCurrency: z.string().min(3).max(8).optional(),
  defaultTimezone: z.string().min(2).max(64).optional(),
  dateFormat: z.string().min(4).max(32).optional(),
  timeFormat: z.enum(["12h", "24h"]).optional(),
  numberFormat: z.string().min(2).max(32).optional(),
  branding: z
    .object({
      primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      portalTitle: z.string().min(2).max(80).optional(),
      logoObjectKey: z.string().max(300).optional(),
      logoUrl: z.string().max(500).optional(),
      supportEmail: z.string().email().max(255).optional().or(z.literal("")),
      footerText: z.string().max(200).optional(),
    })
    .optional(),
});

export const upsertOrganisationSettingSchema = z.object({
  key: z.string().min(2).max(100).regex(/^[a-zA-Z0-9._-]+$/),
  value: z.unknown(),
});

export const createKycDocumentSchema = z.object({
  docType: z.nativeEnum(KycDocumentType),
  title: z.string().min(2).max(160),
  mediaAttachmentId: z.string().uuid().optional(),
  objectKey: z.string().min(5).max(255).optional(),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(3).max(120),
  sizeBytes: z.number().int().positive().max(100 * 1024 * 1024),
  expiresAt: z.string().datetime().optional(),
});

export const reviewKycDocumentSchema = z.object({
  status: z.enum(["APPROVED", "ACTION_REQUIRED", "REJECTED"]),
  reviewNotes: z.string().max(1000).optional(),
  rejectionReason: z.string().max(1000).optional(),
});

export const platformLifecycleTransitionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "REQUEST_INFO", "SUSPEND", "REACTIVATE", "CLOSE"]),
  reason: z.string().max(1000).optional(),
  referenceCode: z.string().max(80).optional(),
  activateTrialDays: z.number().int().min(1).max(90).optional(),
});

export const requestOrganisationClosureSchema = z.object({
  reason: z.string().min(5).max(1000),
  retentionDays: z.number().int().min(30).max(3650).default(90),
});

export const createBusinessUnitSchema = z.object({
  name: z.string().min(2).max(150),
  code: z.string().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  description: z.string().max(1000).optional(),
  headUserId: z.string().uuid().optional(),
});

export const updateBusinessUnitSchema = createBusinessUnitSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createOrganisationBranchSchema = z.object({
  businessUnitId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(150),
  code: z.string().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  addressLine1: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  country: z.string().max(80).default("India"),
  postalCode: z.string().max(16).optional(),
  isHeadquarters: z.boolean().default(false),
});

export const updateOrganisationBranchSchema = createOrganisationBranchSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createOrganisationDepartmentSchema = z.object({
  businessUnitId: z.string().uuid().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  description: z.string().max(1000).optional(),
  headUserId: z.string().uuid().optional().nullable(),
});

export const updateOrganisationDepartmentSchema = createOrganisationDepartmentSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createPortfolioExtendedSchema = z.object({
  name: z.string().min(2).max(150),
  code: z.string().min(2).max(40).optional(),
  region: z.string().max(80).optional(),
  description: z.string().max(300).optional(),
});

export const createTenantDomainSchema = z.object({
  domain: z
    .string()
    .min(4)
    .max(253)
    .transform((v) => v.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .refine((v) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(v), "Invalid domain hostname"),
  isPrimary: z.boolean().optional(),
});

// ==========================================
// MASTER PROMPT 03: AUTHENTICATION, VERIFICATION & SESSIONS
// ==========================================

export const mfaChallengeSchema = z.object({
  challengeToken: z.string().min(20).max(128),
  code: z
    .string()
    .regex(/^(\d{6}|[0-9A-Fa-f]{4}-?[0-9A-Fa-f]{4}-?[0-9A-Fa-f]{4})$/),
  deviceName: z.string().min(1).max(120).optional(),
  deviceId: z.string().min(1).max(120).optional(),
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().min(3).max(255),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16).max(128),
  newPassword: strongPasswordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: strongPasswordSchema,
  revokeOtherSessions: z.boolean().default(true),
});

export const requestActivationSchema = z.object({
  email: z.string().email().max(255),
});

export const completeActivationSchema = z.object({
  token: z.string().min(16).max(128),
  password: strongPasswordSchema,
  fullName: z.string().min(2).max(120).optional(),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: "Privacy consent acceptance is required" }),
  }),
});

export const startEmailVerificationSchema = z.object({
  email: z.string().email().max(255).optional(),
});

export const completeEmailVerificationSchema = z.object({
  token: z.string().min(16).max(128),
});

export const startPhoneVerificationSchema = z.object({
  phone: z.string().regex(/^\+?[1-9]\d{7,14}$/, "Valid E.164 phone number is required"),
});

export const verifyPhoneOtpSchema = z.object({
  phone: z.string().regex(/^\+?[1-9]\d{7,14}$/, "Valid E.164 phone number is required"),
  code: z.string().regex(/^\d{6}$/, "6-digit OTP code is required"),
});

export const renameDeviceSchema = z.object({
  deviceName: z.string().min(1).max(120),
});

export const platformUserLifecycleSchema = z.object({
  reason: z.string().max(500).optional(),
});

export type MfaChallengeInput = z.infer<typeof mfaChallengeSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type RequestActivationInput = z.infer<typeof requestActivationSchema>;
export type CompleteActivationInput = z.infer<typeof completeActivationSchema>;
export type StartEmailVerificationInput = z.infer<typeof startEmailVerificationSchema>;
export type CompleteEmailVerificationInput = z.infer<typeof completeEmailVerificationSchema>;
export type StartPhoneVerificationInput = z.infer<typeof startPhoneVerificationSchema>;
export type VerifyPhoneOtpInput = z.infer<typeof verifyPhoneOtpSchema>;
export type RenameDeviceInput = z.infer<typeof renameDeviceSchema>;
export type PlatformUserLifecycleInput = z.infer<typeof platformUserLifecycleSchema>;

export * from "./helpdesk";
export type SwitchOrganisationInput = z.infer<typeof switchOrganisationSchema>;
export type RegistrationDraftSaveInput = z.infer<typeof registrationDraftSaveSchema>;
export type RegistrationDraftVerifyEmailInput = z.infer<typeof registrationDraftVerifyEmailSchema>;
export type UpdateMemberStatusInput = z.infer<typeof updateMemberStatusSchema>;
export type AssignMemberRoleInput = z.infer<typeof assignMemberRoleSchema>;
export type UpdateOrganisationProfileInput = z.infer<typeof updateOrganisationProfileSchema>;
export type UpsertOrganisationSettingInput = z.infer<typeof upsertOrganisationSettingSchema>;
export type CreateKycDocumentInput = z.infer<typeof createKycDocumentSchema>;
export type ReviewKycDocumentInput = z.infer<typeof reviewKycDocumentSchema>;
export type PlatformLifecycleTransitionInput = z.infer<typeof platformLifecycleTransitionSchema>;
export type RequestOrganisationClosureInput = z.infer<typeof requestOrganisationClosureSchema>;
export type CreateBusinessUnitInput = z.infer<typeof createBusinessUnitSchema>;
export type UpdateBusinessUnitInput = z.infer<typeof updateBusinessUnitSchema>;
export type CreateOrganisationBranchInput = z.infer<typeof createOrganisationBranchSchema>;
export type UpdateOrganisationBranchInput = z.infer<typeof updateOrganisationBranchSchema>;
export type CreateOrganisationDepartmentInput = z.infer<typeof createOrganisationDepartmentSchema>;
export type UpdateOrganisationDepartmentInput = z.infer<typeof updateOrganisationDepartmentSchema>;
export type CreateTenantDomainInput = z.infer<typeof createTenantDomainSchema>;

// ==========================================
// MASTER PROMPT 04: RBAC, ABAC, DELEGATIONS & APPROVAL AUTHORITY
// ==========================================

export const updateCustomRoleSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
  tier: z.enum(["ORGANISATION", "PROPERTY", "WORKFORCE", "OCCUPANT"]).optional(),
  defaultScopeType: z.nativeEnum(ScopeType).optional().nullable(),
  requiresMfa: z.boolean().optional(),
  isActive: z.boolean().optional(),
  permissionCodes: z.array(z.string()).min(1).optional(),
});

export const cloneRoleSchema = z.object({
  code: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[A-Z0-9_]+$/),
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
});

export const scopeEntrySchema = z.object({
  scopeType: z.nativeEnum(ScopeType),
  scopeEntityId: z.string().uuid().optional().nullable(),
});

export const updateAssignmentScopesSchema = z.object({
  scopes: z.array(scopeEntrySchema).min(1),
  validFrom: z.string().datetime().optional().nullable(),
  validUntil: z.string().datetime().optional().nullable(),
  approvalLimitInr: z.number().nonnegative().max(1000000000).optional().nullable(),
});

export const revokeRoleAssignmentSchema = z.object({
  reason: z.string().max(500).optional(),
});

export const createDelegationSchema = z.object({
  delegateUserId: z.string().uuid(),
  roleId: z.string().uuid().optional(),
  permissionCodes: z.array(z.string().min(3)).min(1),
  scopeType: z.nativeEnum(ScopeType).default(ScopeType.ORGANISATION),
  scopeEntityId: z.string().uuid().optional().nullable(),
  reason: z.string().min(3).max(500),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime(),
});

export const upsertApprovalRuleSchema = z.object({
  module: z.enum(["PROCUREMENT", "FINANCE", "EXPENSE", "WORK_ORDER", "EVENT", "AMENITY"]),
  action: z.enum(["APPROVE", "REFUND", "RELEASE_PAYMENT", "CLOSE"]),
  minAmountInr: z.number().nonnegative().default(0),
  maxAmountInr: z.number().nonnegative().optional().nullable(),
  requiredRoleCode: z.string().max(60).optional().nullable(),
  requiredPermission: z.string().min(3).max(100),
  preventSelfApproval: z.boolean().default(true),
  requireSecondApprover: z.boolean().default(false),
  scopeType: z.nativeEnum(ScopeType).default(ScopeType.ORGANISATION),
  isActive: z.boolean().default(true),
});

export const evaluateAccessSchema = z.object({
  permission: z.string().min(3).max(100),
  propertyId: z.string().uuid().optional(),
  unitId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  resourceOwnerId: z.string().uuid().optional(),
  assignedToId: z.string().uuid().optional(),
  amountInr: z.number().nonnegative().optional(),
  creatorUserId: z.string().uuid().optional(),
});

export type UpdateCustomRoleInput = z.infer<typeof updateCustomRoleSchema>;
export type CloneRoleInput = z.infer<typeof cloneRoleSchema>;
export type UpdateAssignmentScopesInput = z.infer<typeof updateAssignmentScopesSchema>;
export type RevokeRoleAssignmentInput = z.infer<typeof revokeRoleAssignmentSchema>;
export type CreateDelegationInput = z.infer<typeof createDelegationSchema>;
export type UpsertApprovalRuleInput = z.infer<typeof upsertApprovalRuleSchema>;
export type EvaluateAccessInput = z.infer<typeof evaluateAccessSchema>;

// ==========================================
// MASTER PROMPT 10: MAINTENANCE MANAGEMENT (CMMS)
// ==========================================

export const updateWorkOrderSchema = z.object({
  title: z.string().min(3).max(160).optional(),
  description: z.string().min(10).max(5000).optional(),
  status: z.enum([
    "DRAFT", "SUBMITTED", "PENDING_APPROVAL", "APPROVED", "REJECTED",
    "PLANNED", "READY_FOR_DISPATCH", "ASSIGNED", "ACCEPTED", "IN_PROGRESS",
    "ON_HOLD", "WAITING_FOR_PARTS", "WAITING_FOR_VENDOR", "WAITING_FOR_ACCESS",
    "WAITING_FOR_APPROVAL", "COMPLETION_SUBMITTED", "PENDING_VERIFICATION",
    "VERIFICATION_REJECTED", "VERIFIED", "COMPLETED", "CLOSED", "CANCELLED",
  ]).optional(),
  assignedToId: z.string().uuid().optional(),
  teamId: z.string().uuid().optional(),
  category: z.enum([
    "PLUMBING", "ELECTRICAL", "HVAC", "CIVIL", "MECHANICAL", "FIRE_SAFETY",
    "LIFT_ELEVATOR", "GENERATOR", "PUMP", "UTILITY", "BUILDING_AUTOMATION",
    "FIRE_SYSTEM", "ACCESS_CONTROL", "KITCHEN_EQUIPMENT", "MEDICAL_EQUIPMENT",
    "PRODUCTION_EQUIPMENT", "MATERIAL_HANDLING", "CONVEYOR", "DOOR_GATE",
    "ROOFING", "PAINTING", "WATERPROOFING", "PEST_CONTROL", "LANDSCAPING",
    "CLEANING", "WASTE_MANAGEMENT", "OTHER",
  ]).optional(),
  severity: z.enum(["MINOR", "MODERATE", "MAJOR", "CRITICAL"]).optional(),
  impact: z.enum(["UNIT", "FLOOR", "BUILDING", "PROPERTY", "PORTFOLIO"]).optional(),
  urgency: z.enum(["LOW", "NORMAL", "HIGH", "IMMEDIATE"]).optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT", "CRITICAL"]).optional(),
  checklist: z.array(z.object({ step: z.string(), done: z.boolean() })).optional(),
  labourMinutes: z.number().int().min(0).max(100000).optional(),
  materialCostInr: z.number().min(0).max(10000000).optional(),
  completionNotes: z.string().max(1000).optional(),
  plannedStartAt: z.string().datetime().optional(),
  plannedEndAt: z.string().datetime().optional(),
  safetyPermitRequired: z.boolean().optional(),
  safetyPermitId: z.string().uuid().optional(),
  completionEvidence: z.object({
    photos: z.array(z.string()).optional(),
    notes: z.string().max(1000).optional(),
  }).optional(),
});

export const createMaintenancePlanSchema = z.object({
  propertyId: z.string().uuid(),
  assetId: z.string().uuid().optional(),
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  category: z.enum([
    "PLUMBING", "ELECTRICAL", "HVAC", "CIVIL", "MECHANICAL", "FIRE_SAFETY",
    "LIFT_ELEVATOR", "GENERATOR", "PUMP", "UTILITY", "BUILDING_AUTOMATION",
    "FIRE_SYSTEM", "ACCESS_CONTROL", "KITCHEN_EQUIPMENT", "MEDICAL_EQUIPMENT",
    "PRODUCTION_EQUIPMENT", "MATERIAL_HANDLING", "CONVEYOR", "DOOR_GATE",
    "ROOFING", "PAINTING", "WATERPROOFING", "PEST_CONTROL", "LANDSCAPING",
    "CLEANING", "WASTE_MANAGEMENT", "OTHER",
  ]),
  frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL"]),
  jobPlanId: z.string().uuid().optional(),
  checklistTemplateId: z.string().uuid().optional(),
  assignedTeamId: z.string().uuid().optional(),
  responsibleSupervisorId: z.string().uuid().optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT", "CRITICAL"]).default("NORMAL"),
  customIntervalDays: z.number().int().min(1).max(3650).optional(),
  specificWeekdays: z.array(z.number().int().min(0).max(6)).default([]),
  specificDaysOfMonth: z.array(z.number().int().min(1).max(31)).default([]),
  specificDates: z.array(z.string().datetime()).default([]),
  meterBasedConfigJson: z.record(z.unknown()).optional(),
  conditionBasedConfigJson: z.record(z.unknown()).optional(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime().optional(),
  estimatedDurationMinutes: z.number().int().min(1).max(100000).optional(),
  maintenanceWindowStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  maintenanceWindowEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  applicableSlaPolicyId: z.string().uuid().optional(),
});

export const generatePmOccurrencesSchema = z.object({
  planId: z.string().uuid(),
  fromDate: z.string().datetime(),
  toDate: z.string().datetime(),
});

export const generateWorkOrderFromOccurrenceSchema = z.object({
  occurrenceId: z.string().uuid().optional(),
  overrideTitle: z.string().min(2).max(160).optional(),
});

export const createMaintenanceMeterSchema = z.object({
  propertyId: z.string().uuid(),
  assetId: z.string().uuid().optional(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  meterType: z.enum(["RUNNING_HOURS", "OPERATING_CYCLES", "KILOMETRES", "PRODUCTION_UNITS", "CONSUMPTION_READING", "OTHER"]),
  unitOfMeasurement: z.string().min(1).max(20),
  currentReading: z.number().nonnegative().optional(),
  thresholdWarning: z.number().nonnegative().optional(),
  thresholdCritical: z.number().nonnegative().optional(),
  nextServiceThreshold: z.number().nonnegative().optional(),
});

export const submitMeterReadingSchema = z.object({
  meterId: z.string().uuid(),
  readingValue: z.number().nonnegative(),
  readingAt: z.string().datetime(),
  source: z.enum(["MANUAL", "SMART_METER_IOT", "SCADA", "BMS", "AUTOMATED_SENSOR"]).default("MANUAL"),
  notes: z.string().max(1000).optional(),
});

export const createChecklistTemplateSchema = z.object({
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  category: z.enum([
    "PLUMBING", "ELECTRICAL", "HVAC", "CIVIL", "MECHANICAL", "FIRE_SAFETY",
    "LIFT_ELEVATOR", "GENERATOR", "PUMP", "UTILITY", "BUILDING_AUTOMATION",
    "FIRE_SYSTEM", "ACCESS_CONTROL", "KITCHEN_EQUIPMENT", "MEDICAL_EQUIPMENT",
    "PRODUCTION_EQUIPMENT", "MATERIAL_HANDLING", "CONVEYOR", "DOOR_GATE",
    "ROOFING", "PAINTING", "WATERPROOFING", "PEST_CONTROL", "LANDSCAPING",
    "CLEANING", "WASTE_MANAGEMENT", "OTHER",
  ]),
  itemsJson: z.record(z.unknown()),
  description: z.string().max(1000).optional(),
});

export const createInspectionSchema = z.object({
  propertyId: z.string().uuid(),
  assetId: z.string().uuid().optional(),
  templateId: z.string().uuid().optional(),
  inspectorId: z.string().uuid(),
  inspectionType: z.string().min(2).max(60),
  scheduledAt: z.string().datetime(),
  workOrderId: z.string().uuid().optional(),
});

export const completeInspectionSchema = z.object({
  overallResult: z.enum(["PASS", "PASS_WITH_OBSERVATION", "FAIL", "NOT_APPLICABLE", "PENDING"]),
  findingsJson: z.record(z.unknown()).optional(),
  correctiveWorkOrderId: z.string().uuid().optional(),
});

export const createMaintenanceTeamSchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  type: z.enum(["ELECTRICAL", "PLUMBING", "HVAC", "CIVIL", "MECHANICAL", "FIRE_SAFETY", "LIFT", "UTILITY", "MULTI_SKILLED", "VENDOR", "BUILDING_AUTOMATION", "GENERAL"]),
  description: z.string().max(1000).optional(),
  supervisorId: z.string().uuid().optional(),
  membersJson: z.record(z.unknown()).optional(),
  skillTags: z.array(z.string().min(1).max(60)).default([]),
  shiftScheduleJson: z.record(z.unknown()).optional(),
});

export const createTechnicianProfileSchema = z.object({
  userId: z.string().uuid(),
  tradeDiscipline: z.string().min(2).max(60),
  skillLevel: z.enum(["APPRENTICE", "TECHNICIAN", "SENIOR_TECHNICIAN", "SPECIALIST", "ENGINEER"]).default("TECHNICIAN"),
  skillTags: z.array(z.string().min(1).max(60)).default([]),
  certificationsJson: z.record(z.unknown()).optional(),
  assignedTeamId: z.string().uuid().optional(),
  assignedPropertiesJson: z.record(z.unknown()).optional(),
  shiftAvailabilityJson: z.record(z.unknown()).optional(),
  maxConcurrentWorkOrders: z.number().int().min(1).max(50).default(5),
});

export const dispatchWorkOrderSchema = z.object({
  workOrderId: z.string().uuid(),
  technicianId: z.string().uuid(),
  teamId: z.string().uuid().optional(),
  assignedById: z.string().uuid().optional(),
  scheduledAt: z.string().datetime().optional(),
});

export const respondToDispatchSchema = z.object({
  action: z.enum(["ACCEPT", "DECLINE"]),
  declineReason: z.string().max(1000).optional(),
});

export const addMaterialSchema = z.object({
  itemId: z.string().uuid().optional(),
  itemName: z.string().min(2).max(160),
  itemCode: z.string().max(60).optional(),
  category: z.string().min(2).max(40),
  quantityRequired: z.number().positive().max(1000000),
  unitOfMeasurement: z.string().min(1).max(20),
  unitCostInr: z.number().nonnegative().max(1000000).optional(),
  storeId: z.string().uuid().optional(),
  requestedById: z.string().uuid(),
});

export const addLabourSchema = z.object({
  technicianId: z.string().uuid(),
  role: z.string().min(2).max(40),
  startTime: z.string().datetime(),
  endTime: z.string().datetime().optional(),
  labourCategory: z.string().max(40).optional(),
  costRateInrPerHour: z.number().nonnegative().max(100000).optional(),
  notes: z.string().max(1000).optional(),
});

export const approveMaterialSchema = z.object({
  quantityApproved: z.number().positive().max(1000000),
});

export const createSafetyPermitSchema = z.object({
  propertyId: z.string().uuid(),
  workOrderId: z.string().uuid().optional(),
  permitType: z.enum(["ELECTRICAL", "WORK_AT_HEIGHT", "CONFINED_SPACE", "HOT_WORK", "HEAVY_EQUIPMENT", "RESTRICTED_AREA", "HAZARDOUS_MATERIAL", "LOCKOUT_TAGOUT", "EXCAVATION", "OTHER"]),
  permitNumber: z.string().min(2).max(40),
  title: z.string().min(2).max(160),
  description: z.string().max(1000).optional(),
  requiredQualifications: z.array(z.string().min(1).max(80)).default([]),
  ppeRequirementsJson: z.record(z.unknown()).optional(),
  isolationRequirements: z.string().max(1000).optional(),
  lockoutTagoutRef: z.string().max(80).optional(),
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().optional(),
  requestedById: z.string().uuid(),
});

export const approveSafetyPermitSchema = z.object({
  permitId: z.string().uuid().optional(),
});

export const submitChecklistSchema = z.object({
  workOrderId: z.string().uuid(),
  items: z.array(z.object({
    step: z.string().min(1).max(200),
    done: z.boolean(),
    evidence: z.string().optional(),
    notes: z.string().max(500).optional(),
  })).min(1),
  submittedById: z.string().uuid(),
});

export const verifyWorkOrderSchema = z.object({
  workOrderId: z.string().uuid(),
  status: z.enum(["PENDING", "IN_REVIEW", "APPROVED", "REJECTED", "REWORK_REQUIRED"]),
  checklistCompleted: z.boolean().optional(),
  measurementsVerified: z.boolean().optional(),
  evidenceReviewed: z.boolean().optional(),
  safetyCompliance: z.boolean().optional(),
  rejectedReason: z.string().max(1000).optional(),
  reworkRequired: z.boolean().optional(),
  reworkDetails: z.string().max(1000).optional(),
});

export const recordBreakdownSchema = z.object({
  propertyId: z.string().uuid(),
  assetId: z.string().uuid(),
  category: z.enum(["MECHANICAL", "ELECTRICAL", "INSTRUMENTATION", "CIVIL_STRUCTURAL", "PROCESS", "HUMAN_ERROR", "ENVIRONMENTAL", "DESIGN_DEFECT", "MAINTENANCE_ERROR", "OPERATIONAL_ERROR", "UNKNOWN"]),
  symptoms: z.string().min(5).max(2000),
  detectedById: z.string().uuid().optional(),
  reportedById: z.string().uuid().optional(),
  operationalImpact: z.string().max(1000).optional(),
  affectedService: z.string().max(200).optional(),
  downtimeStartAt: z.string().datetime(),
});

export const recordFailureAnalysisSchema = z.object({
  breakdownId: z.string().uuid(),
  assetId: z.string().uuid(),
  category: z.enum(["MECHANICAL", "ELECTRICAL", "INSTRUMENTATION", "CIVIL_STRUCTURAL", "PROCESS", "HUMAN_ERROR", "ENVIRONMENTAL", "DESIGN_DEFECT", "MAINTENANCE_ERROR", "OPERATIONAL_ERROR", "UNKNOWN"]),
  failureCode: z.string().max(40).optional(),
  symptom: z.string().min(5).max(2000),
  identifiedCause: z.string().max(1000).optional(),
  contributingFactorsJson: z.record(z.unknown()).optional(),
  correctiveAction: z.string().max(1000).optional(),
  preventiveAction: z.string().max(1000).optional(),
  followUpRequired: z.boolean().default(false),
  followUpDate: z.string().datetime().optional(),
  reviewedById: z.string().uuid().optional(),
  analysisDate: z.string().datetime(),
});

export const createMaintenanceJobPlanSchema = z.object({
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  description: z.string().max(2000).optional(),
  category: z.enum([
    "PLUMBING", "ELECTRICAL", "HVAC", "CIVIL", "MECHANICAL", "FIRE_SAFETY",
    "LIFT_ELEVATOR", "GENERATOR", "PUMP", "UTILITY", "BUILDING_AUTOMATION",
    "FIRE_SYSTEM", "ACCESS_CONTROL", "KITCHEN_EQUIPMENT", "MEDICAL_EQUIPMENT",
    "PRODUCTION_EQUIPMENT", "MATERIAL_HANDLING", "CONVEYOR", "DOOR_GATE",
    "ROOFING", "PAINTING", "WATERPROOFING", "PEST_CONTROL", "LANDSCAPING",
    "CLEANING", "WASTE_MANAGEMENT", "OTHER",
  ]),
  applicableAssetTypes: z.array(z.string().max(60)).default([]),
  expectedDurationMinutes: z.number().int().min(1).max(100000),
  requiredSkills: z.array(z.string().max(60)).default([]),
  taskSequenceJson: z.record(z.unknown()),
  checklistTemplateJson: z.record(z.unknown()).optional(),
  materialRequirementsJson: z.record(z.unknown()).optional(),
  safetyRequirementsJson: z.record(z.unknown()).optional(),
  requiredToolsJson: z.record(z.unknown()).optional(),
  requiredApproval: z.boolean().default(false),
});

export const createInspectionTemplateSchema = z.object({
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  description: z.string().max(1000).optional(),
  category: z.enum([
    "PLUMBING", "ELECTRICAL", "HVAC", "CIVIL", "MECHANICAL", "FIRE_SAFETY",
    "LIFT_ELEVATOR", "GENERATOR", "PUMP", "UTILITY", "BUILDING_AUTOMATION",
    "FIRE_SYSTEM", "ACCESS_CONTROL", "KITCHEN_EQUIPMENT", "MEDICAL_EQUIPMENT",
    "PRODUCTION_EQUIPMENT", "MATERIAL_HANDLING", "CONVEYOR", "DOOR_GATE",
    "ROOFING", "PAINTING", "WATERPROOFING", "PEST_CONTROL", "LANDSCAPING",
    "CLEANING", "WASTE_MANAGEMENT", "OTHER",
  ]),
  itemsJson: z.record(z.unknown()),
});

export const recordDowntimeSchema = z.object({
  propertyId: z.string().uuid(),
  assetId: z.string().uuid(),
  breakdownId: z.string().uuid().optional(),
  category: z.enum(["PLANNED", "UNPLANNED", "PARTIAL", "TOTAL"]),
  startAt: z.string().datetime(),
  endAt: z.string().datetime().optional(),
  affectedUnits: z.number().int().min(0).optional(),
  affectedSpaces: z.number().int().min(0).optional(),
  serviceDisruption: z.string().max(1000).optional(),
  notes: z.string().max(1000).optional(),
});

export const upsertCostReferenceSchema = z.object({
  workOrderId: z.string().uuid(),
  labourCostInr: z.number().nonnegative().default(0),
  materialCostInr: z.number().nonnegative().default(0),
  vendorCostInr: z.number().nonnegative().default(0),
  budgetReference: z.string().max(80).optional(),
});

const csvOrArray = <T extends z.ZodTypeAny>(item: T) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v),
    z.array(item).optional()
  );

export const listWorkOrdersFilterSchema = z.object({
  propertyId: z.string().uuid().optional(),
  status: csvOrArray(z.enum([
    "DRAFT", "SUBMITTED", "PENDING_APPROVAL", "APPROVED", "REJECTED",
    "PLANNED", "READY_FOR_DISPATCH", "ASSIGNED", "ACCEPTED", "IN_PROGRESS",
    "ON_HOLD", "WAITING_FOR_PARTS", "WAITING_FOR_VENDOR", "WAITING_FOR_ACCESS",
    "WAITING_FOR_APPROVAL", "COMPLETION_SUBMITTED", "PENDING_VERIFICATION",
    "VERIFICATION_REJECTED", "VERIFIED", "COMPLETED", "CLOSED", "CANCELLED",
  ])),
  type: csvOrArray(z.enum(["CORRECTIVE", "PREVENTIVE", "INSPECTION", "REACTIVE", "PREDICTIVE", "SHUTDOWN"])),
  assignedToId: z.string().uuid().optional(),
  teamId: z.string().uuid().optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT", "CRITICAL"]).optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
});

export type CreateMaintenancePlanInput = z.infer<typeof createMaintenancePlanSchema>;
export type GeneratePmOccurrencesInput = z.infer<typeof generatePmOccurrencesSchema>;
export type GenerateWorkOrderFromOccurrenceInput = z.infer<typeof generateWorkOrderFromOccurrenceSchema>;
export type CreateMaintenanceMeterInput = z.infer<typeof createMaintenanceMeterSchema>;
export type SubmitMeterReadingInput = z.infer<typeof submitMeterReadingSchema>;
export type CreateChecklistTemplateInput = z.infer<typeof createChecklistTemplateSchema>;
export type CreateInspectionInput = z.infer<typeof createInspectionSchema>;
export type CompleteInspectionInput = z.infer<typeof completeInspectionSchema>;
export type CreateMaintenanceTeamInput = z.infer<typeof createMaintenanceTeamSchema>;
export type CreateTechnicianProfileInput = z.infer<typeof createTechnicianProfileSchema>;
export type DispatchWorkOrderInput = z.infer<typeof dispatchWorkOrderSchema>;
export type RespondToDispatchInput = z.infer<typeof respondToDispatchSchema>;
export type AddMaterialInput = z.infer<typeof addMaterialSchema>;
export type AddLabourInput = z.infer<typeof addLabourSchema>;
export type ApproveMaterialInput = z.infer<typeof approveMaterialSchema>;
export type CreateSafetyPermitInput = z.infer<typeof createSafetyPermitSchema>;
export type ApproveSafetyPermitInput = z.infer<typeof approveSafetyPermitSchema>;
export type SubmitChecklistInput = z.infer<typeof submitChecklistSchema>;
export type VerifyWorkOrderInput = z.infer<typeof verifyWorkOrderSchema>;
export type RecordBreakdownInput = z.infer<typeof recordBreakdownSchema>;
export type RecordFailureAnalysisInput = z.infer<typeof recordFailureAnalysisSchema>;
export type ListWorkOrdersFilterInput = z.infer<typeof listWorkOrdersFilterSchema>;
export type CreateMaintenanceJobPlanInput = z.infer<typeof createMaintenanceJobPlanSchema>;
export type CreateInspectionTemplateInput = z.infer<typeof createInspectionTemplateSchema>;
export type RecordDowntimeInput = z.infer<typeof recordDowntimeSchema>;
export type UpsertCostReferenceInput = z.infer<typeof upsertCostReferenceSchema>;

export * from "./property-universal";
export * from "./occupancy-lifecycle";
export * from "./security-operations";
export * from "./tickets";




