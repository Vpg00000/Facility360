export enum RoleTier {
  PLATFORM = "PLATFORM",
  ORGANISATION = "ORGANISATION",
  PROPERTY = "PROPERTY",
  WORKFORCE = "WORKFORCE",
  OCCUPANT = "OCCUPANT",
}

export enum ScopeType {
  PLATFORM = "PLATFORM",
  ORGANISATION = "ORGANISATION",
  BUSINESS_UNIT = "BUSINESS_UNIT",
  BRANCH = "BRANCH",
  PORTFOLIO = "PORTFOLIO",
  PROPERTY = "PROPERTY",
  SITE = "SITE",
  BUILDING = "BUILDING",
  BLOCK = "BLOCK",
  FLOOR = "FLOOR",
  UNIT = "UNIT",
  DEPARTMENT = "DEPARTMENT",
  TEAM = "TEAM",
  SELF = "SELF",
  ASSIGNED_RESOURCE = "ASSIGNED_RESOURCE",
}

export enum OrganisationStatus {
  DRAFT = "DRAFT",
  PENDING_VERIFICATION = "PENDING_VERIFICATION",
  UNDER_REVIEW = "UNDER_REVIEW",
  ACTION_REQUIRED = "ACTION_REQUIRED",
  APPROVED = "APPROVED",
  PENDING_APPROVAL = "PENDING_APPROVAL",
  TRIAL = "TRIAL",
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  REJECTED = "REJECTED",
  EXPIRED = "EXPIRED",
  CLOSURE_REQUESTED = "CLOSURE_REQUESTED",
  CLOSED = "CLOSED",
  CANCELLED = "CANCELLED",
}

export enum OrganisationTypeCode {
  FM_COMPANY = "FM_COMPANY",
  PROPERTY_MANAGEMENT = "PROPERTY_MANAGEMENT",
  RESIDENTIAL_SOCIETY = "RESIDENTIAL_SOCIETY",
  CONDO_ASSOCIATION = "CONDO_ASSOCIATION",
  PROPERTY_DEVELOPER = "PROPERTY_DEVELOPER",
  LANDLORD = "LANDLORD",
  CORPORATE = "CORPORATE",
  OFFICE_CAMPUS = "OFFICE_CAMPUS",
  HOSPITALITY = "HOSPITALITY",
  HEALTHCARE = "HEALTHCARE",
  EDUCATION = "EDUCATION",
  INDUSTRIAL_MANUFACTURING = "INDUSTRIAL_MANUFACTURING",
  WAREHOUSE_LOGISTICS = "WAREHOUSE_LOGISTICS",
  RETAIL_MALL = "RETAIL_MALL",
  GOVERNMENT_PUBLIC = "GOVERNMENT_PUBLIC",
  OTHER = "OTHER",
}

export enum KycDocumentType {
  CERTIFICATE_OF_INCORPORATION = "CERTIFICATE_OF_INCORPORATION",
  PARTNERSHIP_LLP_DEED = "PARTNERSHIP_LLP_DEED",
  GST_CERTIFICATE = "GST_CERTIFICATE",
  PAN_CARD = "PAN_CARD",
  SOCIETY_REGISTRATION = "SOCIETY_REGISTRATION",
  AUTHORISATION_LETTER = "AUTHORISATION_LETTER",
  REGISTERED_ADDRESS_PROOF = "REGISTERED_ADDRESS_PROOF",
  OTHER = "OTHER",
}

export enum KycDocumentStatus {
  PENDING_REVIEW = "PENDING_REVIEW",
  ACTION_REQUIRED = "ACTION_REQUIRED",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

export enum TenantDomainType {
  PLATFORM = "PLATFORM",
  TENANT_SUBDOMAIN = "TENANT_SUBDOMAIN",
  CUSTOM_DOMAIN = "CUSTOM_DOMAIN",
}

export enum DomainVerificationStatus {
  PENDING = "PENDING",
  VERIFIED = "VERIFIED",
  ACTIVE = "ACTIVE",
  FAILED = "FAILED",
  BLOCKED = "BLOCKED",
  DISABLED = "DISABLED",
}

export interface OrganisationTypeCatalogueEntry {
  code: OrganisationTypeCode;
  label: string;
  description: string;
  recommendedKycDocs: KycDocumentType[];
  requiresTaxId: boolean;
}

export const ORGANISATION_TYPE_CATALOGUE: readonly OrganisationTypeCatalogueEntry[] = [
  {
    code: OrganisationTypeCode.FM_COMPANY,
    label: "Facility Management Company",
    description: "IFM / multi-client service provider managing properties, contracts & workforce",
    recommendedKycDocs: [
      KycDocumentType.CERTIFICATE_OF_INCORPORATION,
      KycDocumentType.GST_CERTIFICATE,
      KycDocumentType.PAN_CARD,
    ],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.PROPERTY_MANAGEMENT,
    label: "Property Management Company",
    description: "Commercial or residential portfolio management agency",
    recommendedKycDocs: [
      KycDocumentType.CERTIFICATE_OF_INCORPORATION,
      KycDocumentType.GST_CERTIFICATE,
      KycDocumentType.AUTHORISATION_LETTER,
    ],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.RESIDENTIAL_SOCIETY,
    label: "Housing Society / RWA",
    description: "Registered cooperative housing society or resident welfare association",
    recommendedKycDocs: [
      KycDocumentType.SOCIETY_REGISTRATION,
      KycDocumentType.PAN_CARD,
      KycDocumentType.AUTHORISATION_LETTER,
    ],
    requiresTaxId: false,
  },
  {
    code: OrganisationTypeCode.CONDO_ASSOCIATION,
    label: "Apartment / Condominium Association",
    description: "Multi-tower condominium or apartment owners association",
    recommendedKycDocs: [KycDocumentType.SOCIETY_REGISTRATION, KycDocumentType.REGISTERED_ADDRESS_PROOF],
    requiresTaxId: false,
  },
  {
    code: OrganisationTypeCode.PROPERTY_DEVELOPER,
    label: "Real Estate Developer",
    description: "Developer managing handover estates, townships & portfolios",
    recommendedKycDocs: [KycDocumentType.CERTIFICATE_OF_INCORPORATION, KycDocumentType.GST_CERTIFICATE],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.LANDLORD,
    label: "Property Owner / Landlord",
    description: "Individual or private estate owner managing rental properties or villas",
    recommendedKycDocs: [KycDocumentType.PAN_CARD, KycDocumentType.REGISTERED_ADDRESS_PROOF],
    requiresTaxId: false,
  },
  {
    code: OrganisationTypeCode.CORPORATE,
    label: "Corporate Organisation",
    description: "Enterprise managing corporate offices, branches & workplace operations",
    recommendedKycDocs: [KycDocumentType.CERTIFICATE_OF_INCORPORATION, KycDocumentType.GST_CERTIFICATE],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.OFFICE_CAMPUS,
    label: "Office / Business Campus",
    description: "IT/business park, coworking hub or multi-tenant commercial campus",
    recommendedKycDocs: [KycDocumentType.CERTIFICATE_OF_INCORPORATION, KycDocumentType.GST_CERTIFICATE],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.HOSPITALITY,
    label: "Hotel / Hospitality Operator",
    description: "Hotels, resorts, serviced apartments & guest facilities",
    recommendedKycDocs: [KycDocumentType.CERTIFICATE_OF_INCORPORATION, KycDocumentType.GST_CERTIFICATE],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.HEALTHCARE,
    label: "Hospital / Healthcare Operator",
    description: "Hospitals, clinics, diagnostic centres & medical campuses",
    recommendedKycDocs: [KycDocumentType.CERTIFICATE_OF_INCORPORATION, KycDocumentType.AUTHORISATION_LETTER],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.EDUCATION,
    label: "Educational Institution",
    description: "Schools, colleges, universities & residential campuses",
    recommendedKycDocs: [KycDocumentType.SOCIETY_REGISTRATION, KycDocumentType.AUTHORISATION_LETTER],
    requiresTaxId: false,
  },
  {
    code: OrganisationTypeCode.INDUSTRIAL_MANUFACTURING,
    label: "Industrial / Manufacturing Organisation",
    description: "Factories, plants, industrial parks & production complexes",
    recommendedKycDocs: [KycDocumentType.CERTIFICATE_OF_INCORPORATION, KycDocumentType.GST_CERTIFICATE],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.WAREHOUSE_LOGISTICS,
    label: "Warehouse / Logistics Operator",
    description: "Distribution centres, 3PL warehouses, cold storage & logistics hubs",
    recommendedKycDocs: [KycDocumentType.CERTIFICATE_OF_INCORPORATION, KycDocumentType.GST_CERTIFICATE],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.RETAIL_MALL,
    label: "Retail / Mall Operator",
    description: "Shopping malls, retail plazas & entertainment venues",
    recommendedKycDocs: [KycDocumentType.CERTIFICATE_OF_INCORPORATION, KycDocumentType.GST_CERTIFICATE],
    requiresTaxId: true,
  },
  {
    code: OrganisationTypeCode.GOVERNMENT_PUBLIC,
    label: "Government / Public Institution",
    description: "Public-sector complexes, civic buildings & municipal facilities",
    recommendedKycDocs: [KycDocumentType.AUTHORISATION_LETTER, KycDocumentType.REGISTERED_ADDRESS_PROOF],
    requiresTaxId: false,
  },
  {
    code: OrganisationTypeCode.OTHER,
    label: "Other Organisation",
    description: "Trusts, NGOs, mixed institutions or custom operating organisations",
    recommendedKycDocs: [KycDocumentType.REGISTERED_ADDRESS_PROOF, KycDocumentType.OTHER],
    requiresTaxId: false,
  },
];

export enum PropertyCategoryCode {
  RESIDENTIAL = "RESIDENTIAL",
  COMMERCIAL = "COMMERCIAL",
  INDUSTRIAL = "INDUSTRIAL",
  HOSPITALITY = "HOSPITALITY",
  MIXED_USE = "MIXED_USE",
  IFM_SITE = "IFM_SITE",
}

export enum HierarchyLevel {
  PORTFOLIO = "PORTFOLIO",
  CLIENT = "CLIENT",
  PROPERTY = "PROPERTY",
  SITE = "SITE",
  BUILDING = "BUILDING",
  TOWER = "TOWER",
  BLOCK = "BLOCK",
  FLOOR = "FLOOR",
  UNIT = "UNIT",
  ROOM = "ROOM",
}

export enum UnitType {
  APARTMENT = "APARTMENT",
  VILLA = "VILLA",
  OFFICE_SUITE = "OFFICE_SUITE",
  WORKSTATION_ZONE = "WORKSTATION_ZONE",
  RETAIL_SHOP = "RETAIL_SHOP",
  WAREHOUSE_BAY = "WAREHOUSE_BAY",
  HOTEL_ROOM = "HOTEL_ROOM",
  UTILITY_ROOM = "UTILITY_ROOM",
}

export enum OccupancyStatus {
  VACANT = "VACANT",
  OWNER_OCCUPIED = "OWNER_OCCUPIED",
  TENANT_OCCUPIED = "TENANT_OCCUPIED",
  LEASED_OFFICE = "LEASED_OFFICE",
  UNDER_MAINTENANCE = "UNDER_MAINTENANCE",
}

export interface HierarchyNodeConfig {
  level: HierarchyLevel;
  label: string;
  enabled: boolean;
}

export interface ApiMeta {
  requestId?: string;
  timestamp?: string;
  page?: number;
  limit?: number;
  total?: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: ApiMeta;
}

export interface AuthenticatedContext {
  userId: string;
  email: string;
  fullName: string;
  isPlatformUser: boolean;
  activeTenantId: string | null;
  activePropertyId: string | null;
  roles: string[];
  permissions: string[];
  sessionId?: string;
  delegationCount?: number;
}
