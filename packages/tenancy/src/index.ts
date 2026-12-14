import { HierarchyLevel, HierarchyNodeConfig, PropertyCategoryCode } from "@facility360/shared-types";

export const DEFAULT_HIERARCHY_PRESETS: Record<PropertyCategoryCode, HierarchyNodeConfig[]> = {
  [PropertyCategoryCode.RESIDENTIAL]: [
    { level: HierarchyLevel.PROPERTY, label: "Society / Estate", enabled: true },
    { level: HierarchyLevel.TOWER, label: "Tower", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Apartment / Villa", enabled: true },
  ],
  [PropertyCategoryCode.COMMERCIAL]: [
    { level: HierarchyLevel.CLIENT, label: "Client", enabled: true },
    { level: HierarchyLevel.PROPERTY, label: "Business Park", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Office Suite", enabled: true },
  ],
  [PropertyCategoryCode.INDUSTRIAL]: [
    { level: HierarchyLevel.CLIENT, label: "Client", enabled: true },
    { level: HierarchyLevel.SITE, label: "Industrial Site", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Plant / Production Block", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Zone", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Bay / Equipment Area", enabled: true },
  ],
  [PropertyCategoryCode.HOSPITALITY]: [
    { level: HierarchyLevel.PROPERTY, label: "Hotel", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Wing / Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.ROOM, label: "Room", enabled: true },
  ],
  [PropertyCategoryCode.MIXED_USE]: [
    { level: HierarchyLevel.PORTFOLIO, label: "Portfolio", enabled: true },
    { level: HierarchyLevel.PROPERTY, label: "Development", enabled: true },
    { level: HierarchyLevel.TOWER, label: "Tower / Zone", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Unit / Space", enabled: true },
  ],
  [PropertyCategoryCode.IFM_SITE]: [
    { level: HierarchyLevel.CLIENT, label: "Client", enabled: true },
    { level: HierarchyLevel.PROPERTY, label: "Managed Property", enabled: true },
    { level: HierarchyLevel.SITE, label: "Site", enabled: true },
    { level: HierarchyLevel.BUILDING, label: "Building", enabled: true },
    { level: HierarchyLevel.FLOOR, label: "Floor / Department", enabled: true },
    { level: HierarchyLevel.UNIT, label: "Zone / Space", enabled: true },
  ],
};

export function resolveHierarchyConfig(
  category: PropertyCategoryCode,
  custom?: HierarchyNodeConfig[] | null
): HierarchyNodeConfig[] {
  if (custom && custom.length > 0) {
    return custom;
  }
  return DEFAULT_HIERARCHY_PRESETS[category] ?? DEFAULT_HIERARCHY_PRESETS[PropertyCategoryCode.IFM_SITE];
}
