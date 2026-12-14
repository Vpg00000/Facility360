import { z } from "zod";
import {
  HierarchyLevel,
  OccupancyStatus,
  PropertyCategoryCode,
  UnitType,
} from "@facility360/shared-types";

export const uuidSchema = z.string().uuid();

export const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  mfaCode: z.string().length(6).regex(/^\d{6}$/).optional(),
});

export const registerOrganisationSchema = z.object({
  organisationName: z.string().min(2).max(150),
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
  orgType: z.enum(["FM_COMPANY", "RESIDENTIAL_SOCIETY", "CORPORATE", "PROPERTY_DEVELOPER", "HOSPITALITY"]),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid Indian GSTIN")
    .optional()
    .or(z.literal("")),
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

export const inviteMemberSchema = z.object({
  email: z.string().email().max(255),
  fullName: z.string().min(2).max(120),
  roleCode: z.string().min(2).max(60),
  propertyId: z.string().uuid().optional(),
});

export const createCustomRoleSchema = z.object({
  code: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[A-Z0-9_]+$/),
  name: z.string().min(2).max(100),
  tier: z.enum(["ORGANISATION", "PROPERTY", "WORKFORCE", "OCCUPANT"]),
  permissionCodes: z.array(z.string()).min(1),
});

export const hierarchyNodeConfigSchema = z.object({
  level: z.nativeEnum(HierarchyLevel),
  label: z.string().min(1).max(60),
  enabled: z.boolean(),
});

export const createPropertySchema = z.object({
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(40),
  categoryCode: z.nativeEnum(PropertyCategoryCode),
  clientId: z.string().uuid().optional(),
  portfolioId: z.string().uuid().optional(),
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
  title: z.string().min(3).max(160),
  description: z.string().min(3).max(2000),
  type: z.enum(["CORRECTIVE", "PREVENTIVE", "INSPECTION"]).default("CORRECTIVE"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  checklist: z.array(z.object({ step: z.string(), done: z.boolean().default(false) })).optional(),
});

export const updateWorkOrderSchema = z.object({
  status: z.enum(["ASSIGNED", "IN_PROGRESS", "PENDING_VERIFICATION", "COMPLETED", "CANCELLED"]),
  assignedToId: z.string().uuid().optional(),
  checklist: z.array(z.object({ step: z.string(), done: z.boolean() })).optional(),
  labourMinutes: z.number().int().min(0).max(100000).optional(),
  materialCostInr: z.number().min(0).max(10000000).optional(),
  completionNotes: z.string().max(1000).optional(),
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

export const attendanceCheckInSchema = z.object({
  propertyId: z.string().uuid(),
  shiftId: z.string().uuid().optional(),
  geoLat: z.number().min(-90).max(90).optional(),
  geoLng: z.number().min(-180).max(180).optional(),
  verificationMethod: z.enum(["GEO", "QR", "MANUAL"]).default("GEO"),
});

export const createSlaPolicySchema = z.object({
  name: z.string().min(2).max(120),
  targetType: z.enum(["COMPLAINT", "WORK_ORDER"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]),
  responseMinutes: z.number().int().min(5).max(10000),
  resolutionMinutes: z.number().int().min(10).max(100000),
  escalationRoleCode: z.string().min(2).max(60),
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
export type CreatePmScheduleInput = z.infer<typeof createPmScheduleSchema>;
export type CreateWorkOrderInput = z.infer<typeof createWorkOrderSchema>;
export type UpdateWorkOrderInput = z.infer<typeof updateWorkOrderSchema>;
export type CreateHousekeepingZoneInput = z.infer<typeof createHousekeepingZoneSchema>;
export type SubmitHousekeepingLogInput = z.infer<typeof submitHousekeepingLogSchema>;
export type VerifyHousekeepingLogInput = z.infer<typeof verifyHousekeepingLogSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type CreateShiftInput = z.infer<typeof createShiftSchema>;
export type AttendanceCheckInInput = z.infer<typeof attendanceCheckInSchema>;
export type CreateSlaPolicyInput = z.infer<typeof createSlaPolicySchema>;
export type CreatePatrolCheckpointInput = z.infer<typeof createPatrolCheckpointSchema>;
export type CreateSosEventInput = z.infer<typeof createSosEventSchema>;
