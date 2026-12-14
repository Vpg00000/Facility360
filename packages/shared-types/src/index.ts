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
  PROPERTY = "PROPERTY",
  DEPARTMENT = "DEPARTMENT",
  UNIT = "UNIT",
  SELF = "SELF",
}

export enum OrganisationStatus {
  PENDING_APPROVAL = "PENDING_APPROVAL",
  TRIAL = "TRIAL",
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  CANCELLED = "CANCELLED",
}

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
}
