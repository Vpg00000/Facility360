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

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterOrganisationInput = z.infer<typeof registerOrganisationSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type CreateCustomRoleInput = z.infer<typeof createCustomRoleSchema>;
export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type CreateFloorInput = z.infer<typeof createFloorSchema>;
export type CreateUnitInput = z.infer<typeof createUnitSchema>;
export type CreateClientInput = z.infer<typeof createClientSchema>;
