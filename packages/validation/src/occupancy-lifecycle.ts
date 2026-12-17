import { z } from "zod";
import {
  HouseholdStatus,
  MoveRequestStatus,
  MoveRequestType,
  OccupancyCategory,
  OccupancyStatusDetail,
  OwnershipType,
  PersonStatus,
  RepresentativeScope,
  TenancyStatus,
  TenancyType,
} from "@facility360/shared-types";

export const uuidSchema = z.string().uuid();

export const personContactSchema = z.object({
  contactType: z.enum([
    "PRIMARY_EMAIL",
    "SECONDARY_EMAIL",
    "PRIMARY_PHONE",
    "ALTERNATE_PHONE",
    "EMERGENCY",
  ]),
  value: z.string().min(1).max(255),
  isVerified: z.boolean().default(false),
  isPrimary: z.boolean().default(false),
  preferenceOrder: z.number().int().min(0).default(0),
});

export const createPersonSchema = z.object({
  fullName: z.string().min(2).max(150),
  preferredName: z.string().max(120).optional(),
  dateOfBirth: z.string().datetime().optional(),
  gender: z.string().max(20).optional(),
  contacts: z.array(personContactSchema).optional(),
  identityReferences: z
    .array(
      z.object({
        documentType: z.enum([
          "AADHAAR",
          "PAN",
          "PASSPORT",
          "DRIVING_LICENSE",
          "VOTER_ID",
          "OTHER",
        ]),
        documentNumber: z.string().min(1).max(80),
        issuingAuthority: z.string().max(120).optional(),
        expiryDate: z.string().datetime().optional(),
        mediaAttachmentId: uuidSchema.optional(),
      })
    )
    .optional(),
});

export const updatePersonSchema = createPersonSchema.partial().extend({
  status: z.nativeEnum(PersonStatus).optional(),
});

export const createHouseholdSchema = z.object({
  propertyId: uuidSchema,
  unitId: uuidSchema,
  name: z.string().min(2).max(120),
  displayLabel: z.string().max(120).optional(),
  primaryContactId: uuidSchema.optional(),
  emergencyContactId: uuidSchema.optional(),
  settings: z.record(z.unknown()).optional(),
});

export const updateHouseholdSchema = createHouseholdSchema.partial().extend({
  status: z.nativeEnum(HouseholdStatus).optional(),
});

export const addHouseholdMemberSchema = z.object({
  personId: uuidSchema,
  relationship: z.enum([
    "SPOUSE",
    "CHILD",
    "PARENT",
    "GUARDIAN",
    "DEPENDENT",
    "DOMESTIC_HELP",
    "OTHER",
  ]),
  memberType: z.enum(["PRIMARY", "ADULT", "MINOR", "DEPENDENT", "DOMESTIC_HELP", "OTHER"]),
  isPrimaryContact: z.boolean().default(false),
  isEmergencyContact: z.boolean().default(false),
  isGuardian: z.boolean().default(false),
  canInviteVisitors: z.boolean().default(false),
  canBookAmenities: z.boolean().default(false),
  canViewDues: z.boolean().default(false),
  canPayMaintenance: z.boolean().default(false),
  delegatedPermissions: z
    .object({
      canViewDues: z.boolean().default(false),
      canPayMaintenance: z.boolean().default(false),
      canApproveVisitors: z.boolean().default(true),
      custom: z.record(z.unknown()).optional(),
    })
    .optional(),
});

export const updateHouseholdMemberSchema = addHouseholdMemberSchema.partial().extend({
  status: z.enum(["ACTIVE", "INACTIVE", "LEFT", "REMOVED"]).optional(),
  endDate: z.string().datetime().nullable().optional(),
});

export const createFamilyRelationshipSchema = z.object({
  relatedPersonId: uuidSchema,
  relationshipType: z.enum([
    "SPOUSE",
    "CHILD",
    "PARENT",
    "SIBLING",
    "GRANDPARENT",
    "GRANDCHILD",
    "UNCLE_AUNT",
    "NEPHEW_NIECE",
    "COUSIN",
    "IN_LAW",
    "OTHER",
  ]),
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().nullable().optional(),
});

export const createGuardianRelationshipSchema = z.object({
  dependentId: uuidSchema,
  relationshipType: z.enum([
    "PARENT",
    "LEGAL_GUARDIAN",
    "CAREGIVER",
    "AUTHORIZED_REPRESENTATIVE",
  ]),
  authorityScope: z
    .object({
      medical: z.boolean().default(false),
      financial: z.boolean().default(false),
      educational: z.boolean().default(false),
      travel: z.boolean().default(false),
      facilityAccess: z.boolean().default(false),
    })
    .optional(),
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().nullable().optional(),
});

export const createTenancySchema = z.object({
  propertyId: uuidSchema,
  unitId: uuidSchema,
  tenancyType: z.nativeEnum(TenancyType),
  startDate: z.string().datetime(),
  endDate: z.string().datetime().nullable().optional(),
  approvedOccupantCount: z.number().int().positive().optional(),
  rentAmount: z.number().positive().max(100000000).optional(),
  rentFrequency: z.enum(["MONTHLY", "QUARTERLY", "ANNUALLY"]).optional(),
  depositAmount: z.number().min(0).max(100000000).optional(),
  depositReference: z.string().max(80).optional(),
  agreementReference: z.string().max(120).optional(),
  documentKeys: z.array(uuidSchema).optional(),
  responsibleManagerId: uuidSchema.optional(),
  parties: z
    .array(
      z.object({
        personId: uuidSchema.optional(),
        organisationId: uuidSchema.optional(),
        partyRole: z.enum([
          "PRIMARY_TENANT",
          "CO_TENANT",
          "GUARANTOR",
          "LANDLORD_REP",
          "CORPORATE_CONTACT",
        ]),
        isPrimaryContact: z.boolean().default(false),
        emergencyContactId: uuidSchema.optional(),
        sharePercentage: z.number().min(0).max(100).optional(),
        liabilityLimit: z.number().min(0).max(100000000).optional(),
      })
    )
    .min(1),
});

export const updateTenancySchema = createTenancySchema.partial().extend({
  status: z.nativeEnum(TenancyStatus).optional(),
  noticeDate: z.string().datetime().nullable().optional(),
  approvedBy: uuidSchema.optional(),
  approvedAt: z.string().datetime().optional(),
});

const baseOwnershipSchema = z.object({
  propertyId: uuidSchema.optional(),
  unitId: uuidSchema.optional(),
  personId: uuidSchema.optional(),
  organisationId: uuidSchema.optional(),
  ownershipType: z.nativeEnum(OwnershipType),
  sharePercentage: z.number().min(0.01).max(100).default(100),
  startDate: z.string().datetime(),
  endDate: z.string().datetime().nullable().optional(),
  documentKeys: z.array(uuidSchema).optional(),
  legalEntityName: z.string().max(200).optional(),
  registrationNumber: z.string().max(80).optional(),
  notes: z.string().max(1000).optional(),
});

export const createOwnershipSchema = baseOwnershipSchema.refine((data) => data.personId || data.organisationId, {
  message: "Either personId or organisationId is required",
});

export const updateOwnershipSchema = baseOwnershipSchema.partial().extend({
  isCurrent: z.boolean().optional(),
});

export const createOwnerRepresentativeSchema = z.object({
  ownershipId: uuidSchema,
  personId: uuidSchema,
  representativeScope: z.nativeEnum(RepresentativeScope),
  scopeDetails: z.record(z.unknown()).optional(),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime().nullable().optional(),
});

export const updateOwnerRepresentativeSchema = z.object({
  scopeDetails: z.record(z.unknown()).optional(),
  validTo: z.string().datetime().nullable().optional(),
  isActive: z.boolean().optional(),
  revokedAt: z.string().datetime().nullable().optional(),
  revokedBy: uuidSchema.optional(),
});

export const createOccupancySchema = z.object({
  propertyId: uuidSchema,
  unitId: uuidSchema,
  spaceId: uuidSchema.optional(),
  personId: uuidSchema,
  tenancyId: uuidSchema.optional(),
  ownershipId: uuidSchema.optional(),
  occupancyCategory: z.nativeEnum(OccupancyCategory),
  status: z.nativeEnum(OccupancyStatusDetail).default(OccupancyStatusDetail.PENDING_APPROVAL),
  isPrimaryOccupant: z.boolean().default(false),
  moveInDate: z.string().datetime().optional(),
  moveOutDate: z.string().datetime().nullable().optional(),
  approvedBy: uuidSchema.optional(),
  approvedAt: z.string().datetime().optional(),
  approvalReference: z.string().max(80).optional(),
  delegatedPermissions: z
    .object({
      canViewDues: z.boolean().default(false),
      canPayMaintenance: z.boolean().default(false),
      canApproveVisitors: z.boolean().default(true),
      canBookAmenities: z.boolean().default(false),
      custom: z.record(z.unknown()).optional(),
    })
    .optional(),
  householdId: uuidSchema.optional(),
  notes: z.string().max(1000).optional(),
});

export const updateOccupancySchema = createOccupancySchema.partial().extend({
  status: z.nativeEnum(OccupancyStatusDetail).optional(),
});

export const createMoveRequestSchema = z.object({
  propertyId: uuidSchema,
  unitId: uuidSchema,
  occupancyId: uuidSchema.optional(),
  personId: uuidSchema,
  requestType: z.nativeEnum(MoveRequestType),
  requestedMoveDate: z.string().datetime(),
  reason: z.string().max(1000).optional(),
  handoverChecklist: z.array(z.string()).optional(),
  inspectionRequired: z.boolean().default(false),
});

export const updateMoveRequestSchema = z.object({
  status: z.nativeEnum(MoveRequestStatus).optional(),
  approvedMoveDate: z.string().datetime().nullable().optional(),
  handoverChecklist: z.array(z.object({ item: z.string(), completed: z.boolean() })).optional(),
  inspectionCompleted: z.boolean().optional(),
  inspectionNotes: z.string().max(1000).optional(),
  approvedBy: uuidSchema.optional(),
  approvedAt: z.string().datetime().optional(),
  rejectionReason: z.string().max(500).optional(),
  completedAt: z.string().datetime().nullable().optional(),
  completedBy: uuidSchema.optional(),
});

export const createPersonIdentityReferenceSchema = z.object({
  personId: uuidSchema,
  documentType: z.enum([
    "AADHAAR",
    "PAN",
    "PASSPORT",
    "DRIVING_LICENSE",
    "VOTER_ID",
    "OTHER",
  ]),
  documentNumber: z.string().min(1).max(80),
  issuingAuthority: z.string().max(120).optional(),
  expiryDate: z.string().datetime().optional(),
  mediaAttachmentId: uuidSchema.optional(),
});

export const verifyPersonIdentityReferenceSchema = z.object({
  isVerified: z.literal(true),
  verifiedBy: uuidSchema,
});

export type CreatePersonInput = z.infer<typeof createPersonSchema>;
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;
export type CreateHouseholdInput = z.infer<typeof createHouseholdSchema>;
export type UpdateHouseholdInput = z.infer<typeof updateHouseholdSchema>;
export type AddHouseholdMemberInput = z.infer<typeof addHouseholdMemberSchema>;
export type UpdateHouseholdMemberInput = z.infer<typeof updateHouseholdMemberSchema>;
export type CreateFamilyRelationshipInput = z.infer<typeof createFamilyRelationshipSchema>;
export type CreateGuardianRelationshipInput = z.infer<typeof createGuardianRelationshipSchema>;
export type CreateTenancyInput = z.infer<typeof createTenancySchema>;
export type UpdateTenancyInput = z.infer<typeof updateTenancySchema>;
export type CreateOwnershipInput = z.infer<typeof createOwnershipSchema>;
export type UpdateOwnershipInput = z.infer<typeof updateOwnershipSchema>;
export type CreateOwnerRepresentativeInput = z.infer<typeof createOwnerRepresentativeSchema>;
export type UpdateOwnerRepresentativeInput = z.infer<typeof updateOwnerRepresentativeSchema>;
export type CreateOccupancyInput = z.infer<typeof createOccupancySchema>;
export type UpdateOccupancyInput = z.infer<typeof updateOccupancySchema>;
export type CreateMoveRequestInput = z.infer<typeof createMoveRequestSchema>;
export type UpdateMoveRequestInput = z.infer<typeof updateMoveRequestSchema>;
export type CreatePersonIdentityReferenceInput = z.infer<typeof createPersonIdentityReferenceSchema>;
export type VerifyPersonIdentityReferenceInput = z.infer<typeof verifyPersonIdentityReferenceSchema>;