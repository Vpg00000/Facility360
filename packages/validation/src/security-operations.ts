import { z } from "zod";

export const visitorCategoryEnum = z.enum([
  "PERSONAL_GUEST",
  "FAMILY_GUEST",
  "BUSINESS_VISITOR",
  "CORPORATE_GUEST",
  "VENDOR",
  "CONTRACTOR",
  "SERVICE_TECHNICIAN",
  "DELIVERY_PERSONNEL",
  "COURIER",
  "FOOD_DELIVERY",
  "TRANSPORT_DRIVER",
  "MAINTENANCE_VISITOR",
  "EVENT_VISITOR",
  "INTERVIEW_CANDIDATE",
  "HOSPITAL_VISITOR",
  "HOTEL_GUEST_VISITOR",
  "OFFICIAL_VISITOR",
  "OTHER",
]);

export const deliveryCategoryEnum = z.enum([
  "FOOD",
  "COURIER",
  "ECOMMERCE",
  "GROCERY",
  "DOCUMENTS",
  "COMMERCIAL",
  "OTHER",
]);

export const handoverMethodEnum = z.enum([
  "OTP",
  "RECIPIENT_CONFIRMATION",
  "STAFF_CONFIRMATION",
  "PHOTOGRAPH",
  "SIGNATURE",
]);

export const serviceVisitTypeEnum = z.enum([
  "PLUMBING",
  "ELECTRICAL",
  "HVAC",
  "INTERNET",
  "CLEANING",
  "PEST_CONTROL",
  "LIFT",
  "GENERATOR",
  "CONSTRUCTION",
  "FACILITY_MAINTENANCE",
  "OTHER",
]);

export const vehicleCategoryEnum = z.enum([
  "RESIDENT",
  "OWNER",
  "TENANT",
  "EMPLOYEE",
  "VISITOR",
  "DELIVERY",
  "CONTRACTOR",
  "SERVICE",
  "EMERGENCY",
  "COMMERCIAL_TRANSPORT",
]);

export const gateTypeEnum = z.enum([
  "MAIN",
  "RESIDENT",
  "VISITOR",
  "STAFF",
  "DELIVERY",
  "SERVICE",
  "VEHICLE",
  "PEDESTRIAN",
  "RESTRICTED",
  "LOADING_DOCK",
  "EMERGENCY_EXIT",
]);

export const gateStatusEnum = z.enum([
  "OPEN",
  "CLOSED",
  "RESTRICTED",
  "MAINTENANCE",
  "EMERGENCY_LOCKDOWN",
]);

export const guardShiftTypeEnum = z.enum([
  "MORNING",
  "EVENING",
  "NIGHT",
  "ROTATIONAL",
  "WEEKEND",
  "HOLIDAY",
  "EMERGENCY",
  "TEMPORARY_REPLACEMENT",
]);

export const guardShiftStatusEnum = z.enum([
  "SCHEDULED",
  "PUBLISHED",
  "IN_PROGRESS",
  "COMPLETED",
  "MISSED",
  "REPLACED",
  "CANCELLED",
]);

export const patrolTypeEnum = z.enum([
  "PERIMETER",
  "INTERNAL",
  "RESIDENTIAL_BLOCK",
  "PARKING",
  "OFFICE_FLOOR",
  "INDUSTRIAL_PERIMETER",
  "WAREHOUSE",
  "FIRE_SAFETY",
  "RESTRICTED_AREA",
  "CUSTOM",
]);

export const incidentCategoryEnum = z.enum([
  "UNAUTHORISED_ENTRY",
  "TRESPASSING",
  "THEFT_SUSPECTED",
  "PROPERTY_DAMAGE",
  "PHYSICAL_ALTERCATION",
  "HARASSMENT",
  "SECURITY_BREACH",
  "LOST_PROPERTY",
  "SUSPICIOUS_ACTIVITY",
  "FIRE_SMOKE",
  "MEDICAL_EVENT",
  "VEHICLE_INCIDENT",
  "ACCESS_CONTROL_FAILURE",
  "GUARD_MISCONDUCT",
  "CONTRACTOR_VIOLATION",
  "WORKPLACE_SECURITY",
  "SAFETY_INCIDENT",
  "EMERGENCY",
  "OTHER",
]);

export const incidentPriorityEnum = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);

export const incidentStatusEnum = z.enum([
  "REPORTED",
  "ACKNOWLEDGED",
  "TRIAGED",
  "ASSIGNED",
  "INVESTIGATION_IN_PROGRESS",
  "ACTION_REQUIRED",
  "ESCALATED",
  "RESOLVED",
  "CLOSED",
  "REOPENED",
  "CANCELLED",
]);

export const emergencyTypeEnum = z.enum([
  "FIRE",
  "MEDICAL",
  "SECURITY_THREAT",
  "UNAUTHORISED_ENTRY",
  "SUSPICIOUS_ACTIVITY",
  "EQUIPMENT_FAILURE",
  "UTILITY_EMERGENCY",
  "ACCIDENT",
  "NATURAL_DISASTER",
  "SAFETY_HAZARD",
  "OTHER",
]);

export const emergencyStatusEnum = z.enum([
  "TRIGGERED",
  "ACKNOWLEDGED",
  "RESPONDER_ASSIGNED",
  "IN_PROGRESS",
  "ESCALATED",
  "RESOLVED",
  "FALSE_ALARM",
]);

export const evidenceTypeEnum = z.enum([
  "PHOTOGRAPH",
  "DOCUMENT",
  "AUDIO",
  "VIDEO_REFERENCE",
  "CCTV_EVENT",
  "WITNESS_STATEMENT",
  "GUARD_NOTES",
  "SUPPORTING_FORM",
]);

// ---- 1. VISITOR PASSES & WALK-INS ----

export const createVisitorPassSchema = z.object({
  propertyId: z.string().uuid(),
  unitId: z.string().uuid().optional().nullable(),
  gateId: z.string().uuid().optional().nullable(),
  visitorName: z.string().min(2).max(120),
  visitorPhone: z.string().min(7).max(24).optional(),
  visitorEmail: z.string().email().max(255).optional(),
  visitorCategory: visitorCategoryEnum.default("PERSONAL_GUEST"),
  purpose: z.string().min(2).max(160),
  hostPersonId: z.string().uuid().optional().nullable(),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime(),
  maxEntries: z.number().int().min(1).max(1000).default(1),
  vehicleNumber: z.string().max(24).optional(),
  notes: z.string().max(500).optional(),
  saveAsDraft: z.boolean().default(false),
});

export const visitorDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().max(500).optional(),
});

export const verifyPassScanSchema = z.object({
  qrToken: z.string().min(6).max(120),
  propertyId: z.string().uuid(),
  gateId: z.string().uuid().optional(),
  action: z.enum(["VERIFY_ONLY", "CHECK_IN", "CHECK_OUT"]).default("VERIFY_ONLY"),
  denialReason: z.string().max(300).optional(),
});

export const createWalkInVisitorSchema = z.object({
  propertyId: z.string().uuid(),
  unitId: z.string().uuid().optional().nullable(),
  gateId: z.string().uuid(),
  visitorName: z.string().min(2).max(120),
  visitorPhone: z.string().min(7).max(24),
  visitorCategory: visitorCategoryEnum.default("PERSONAL_GUEST"),
  purpose: z.string().min(2).max(160),
  hostPersonId: z.string().uuid().optional().nullable(),
  hostUserId: z.string().uuid().optional().nullable(),
  vehicleNumber: z.string().max(24).optional(),
  notes: z.string().max(500).optional(),
});

export const walkInDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().max(500).optional(),
  overrideConfirmed: z.boolean().default(false),
});

// ---- 2. DELIVERIES & SERVICE / CONTRACTOR VISITS ----

export const createDeliverySchema = z.object({
  propertyId: z.string().uuid(),
  unitId: z.string().uuid().optional().nullable(),
  gateId: z.string().uuid().optional().nullable(),
  deliveryCategory: deliveryCategoryEnum.default("COURIER"),
  recipientPersonId: z.string().uuid().optional().nullable(),
  recipientUserId: z.string().uuid().optional().nullable(),
  deliveryPersonName: z.string().min(2).max(120).optional(),
  deliveryCompany: z.string().min(2).max(120).optional(),
  referenceNumber: z.string().max(80).optional(),
  vehicleNumber: z.string().max(24).optional(),
  requireOtp: z.boolean().default(false),
  notes: z.string().max(500).optional(),
});

export const deliveryActionSchema = z.object({
  action: z.enum(["NOTIFY", "APPROVE_HANDOVER", "HOLD_AT_RECEPTION", "HANDOVER", "REFUSE", "RETURN"]),
  handoverMethod: handoverMethodEnum.optional(),
  otp: z.string().max(10).optional(),
  reason: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
});

export const createServiceVisitSchema = z.object({
  propertyId: z.string().uuid(),
  unitId: z.string().uuid().optional().nullable(),
  serviceType: serviceVisitTypeEnum.default("FACILITY_MAINTENANCE"),
  vendorId: z.string().uuid().optional().nullable(),
  vendorName: z.string().min(2).max(120).optional(),
  workOrderId: z.string().uuid().optional().nullable(),
  purpose: z.string().min(2).max(160),
  permittedArea: z.string().min(2).max(160).optional(),
  entryWindowStart: z.string().datetime(),
  entryWindowEnd: z.string().datetime(),
  expectedDurationMinutes: z.number().int().min(10).max(10080).optional(),
  workerNames: z.array(z.string().min(2).max(100)).min(1).max(50),
  gateId: z.string().uuid().optional().nullable(),
  vehicleNumber: z.string().max(24).optional(),
  notes: z.string().max(500).optional(),
});

export const serviceVisitTransitionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "CHECK_IN", "CHECK_OUT", "CANCEL"]),
  gateId: z.string().uuid().optional(),
  reason: z.string().max(500).optional(),
});

// ---- 3. GATES, STATIONS, VEHICLES & ACCESS CONTROL ----

export const createGateSchema = z.object({
  propertyId: z.string().uuid(),
  siteId: z.string().uuid().optional().nullable(),
  buildingId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(30).regex(/^[A-Z0-9_-]+$/),
  gateType: gateTypeEnum.default("MAIN"),
  isEntry: z.boolean().default(true),
  isExit: z.boolean().default(true),
  operatingHoursJson: z.record(z.unknown()).optional(),
  notes: z.string().max(500).optional(),
});

export const updateGateStatusSchema = z.object({
  status: gateStatusEnum,
  notes: z.string().max(500).optional(),
});

export const createSecurityStationSchema = z.object({
  propertyId: z.string().uuid(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(30).regex(/^[A-Z0-9_-]+$/),
  locationLabel: z.string().max(160).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  assignedGateIds: z.array(z.string().uuid()).default([]),
});

export const createVehicleSchema = z.object({
  propertyId: z.string().uuid().optional().nullable(),
  unitId: z.string().uuid().optional().nullable(),
  registrationNumber: z.string().min(3).max(24),
  category: vehicleCategoryEnum.default("RESIDENT"),
  make: z.string().max(60).optional(),
  model: z.string().max(60).optional(),
  colour: z.string().max(40).optional(),
  ownerPersonId: z.string().uuid().optional().nullable(),
  parkingSpaceId: z.string().uuid().optional().nullable(),
});

export const logVehicleMovementSchema = z.object({
  propertyId: z.string().uuid(),
  gateId: z.string().uuid().optional(),
  vehicleId: z.string().uuid().optional(),
  registrationNumber: z.string().min(3).max(24),
  movementType: z.enum(["ENTRY", "EXIT"]),
  accessStatus: z.enum(["APPROVED", "TEMPORARY_PASS", "VISITOR_ENTRY", "EXITED", "DENIED"]).default("VISITOR_ENTRY"),
  anprManualCorrection: z.string().max(24).optional(),
  notes: z.string().max(300).optional(),
});

export const registerAccessDeviceSchema = z.object({
  propertyId: z.string().uuid(),
  gateId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(120),
  deviceType: z.enum([
    "RFID_READER",
    "NFC_READER",
    "SMART_CARD",
    "QR_READER",
    "ELECTRONIC_LOCK",
    "TURNSTILE",
    "BOOM_BARRIER",
    "DOOR_CONTROLLER",
    "GATE_CONTROLLER",
    "CCTV_CAMERA",
    "ANPR_CAMERA",
  ]),
  provider: z.string().max(60).optional(),
  deviceIdentifier: z.string().min(2).max(120),
  webhookSecret: z.string().min(12).max(128).optional(),
});

export const accessDeviceWebhookSchema = z.object({
  deviceId: z.string().uuid(),
  eventType: z.enum(["CARD_SCAN", "QR_SCAN", "BARRIER_OPEN", "HEARTBEAT", "ANPR_DETECTION", "CAMERA_ALERT"]),
  decisionHint: z.enum(["GRANTED", "DENIED"]).optional(),
  personId: z.string().uuid().optional(),
  visitorPassId: z.string().uuid().optional(),
  reasonCode: z.string().max(60).optional(),
  timestamp: z.string().datetime(),
});

export const createRestrictedAreaSchema = z.object({
  propertyId: z.string().uuid(),
  buildingId: z.string().uuid().optional().nullable(),
  floorId: z.string().uuid().optional().nullable(),
  zoneId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(30).regex(/^[A-Z0-9_-]+$/),
  restrictionLevel: z.enum(["STANDARD", "RESTRICTED", "HIGH_SECURITY", "CRITICAL"]).default("RESTRICTED"),
  allowedRoleCodes: z.array(z.string().max(60)).min(1),
  requiresVisitorEscort: z.boolean().default(true),
  instructions: z.string().max(500).optional(),
});

// ---- 4. GUARD PROFILES, SHIFTS, HANDOVERS & PATROLS ----

export const upsertGuardProfileSchema = z.object({
  userId: z.string().uuid(),
  employeeId: z.string().uuid().optional().nullable(),
  securityRole: z.enum(["SECURITY_GUARD", "SECURITY_SUPERVISOR", "CONTROL_ROOM_OPERATOR", "RECEPTIONIST"]).default("SECURITY_GUARD"),
  assignedPropertyId: z.string().uuid().optional().nullable(),
  assignedSiteId: z.string().uuid().optional().nullable(),
  eligibleGateIds: z.array(z.string().uuid()).default([]),
  supervisorId: z.string().uuid().optional().nullable(),
  employmentType: z.enum(["DIRECT_EMPLOYEE", "CONTRACT_OUTSOURCED"]).default("DIRECT_EMPLOYEE"),
  vendorId: z.string().uuid().optional().nullable(),
});

export const createGuardShiftSchema = z.object({
  propertyId: z.string().uuid(),
  gateId: z.string().uuid().optional().nullable(),
  guardId: z.string().uuid(),
  supervisorId: z.string().uuid().optional().nullable(),
  shiftDate: z.string().datetime(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  shiftType: guardShiftTypeEnum.default("MORNING"),
  status: guardShiftStatusEnum.default("PUBLISHED"),
  notes: z.string().max(500).optional(),
});

export const createShiftHandoverSchema = z.object({
  propertyId: z.string().uuid(),
  gateId: z.string().uuid().optional().nullable(),
  shiftId: z.string().uuid(),
  incomingGuardId: z.string().uuid().optional().nullable(),
  notes: z.string().max(2000).optional(),
  equipmentStatusJson: z.record(z.unknown()).optional(),
});

export const createPatrolRouteSchema = z.object({
  propertyId: z.string().uuid(),
  siteId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(120),
  patrolType: patrolTypeEnum.default("PERIMETER"),
  frequencyMinutes: z.number().int().min(15).max(10080).default(120),
  expectedDurationMinutes: z.number().int().min(5).max(480).default(45),
  instructions: z.string().max(1000).optional(),
  checkpoints: z
    .array(
      z.object({
        name: z.string().min(2).max(120),
        code: z.string().min(2).max(40),
        locationLabel: z.string().max(160).optional(),
        sequenceOrder: z.number().int().min(0).max(500).default(0),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z.number().min(-180).max(180).optional(),
      })
    )
    .min(1),
});

export const scanRouteCheckpointSchema = z.object({
  qrToken: z.string().min(4).max(120),
  executionId: z.string().uuid().optional(),
  status: z.enum(["COMPLETED", "ISSUE_REPORTED"]).default("COMPLETED"),
  notes: z.string().max(500).optional(),
  evidenceMediaId: z.string().uuid().optional(),
  offlineCaptured: z.boolean().default(false),
  localTimestamp: z.string().datetime().optional(),
  idempotencyKey: z.string().max(120).optional(),
});

// ---- 5. SECURITY INCIDENTS, EVIDENCE, EMERGENCIES & POLICIES ----

export const createSecurityIncidentSchema = z.object({
  propertyId: z.string().uuid(),
  siteId: z.string().uuid().optional().nullable(),
  buildingId: z.string().uuid().optional().nullable(),
  floorId: z.string().uuid().optional().nullable(),
  unitId: z.string().uuid().optional().nullable(),
  incidentCategory: incidentCategoryEnum.default("OTHER"),
  description: z.string().min(5).max(3000),
  priority: incidentPriorityEnum.default("MEDIUM"),
  occurrenceTime: z.string().datetime().optional(),
});

export const transitionSecurityIncidentSchema = z.object({
  toStatus: incidentStatusEnum,
  assignedResponderId: z.string().uuid().optional(),
  investigationNotes: z.string().max(2000).optional(),
  closureNotes: z.string().max(2000).optional(),
  amendmentReason: z.string().max(500).optional(),
});

export const attachIncidentEvidenceSchema = z.object({
  evidenceType: evidenceTypeEnum,
  mediaAttachmentId: z.string().uuid().optional(),
  fileHash: z.string().max(128).optional(),
  description: z.string().min(2).max(1000),
  classification: z.enum(["STANDARD", "CONFIDENTIAL", "RESTRICTED"]).default("STANDARD"),
  retentionCategory: z.string().max(40).optional(),
});

export const triggerEmergencyAlertSchema = z.object({
  propertyId: z.string().uuid(),
  siteId: z.string().uuid().optional().nullable(),
  emergencyType: emergencyTypeEnum.default("SECURITY_THREAT"),
  locationLabel: z.string().min(2).max(160),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  message: z.string().min(3).max(1000),
  priority: incidentPriorityEnum.default("CRITICAL"),
});

export const transitionEmergencyAlertSchema = z.object({
  toStatus: emergencyStatusEnum,
  assignedResponderId: z.string().uuid().optional(),
  falseAlarmReason: z.string().max(500).optional(),
});

export const upsertSecurityPolicySchema = z.object({
  propertyId: z.string().uuid().optional().nullable(),
  visitorPolicyJson: z.record(z.unknown()),
  gatePolicyJson: z.record(z.unknown()),
  patrolPolicyJson: z.record(z.unknown()),
  incidentPolicyJson: z.record(z.unknown()),
  emergencyPolicyJson: z.record(z.unknown()),
});

export type CreateVisitorPassInput = z.infer<typeof createVisitorPassSchema>;
export type VisitorDecisionInput = z.infer<typeof visitorDecisionSchema>;
export type VerifyPassScanInput = z.infer<typeof verifyPassScanSchema>;
export type CreateWalkInVisitorInput = z.infer<typeof createWalkInVisitorSchema>;
export type WalkInDecisionInput = z.infer<typeof walkInDecisionSchema>;
export type CreateDeliveryInput = z.infer<typeof createDeliverySchema>;
export type DeliveryActionInput = z.infer<typeof deliveryActionSchema>;
export type CreateServiceVisitInput = z.infer<typeof createServiceVisitSchema>;
export type ServiceVisitTransitionInput = z.infer<typeof serviceVisitTransitionSchema>;
export type CreateGateInput = z.infer<typeof createGateSchema>;
export type UpdateGateStatusInput = z.infer<typeof updateGateStatusSchema>;
export type CreateSecurityStationInput = z.infer<typeof createSecurityStationSchema>;
export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type LogVehicleMovementInput = z.infer<typeof logVehicleMovementSchema>;
export type RegisterAccessDeviceInput = z.infer<typeof registerAccessDeviceSchema>;
export type AccessDeviceWebhookInput = z.infer<typeof accessDeviceWebhookSchema>;
export type CreateRestrictedAreaInput = z.infer<typeof createRestrictedAreaSchema>;
export type UpsertGuardProfileInput = z.infer<typeof upsertGuardProfileSchema>;
export type CreateGuardShiftInput = z.infer<typeof createGuardShiftSchema>;
export type CreateShiftHandoverInput = z.infer<typeof createShiftHandoverSchema>;
export type CreatePatrolRouteInput = z.infer<typeof createPatrolRouteSchema>;
export type ScanRouteCheckpointInput = z.infer<typeof scanRouteCheckpointSchema>;
export type CreateSecurityIncidentInput = z.infer<typeof createSecurityIncidentSchema>;
export type TransitionSecurityIncidentInput = z.infer<typeof transitionSecurityIncidentSchema>;
export type AttachIncidentEvidenceInput = z.infer<typeof attachIncidentEvidenceSchema>;
export type TriggerEmergencyAlertInput = z.infer<typeof triggerEmergencyAlertSchema>;
export type TransitionEmergencyAlertInput = z.infer<typeof transitionEmergencyAlertSchema>;
export type UpsertSecurityPolicyInput = z.infer<typeof upsertSecurityPolicySchema>;
