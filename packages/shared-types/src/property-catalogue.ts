import { HierarchyLevel, PropertyCategoryCode, SpaceCategoryCode } from "./property-enums";

export interface PropertyTypeCatalogueItem {
  code: string;
  name: string;
  category: PropertyCategoryCode;
  description: string;
  suggestedHierarchy: HierarchyLevel[];
  supportedModules: string[];
  defaultMeasurementUnit: "SQFT" | "SQM";
  facilityFeatures: string[];
  isActive: boolean;
}

export interface SpaceTypeDefinition {
  code: string;
  name: string;
  category: SpaceCategoryCode;
  defaultMeasurementUnit: "SQFT" | "SQM";
  supportsCapacity: boolean;
}

const makeType = (
  code: string,
  name: string,
  category: PropertyCategoryCode,
  description: string,
  suggestedHierarchy: HierarchyLevel[],
  supportedModules: string[],
  facilityFeatures: string[],
  defaultMeasurementUnit: "SQFT" | "SQM" = "SQFT"
): PropertyTypeCatalogueItem => ({
  code,
  name,
  category,
  description,
  suggestedHierarchy,
  supportedModules,
  defaultMeasurementUnit,
  facilityFeatures,
  isActive: true,
});

const RES_MODULES = ["mod_properties", "mod_occupants", "mod_visitors", "mod_complaints", "mod_billing", "mod_amenities", "mod_community"];
const COM_MODULES = ["mod_properties", "mod_visitors", "mod_work_orders", "mod_workplace", "mod_assets", "mod_finance", "mod_vendors"];
const HOSP_MODULES = ["mod_properties", "mod_visitors", "mod_housekeeping", "mod_work_orders", "mod_assets", "mod_procurement"];
const HC_MODULES = ["mod_properties", "mod_work_orders", "mod_housekeeping", "mod_assets", "mod_security", "mod_utilities"];
const EDU_MODULES = ["mod_properties", "mod_visitors", "mod_work_orders", "mod_housekeeping", "mod_amenities", "mod_security"];
const IND_MODULES = ["mod_properties", "mod_work_orders", "mod_assets", "mod_workforce", "mod_security", "mod_inventory", "mod_utilities"];
const WH_MODULES = ["mod_properties", "mod_inventory", "mod_assets", "mod_work_orders", "mod_workforce", "mod_security"];
const INST_MODULES = ["mod_properties", "mod_visitors", "mod_work_orders", "mod_assets", "mod_security"];

const H_HOUSE = [HierarchyLevel.PROPERTY, HierarchyLevel.BUILDING, HierarchyLevel.ROOM];
const H_APT_BLDG = [HierarchyLevel.PROPERTY, HierarchyLevel.BUILDING, HierarchyLevel.FLOOR, HierarchyLevel.UNIT];
const H_SOC = [HierarchyLevel.PROPERTY, HierarchyLevel.TOWER, HierarchyLevel.FLOOR, HierarchyLevel.UNIT, HierarchyLevel.ROOM];
const H_TWP = [HierarchyLevel.PROPERTY, HierarchyLevel.CAMPUS, HierarchyLevel.ZONE, HierarchyLevel.TOWER, HierarchyLevel.FLOOR, HierarchyLevel.UNIT];
const H_OFF = [HierarchyLevel.PROPERTY, HierarchyLevel.BUILDING, HierarchyLevel.FLOOR, HierarchyLevel.FLOOR_DEPARTMENT, HierarchyLevel.ROOM];
const H_CAMPUS = [HierarchyLevel.PROPERTY, HierarchyLevel.CAMPUS, HierarchyLevel.BUILDING, HierarchyLevel.FLOOR, HierarchyLevel.UNIT];
const H_HOTEL = [HierarchyLevel.PROPERTY, HierarchyLevel.BLOCK, HierarchyLevel.FLOOR, HierarchyLevel.SUITE];
const H_HOSP = [HierarchyLevel.PROPERTY, HierarchyLevel.CAMPUS, HierarchyLevel.BUILDING, HierarchyLevel.WING, HierarchyLevel.FLOOR, HierarchyLevel.FLOOR_DEPARTMENT, HierarchyLevel.ROOM];
const H_IND = [HierarchyLevel.PROPERTY, HierarchyLevel.SITE, HierarchyLevel.BLOCK, HierarchyLevel.ZONE, HierarchyLevel.BAY];
const H_WH = [HierarchyLevel.PROPERTY, HierarchyLevel.BUILDING, HierarchyLevel.ZONE, HierarchyLevel.AISLE, HierarchyLevel.RACK, HierarchyLevel.BIN];

export const UNIVERSAL_PROPERTY_TYPE_CATALOGUE: PropertyTypeCatalogueItem[] = [
  // A. Residential (20)
  makeType("INDEPENDENT_HOUSE", "Independent House", PropertyCategoryCode.RESIDENTIAL, "Standalone private residential house", H_HOUSE, RES_MODULES, ["PARKING", "GARDEN", "UTILITY_AREA"]),
  makeType("VILLA", "Villa", PropertyCategoryCode.RESIDENTIAL, "Luxury independent villa or estate residence", H_HOUSE, RES_MODULES, ["PARKING", "GARDEN", "SWIMMING_POOL"]),
  makeType("BUNGALOW", "Bungalow", PropertyCategoryCode.RESIDENTIAL, "Single or low-rise detached residential bungalow", H_HOUSE, RES_MODULES, ["GARDEN", "PARKING"]),
  makeType("DUPLEX", "Duplex", PropertyCategoryCode.RESIDENTIAL, "Two-level connected residential dwelling", H_APT_BLDG, RES_MODULES, ["PARKING", "TERRACE"]),
  makeType("ROW_HOUSE", "Row House", PropertyCategoryCode.RESIDENTIAL, "Attached terrace or row housing unit cluster", H_APT_BLDG, RES_MODULES, ["PARKING", "COMMON_GARDEN"]),
  makeType("TOWNHOUSE", "Townhouse", PropertyCategoryCode.RESIDENTIAL, "Multi-storey urban attached residential unit", H_APT_BLDG, RES_MODULES, ["PARKING", "TERRACE"]),
  makeType("APARTMENT", "Apartment", PropertyCategoryCode.RESIDENTIAL, "Single apartment building with stacked residential units", H_APT_BLDG, RES_MODULES, ["LIFT", "PARKING", "SECURITY_CABIN"]),
  makeType("CONDOMINIUM", "Condominium", PropertyCategoryCode.RESIDENTIAL, "Managed condominium association property", H_SOC, RES_MODULES, ["CLUBHOUSE", "GYM", "PARKING"]),
  makeType("RESIDENTIAL_BUILDING", "Residential Building", PropertyCategoryCode.RESIDENTIAL, "Multi-floor residential apartment block", H_APT_BLDG, RES_MODULES, ["LIFT", "PARKING", "PUMP_ROOM"]),
  makeType("MULTI_TOWER_COMPLEX", "Multi-Tower Apartment Complex", PropertyCategoryCode.RESIDENTIAL, "Multi-tower high-density residential estate", H_SOC, RES_MODULES, ["CLUBHOUSE", "SWIMMING_POOL", "PARKING"]),
  makeType("HOUSING_SOCIETY", "Housing Society", PropertyCategoryCode.RESIDENTIAL, "RWA / Cooperative apartment housing society", H_SOC, RES_MODULES, ["CLUBHOUSE", "COMMUNITY_HALL", "PARK", "PARKING"]),
  makeType("RESIDENTIAL_COOP_SOCIETY", "Residential Cooperative Society", PropertyCategoryCode.RESIDENTIAL, "Member-owned cooperative housing society", H_SOC, RES_MODULES, ["COMMUNITY_HALL", "PARKING"]),
  makeType("GATED_COMMUNITY", "Gated Community", PropertyCategoryCode.RESIDENTIAL, "Access-controlled villa and apartment enclave", H_TWP, RES_MODULES, ["CLUBHOUSE", "SPORTS_COURT", "SECURITY_CABIN"]),
  makeType("TOWNSHIP", "Township", PropertyCategoryCode.RESIDENTIAL, "Large integrated residential township with zones and amenities", H_TWP, [...RES_MODULES, "mod_utilities"], ["CLUBHOUSE", "GARDEN", "PLAYGROUND", "PARKING"]),
  makeType("RESIDENTIAL_PLOT", "Residential Plot", PropertyCategoryCode.RESIDENTIAL, "Plotted residential layout with infrastructure", [HierarchyLevel.PROPERTY, HierarchyLevel.ZONE, HierarchyLevel.UNIT], RES_MODULES, ["SECURITY_CABIN", "COMMON_GARDEN"]),
  makeType("STUDENT_HOUSING", "Student Housing", PropertyCategoryCode.RESIDENTIAL, "Managed student residences and shared suites", H_APT_BLDG, RES_MODULES, ["STUDY_LOUNGE", "LAUNDRY", "DINING"]),
  makeType("HOSTEL", "Hostel", PropertyCategoryCode.RESIDENTIAL, "Shared dormitory and hostel accommodation facility", H_APT_BLDG, RES_MODULES, ["DINING", "LAUNDRY", "SECURITY_CABIN"]),
  makeType("CO_LIVING", "Co-Living Property", PropertyCategoryCode.RESIDENTIAL, "Furnished flexible shared urban residences", H_APT_BLDG, RES_MODULES, ["LOUNGE", "CAFE", "GYM"]),
  makeType("SENIOR_LIVING", "Senior Living Community", PropertyCategoryCode.RESIDENTIAL, "Accessible assisted residential community for seniors", H_SOC, [...RES_MODULES, "mod_security"], ["MEDICAL_ROOM", "CLUBHOUSE", "GARDEN"]),
  makeType("SERVICED_APARTMENT", "Serviced Apartment", PropertyCategoryCode.RESIDENTIAL, "Managed extended-stay residential apartments", H_APT_BLDG, [...RES_MODULES, "mod_housekeeping"], ["RECEPTION", "GYM", "LAUNDRY"]),

  // B. Commercial (15)
  makeType("OFFICE_BUILDING", "Office Building", PropertyCategoryCode.COMMERCIAL, "Single or multi-tenant commercial office building", H_OFF, COM_MODULES, ["RECEPTION", "MEETING_ROOMS", "PARKING"]),
  makeType("CORPORATE_OFFICE", "Corporate Office", PropertyCategoryCode.COMMERCIAL, "Dedicated corporate headquarters or workplace", H_OFF, COM_MODULES, ["RECEPTION", "BOARDROOM", "CAFETERIA"]),
  makeType("BUSINESS_CENTRE", "Business Centre", PropertyCategoryCode.COMMERCIAL, "Serviced executive offices and meeting suites", H_OFF, COM_MODULES, ["RECEPTION", "BUSINESS_LOUNGE"]),
  makeType("BUSINESS_PARK", "Business Park", PropertyCategoryCode.COMMERCIAL, "Multi-building commercial business park campus", H_CAMPUS, COM_MODULES, ["FOOD_COURT", "PARKING", "AUDITORIUM"]),
  makeType("CORPORATE_CAMPUS", "Corporate Campus", PropertyCategoryCode.COMMERCIAL, "Large enterprise multi-building campus", H_CAMPUS, COM_MODULES, ["CAFETERIA", "GYM", "PARKING"]),
  makeType("COWORKING_SPACE", "Coworking Space", PropertyCategoryCode.COMMERCIAL, "Flexible desks, hot-desking and collaboration zones", H_OFF, COM_MODULES, ["MEETING_ROOMS", "PANTRY", "LOUNGE"]),
  makeType("SHARED_OFFICE", "Shared Office", PropertyCategoryCode.COMMERCIAL, "Shared floor commercial workspace suites", H_OFF, COM_MODULES, ["RECEPTION", "MEETING_ROOMS"]),
  makeType("SHOPPING_MALL", "Shopping Mall", PropertyCategoryCode.COMMERCIAL, "Multi-level retail shopping and entertainment mall", [HierarchyLevel.PROPERTY, HierarchyLevel.BUILDING, HierarchyLevel.FLOOR, HierarchyLevel.ZONE, HierarchyLevel.UNIT], COM_MODULES, ["FOOD_COURT", "PARKING", "LOADING_DOCK"]),
  makeType("RETAIL_COMPLEX", "Retail Complex", PropertyCategoryCode.COMMERCIAL, "Retail plaza with commercial outlets", H_APT_BLDG, COM_MODULES, ["PARKING", "SECURITY_CABIN"]),
  makeType("SHOPPING_CENTRE", "Shopping Centre", PropertyCategoryCode.COMMERCIAL, "Neighbourhood retail shopping centre", H_APT_BLDG, COM_MODULES, ["PARKING", "COMMON_LOBBY"]),
  makeType("RETAIL_SHOP", "Retail Shop", PropertyCategoryCode.COMMERCIAL, "Individual commercial storefront or shop", H_HOUSE, COM_MODULES, ["PARKING"]),
  makeType("SHOWROOM", "Showroom", PropertyCategoryCode.COMMERCIAL, "Display showroom and customer gallery", H_APT_BLDG, COM_MODULES, ["PARKING", "RECEPTION"]),
  makeType("COMMERCIAL_COMPLEX", "Commercial Complex", PropertyCategoryCode.COMMERCIAL, "Multi-unit commercial offices and shops", H_APT_BLDG, COM_MODULES, ["PARKING", "LIFT"]),
  makeType("IT_PARK", "IT Park", PropertyCategoryCode.COMMERCIAL, "Technology & SEZ multi-tower office campus", H_CAMPUS, [...COM_MODULES, "mod_utilities"], ["CAFETERIA", "SERVER_INFRA", "PARKING"]),
  makeType("COMMERCIAL_PLOT", "Commercial Plot", PropertyCategoryCode.COMMERCIAL, "Commercial parcel with infrastructure utilities", [HierarchyLevel.PROPERTY, HierarchyLevel.ZONE, HierarchyLevel.UNIT], COM_MODULES, ["SECURITY_CABIN"]),

  // C. Hospitality (12)
  makeType("HOTEL", "Hotel", PropertyCategoryCode.HOSPITALITY, "Full-service hotel property with guest rooms & F&B", H_HOTEL, HOSP_MODULES, ["RECEPTION", "RESTAURANT", "BANQUET", "SPA"]),
  makeType("RESORT", "Resort", PropertyCategoryCode.HOSPITALITY, "Destination leisure resort with villas and amenities", H_CAMPUS, HOSP_MODULES, ["SWIMMING_POOL", "SPA", "RESTAURANT", "GARDEN"]),
  makeType("MOTEL", "Motel", PropertyCategoryCode.HOSPITALITY, "Highway or transit motor inn property", H_HOTEL, HOSP_MODULES, ["PARKING", "RECEPTION"]),
  makeType("GUEST_HOUSE", "Guest House", PropertyCategoryCode.HOSPITALITY, "Boutique guest house or company transit house", H_APT_BLDG, HOSP_MODULES, ["DINING", "RECEPTION"]),
  makeType("BOUTIQUE_HOTEL", "Boutique Hotel", PropertyCategoryCode.HOSPITALITY, "Themed boutique hospitality property", H_HOTEL, HOSP_MODULES, ["RESTAURANT", "LOUNGE"]),
  makeType("SERVICED_RESIDENCE", "Serviced Residence", PropertyCategoryCode.HOSPITALITY, "Hotel-managed extended-stay residences", H_HOTEL, HOSP_MODULES, ["GYM", "LOUNGE", "LAUNDRY"]),
  makeType("RESTAURANT", "Restaurant", PropertyCategoryCode.HOSPITALITY, "Commercial dining and culinary venue", H_HOUSE, HOSP_MODULES, ["KITCHEN", "DINING_HALL", "PARKING"]),
  makeType("BANQUET_HALL", "Banquet Hall", PropertyCategoryCode.HOSPITALITY, "Events, weddings and banquet venue", H_APT_BLDG, HOSP_MODULES, ["BANQUET", "KITCHEN", "PARKING"]),
  makeType("CONVENTION_CENTRE", "Convention Centre", PropertyCategoryCode.HOSPITALITY, "Large conferences, expos and convention property", H_CAMPUS, HOSP_MODULES, ["AUDITORIUM", "BANQUET", "PARKING"]),
  makeType("CLUB", "Club", PropertyCategoryCode.HOSPITALITY, "Private members social and recreation club", H_CAMPUS, [...HOSP_MODULES, "mod_amenities"], ["SWIMMING_POOL", "GYM", "RESTAURANT"]),
  makeType("RECREATION_CENTRE", "Recreation Centre", PropertyCategoryCode.HOSPITALITY, "Leisure and sports recreation facility", H_APT_BLDG, HOSP_MODULES, ["SPORTS_COURT", "LOUNGE"]),
  makeType("HOLIDAY_PROPERTY", "Holiday Property", PropertyCategoryCode.HOSPITALITY, "Vacation villas or seasonal holiday estate", H_HOUSE, HOSP_MODULES, ["GARDEN", "SWIMMING_POOL"]),

  // D. Healthcare (10)
  makeType("GENERAL_HOSPITAL", "General Hospital", PropertyCategoryCode.HEALTHCARE, "Multi-department hospital with IPD and OPD", H_HOSP, HC_MODULES, ["EMERGENCY", "OT", "PHARMACY", "LAB"]),
  makeType("MULTI_SPECIALITY_HOSPITAL", "Multi-Speciality Hospital", PropertyCategoryCode.HEALTHCARE, "Tertiary care hospital with ICUs and surgical wings", H_HOSP, HC_MODULES, ["ICU", "OT", "EMERGENCY", "DIAGNOSTICS"]),
  makeType("CLINIC", "Clinic", PropertyCategoryCode.HEALTHCARE, "Outpatient consultation medical clinic", H_APT_BLDG, HC_MODULES, ["RECEPTION", "CONSULTATION_ROOMS"]),
  makeType("NURSING_HOME", "Nursing Home", PropertyCategoryCode.HEALTHCARE, "In-patient nursing & post-op care home", H_APT_BLDG, HC_MODULES, ["WARDS", "PHARMACY"]),
  makeType("DIAGNOSTIC_CENTRE", "Diagnostic Centre", PropertyCategoryCode.HEALTHCARE, "Imaging, radiology and diagnostic testing facility", H_APT_BLDG, HC_MODULES, ["DIAGNOSTICS", "RECEPTION"]),
  makeType("MEDICAL_LABORATORY", "Medical Laboratory", PropertyCategoryCode.HEALTHCARE, "Pathology & clinical testing laboratory", H_APT_BLDG, HC_MODULES, ["LAB", "COLD_ROOM"]),
  makeType("REHABILITATION_CENTRE", "Rehabilitation Centre", PropertyCategoryCode.HEALTHCARE, "Physiotherapy and recovery campus", H_HOSP, HC_MODULES, ["THERAPY_ROOMS", "GYM"]),
  makeType("MEDICAL_COLLEGE", "Medical College", PropertyCategoryCode.HEALTHCARE, "Teaching hospital and medical education campus", H_CAMPUS, [...HC_MODULES, ...EDU_MODULES], ["LECTURE_HALLS", "HOSPITAL_WING", "LAB"]),
  makeType("HEALTHCARE_CAMPUS", "Healthcare Campus", PropertyCategoryCode.HEALTHCARE, "Integrated multi-building healthcare complex", H_CAMPUS, HC_MODULES, ["EMERGENCY", "PARKING", "DIAGNOSTICS"]),
  makeType("ASSISTED_LIVING", "Assisted Living Facility", PropertyCategoryCode.HEALTHCARE, "24x7 healthcare-supported residential care facility", H_HOSP, HC_MODULES, ["MEDICAL_ROOM", "DINING", "GARDEN"]),

  // E. Educational (8)
  makeType("SCHOOL", "School", PropertyCategoryCode.EDUCATION, "Primary/secondary K-12 school campus", H_CAMPUS, EDU_MODULES, ["CLASSROOMS", "PLAYGROUND", "LAB"]),
  makeType("COLLEGE", "College", PropertyCategoryCode.EDUCATION, "Undergraduate / degree college campus", H_CAMPUS, EDU_MODULES, ["CLASSROOMS", "LIBRARY", "AUDITORIUM"]),
  makeType("UNIVERSITY", "University", PropertyCategoryCode.EDUCATION, "Multi-faculty university campus with hostels", H_TWP, EDU_MODULES, ["AUDITORIUM", "HOSTEL", "SPORTS_COMPLEX"]),
  makeType("COACHING_CENTRE", "Coaching Centre", PropertyCategoryCode.EDUCATION, "Academic test-prep and classroom facility", H_APT_BLDG, EDU_MODULES, ["CLASSROOMS", "RECEPTION"]),
  makeType("TRAINING_INSTITUTE", "Training Institute", PropertyCategoryCode.EDUCATION, "Vocational or corporate skill training institute", H_APT_BLDG, EDU_MODULES, ["TRAINING_ROOMS", "CAFETERIA"]),
  makeType("RESEARCH_CENTRE", "Research Centre", PropertyCategoryCode.EDUCATION, "Academic or scientific R&D institute", H_CAMPUS, [...EDU_MODULES, "mod_assets"], ["LAB", "CLEAN_ROOM"]),
  makeType("EDUCATIONAL_CAMPUS", "Educational Campus", PropertyCategoryCode.EDUCATION, "Multi-institution education campus", H_CAMPUS, EDU_MODULES, ["PLAYGROUND", "AUDITORIUM", "PARKING"]),
  makeType("STUDENT_HOSTEL", "Student Hostel", PropertyCategoryCode.EDUCATION, "On-campus or affiliated student hostel block", H_APT_BLDG, EDU_MODULES, ["DINING", "LAUNDRY", "SECURITY_CABIN"]),

  // F. Industrial & Manufacturing (10)
  makeType("FACTORY", "Factory", PropertyCategoryCode.INDUSTRIAL, "Manufacturing factory with shop floor & utilities", H_IND, IND_MODULES, ["PRODUCTION_FLOOR", "LOADING_DOCK", "UTILITY_AREA"], "SQM"),
  makeType("MANUFACTURING_PLANT", "Manufacturing Plant", PropertyCategoryCode.INDUSTRIAL, "Heavy or discrete manufacturing plant", H_IND, IND_MODULES, ["PRODUCTION_FLOOR", "WORKSHOP", "POWER_ROOM"], "SQM"),
  makeType("INDUSTRIAL_UNIT", "Industrial Unit", PropertyCategoryCode.INDUSTRIAL, "Individual industrial manufacturing unit", H_IND, IND_MODULES, ["WORKSHOP", "STORAGE_AREA"], "SQM"),
  makeType("INDUSTRIAL_ESTATE", "Industrial Estate", PropertyCategoryCode.INDUSTRIAL, "Multi-plot managed industrial estate", H_TWP, IND_MODULES, ["SECURITY_GATE", "COMMON_UTILITIES"], "SQM"),
  makeType("INDUSTRIAL_PARK", "Industrial Park", PropertyCategoryCode.INDUSTRIAL, "Planned industrial SEZ or manufacturing park", H_TWP, IND_MODULES, ["UTILITY_SUBSTATION", "LOADING_DOCK"], "SQM"),
  makeType("PRODUCTION_FACILITY", "Production Facility", PropertyCategoryCode.INDUSTRIAL, "Clean or assembly production facility", H_IND, IND_MODULES, ["PRODUCTION_AREA", "QUALITY_LAB"], "SQM"),
  makeType("POWER_PLANT", "Power Plant", PropertyCategoryCode.INDUSTRIAL, "Power generation and substation infrastructure site", H_IND, IND_MODULES, ["CONTROL_ROOM", "SWITCHYARD"], "SQM"),
  makeType("PROCESSING_PLANT", "Processing Plant", PropertyCategoryCode.INDUSTRIAL, "Chemical, food or material processing facility", H_IND, IND_MODULES, ["PROCESSING_LINE", "UTILITY_AREA"], "SQM"),
  makeType("WORKSHOP", "Workshop", PropertyCategoryCode.INDUSTRIAL, "Engineering fabrication or repair workshop", H_HOUSE, IND_MODULES, ["WORKSHOP", "TOOL_CRIB"], "SQM"),
  makeType("CONSTRUCTION_SITE", "Construction Site", PropertyCategoryCode.INDUSTRIAL, "Active construction or infrastructure site", [HierarchyLevel.PROPERTY, HierarchyLevel.SITE, HierarchyLevel.ZONE], IND_MODULES, ["SECURITY_CABIN", "MATERIAL_YARD"], "SQM"),

  // G. Warehouse & Logistics (10)
  makeType("WAREHOUSE", "Warehouse", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "Racked storage warehouse facility", H_WH, WH_MODULES, ["LOADING_BAY", "RACK_ZONES", "DISPATCH_AREA"], "SQM"),
  makeType("DISTRIBUTION_CENTRE", "Distribution Centre", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "Regional sortation & distribution hub", H_WH, WH_MODULES, ["DOCKS", "STAGING_AREA"], "SQM"),
  makeType("FULFILMENT_CENTRE", "Fulfilment Centre", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "High-throughput e-commerce fulfilment facility", H_WH, WH_MODULES, ["PICK_ZONES", "PACK_AREA", "DOCKS"], "SQM"),
  makeType("COLD_STORAGE", "Cold Storage", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "Temperature-controlled refrigerated storage facility", H_WH, [...WH_MODULES, "mod_utilities"], ["COLD_ROOMS", "CHILLER_PLANT", "DOCKS"], "SQM"),
  makeType("LOGISTICS_PARK", "Logistics Park", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "Multi-warehouse freight and logistics park", H_TWP, WH_MODULES, ["TRUCK_PARKING", "WEIGHBRIDGE", "DOCKS"], "SQM"),
  makeType("STORAGE_FACILITY", "Storage Facility", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "Self-storage or commercial archive facility", H_WH, WH_MODULES, ["STORAGE_BAYS", "SECURITY_CABIN"], "SQM"),
  makeType("FREIGHT_TERMINAL", "Freight Terminal", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "Cargo handling and cross-dock terminal", H_IND, WH_MODULES, ["DOCKS", "YARD"], "SQM"),
  makeType("TRANSPORT_HUB", "Transport Hub", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "Fleet depot, bus/truck terminal hub", H_IND, WH_MODULES, ["FLEET_BAYS", "WORKSHOP"], "SQM"),
  makeType("CONTAINER_YARD", "Container Yard", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "ICD / container stacking & inspection yard", [HierarchyLevel.PROPERTY, HierarchyLevel.ZONE, HierarchyLevel.BAY], WH_MODULES, ["CRANE_YARD", "GATE_HOUSE"], "SQM"),
  makeType("INDUSTRIAL_STORAGE_COMPLEX", "Industrial Storage Complex", PropertyCategoryCode.WAREHOUSE_LOGISTICS, "Bulk industrial materials & hazmat storage complex", H_WH, WH_MODULES, ["FIRE_PUMP_HOUSE", "DOCKS"], "SQM"),

  // H. Institutional & Government (10)
  makeType("GOVERNMENT_OFFICE", "Government Office", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Public sector administrative office complex", H_OFF, INST_MODULES, ["RECEPTION", "AUDITORIUM", "SECURITY_GATE"]),
  makeType("PUBLIC_SERVICE_BUILDING", "Public Service Building", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Citizen service centre or civic office", H_APT_BLDG, INST_MODULES, ["WAITING_HALL", "PARKING"]),
  makeType("MUNICIPAL_FACILITY", "Municipal Facility", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Municipal corporation utility or service facility", H_IND, INST_MODULES, ["YARD", "OFFICE_BLOCK"]),
  makeType("POLICE_FACILITY", "Police Facility", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Law enforcement station or headquarters", H_APT_BLDG, INST_MODULES, ["SECURITY_GATE", "ARMOURY_VAULT"]),
  makeType("FIRE_STATION", "Fire Station", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Fire & rescue station with appliance bays", H_IND, INST_MODULES, ["APPLIANCE_BAYS", "CONTROL_ROOM"]),
  makeType("DEFENCE_FACILITY", "Defence Facility", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Controlled defence installation (strict access controls)", H_CAMPUS, INST_MODULES, ["RESTRICTED_PERIMETER", "SECURITY_GATE"]),
  makeType("COURT_BUILDING", "Court Building", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Judicial courthouse and chamber complex", H_OFF, INST_MODULES, ["COURTROOMS", "CHAMBERS", "SECURITY_GATE"]),
  makeType("RELIGIOUS_CULTURAL_INSTITUTION", "Religious / Cultural Institution", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Temple, church, mosque, cultural or heritage centre", H_CAMPUS, INST_MODULES, ["MAIN_HALL", "COURTYARD", "PARKING"]),
  makeType("PUBLIC_COMMUNITY_CENTRE", "Public Community Centre", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Civic auditorium and community hall complex", H_APT_BLDG, [...INST_MODULES, "mod_amenities"], ["COMMUNITY_HALL", "PARKING"]),
  makeType("INSTITUTIONAL_CAMPUS", "Institutional Campus", PropertyCategoryCode.INSTITUTIONAL_GOVT, "Integrated government or trust campus", H_CAMPUS, INST_MODULES, ["PARKING", "SECURITY_GATE"]),

  // I. Specialised & Mixed-Use / IFM (15)
  makeType("SPORTS_STADIUM", "Sports Stadium", PropertyCategoryCode.SPECIALISED, "Large spectator stadium & pitch complex", H_CAMPUS, [...INST_MODULES, "mod_amenities"], ["STANDS", "ARENA", "PARKING"]),
  makeType("SPORTS_COMPLEX", "Sports Complex", PropertyCategoryCode.SPECIALISED, "Multi-sport indoor & outdoor arena complex", H_CAMPUS, [...INST_MODULES, "mod_amenities"], ["COURTS", "POOL", "GYM"]),
  makeType("GYMNASIUM", "Gymnasium", PropertyCategoryCode.SPECIALISED, "Fitness studio & athletics gymnasium", H_HOUSE, COM_MODULES, ["WORKOUT_FLOOR", "LOCKERS"]),
  makeType("SWIMMING_FACILITY", "Swimming Facility", PropertyCategoryCode.SPECIALISED, "Aquatic centre and pool complex", H_HOUSE, COM_MODULES, ["POOL", "PLANT_ROOM"]),
  makeType("ENTERTAINMENT_CENTRE", "Entertainment Centre", PropertyCategoryCode.SPECIALISED, "Multiplex, arcade or theme venue", H_APT_BLDG, COM_MODULES, ["AUDITORIUMS", "FOOD_COURT"]),
  makeType("EXHIBITION_CENTRE", "Exhibition Centre", PropertyCategoryCode.SPECIALISED, "Trade expo & fairground halls", H_CAMPUS, COM_MODULES, ["EXPO_HALLS", "LOADING_DOCK"]),
  makeType("FILM_STUDIO", "Film Studio", PropertyCategoryCode.SPECIALISED, "Production sound stages & media backlot", H_CAMPUS, IND_MODULES, ["SOUND_STAGES", "POWER_ROOM"]),
  makeType("DATA_CENTRE", "Data Centre", PropertyCategoryCode.SPECIALISED, "High-availability server & colocation facility", H_IND, [...IND_MODULES, "mod_utilities"], ["WHITE_SPACE", "UPS_ROOM", "CHILLER_PLANT", "MANTRA_SECURITY"], "SQM"),
  makeType("RESEARCH_LABORATORY", "Research Laboratory", PropertyCategoryCode.SPECIALISED, "Scientific, biotech or industrial R&D laboratory", H_APT_BLDG, HC_MODULES, ["CLEAN_ROOM", "LAB", "UTILITY_AREA"], "SQM"),
  makeType("UTILITY_FACILITY", "Utility Facility", PropertyCategoryCode.SPECIALISED, "STP, WTP, HVAC plant or power substation", H_IND, IND_MODULES, ["PUMP_ROOM", "TRANSFORMER_YARD"], "SQM"),
  makeType("TRANSPORT_INFRASTRUCTURE", "Transport Infrastructure", PropertyCategoryCode.SPECIALISED, "Metro station, airport terminal or transit concourse", H_CAMPUS, INST_MODULES, ["CONCOURSE", "PLANT_ROOM"], "SQM"),
  makeType("INFRASTRUCTURE_PROJECT", "Infrastructure Project", PropertyCategoryCode.SPECIALISED, "Bridge, highway toll plaza or utility corridor site", [HierarchyLevel.PROPERTY, HierarchyLevel.SITE, HierarchyLevel.ZONE], IND_MODULES, ["CONTROL_ROOM", "FIELD_CAMP"], "SQM"),
  makeType("OTHER_SPECIALISED", "Other Specialised Property", PropertyCategoryCode.SPECIALISED, "Custom specialised operational site", H_APT_BLDG, COM_MODULES, ["UTILITY_AREA"]),
  makeType("MIXED_USE_DEVELOPMENT", "Mixed-Use Development", PropertyCategoryCode.MIXED_USE, "Combined residential towers, retail podium, office floors & hotel", [HierarchyLevel.PROPERTY, HierarchyLevel.CAMPUS, HierarchyLevel.ZONE, HierarchyLevel.TOWER, HierarchyLevel.FLOOR, HierarchyLevel.UNIT], [...RES_MODULES, ...COM_MODULES], ["PARKING", "CLUBHOUSE", "RECEPTION", "LOADING_DOCK"]),
  makeType("IFM_CLIENT_FACILITY", "IFM Managed Client Site", PropertyCategoryCode.IFM_SITE, "Contract-operated facility management customer property", [HierarchyLevel.CLIENT, HierarchyLevel.PROPERTY, HierarchyLevel.SITE, HierarchyLevel.BUILDING, HierarchyLevel.FLOOR, HierarchyLevel.UNIT], [...COM_MODULES, ...IND_MODULES], ["SECURITY_CABIN", "UTILITY_AREA"]),
];

export const UNIVERSAL_SPACE_TYPE_CATALOGUE: SpaceTypeDefinition[] = [
  // Residential
  { code: "APARTMENT", name: "Apartment", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "FLAT", name: "Flat", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "VILLA", name: "Villa", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "HOUSE", name: "House", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "BEDROOM", name: "Bedroom", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "LIVING_ROOM", name: "Living Room", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "KITCHEN", name: "Kitchen", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "BATHROOM", name: "Bathroom", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "BALCONY", name: "Balcony", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "TERRACE", name: "Terrace", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "STORE_ROOM", name: "Store Room", category: SpaceCategoryCode.RESIDENTIAL, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  // Office
  { code: "PRIVATE_OFFICE", name: "Private Office", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "OPEN_WORKSPACE", name: "Open Workspace", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "DESK", name: "Desk", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "MEETING_ROOM", name: "Meeting Room", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "BOARDROOM", name: "Boardroom", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "CONFERENCE_ROOM", name: "Conference Room", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "RECEPTION", name: "Reception", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "PANTRY", name: "Pantry", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "SERVER_ROOM", name: "Server Room", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "TRAINING_ROOM", name: "Training Room", category: SpaceCategoryCode.OFFICE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  // Hospitality
  { code: "GUEST_ROOM", name: "Guest Room", category: SpaceCategoryCode.HOSPITALITY, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "SUITE", name: "Suite", category: SpaceCategoryCode.HOSPITALITY, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "RESTAURANT", name: "Restaurant", category: SpaceCategoryCode.HOSPITALITY, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "COMMERCIAL_KITCHEN", name: "Commercial Kitchen", category: SpaceCategoryCode.HOSPITALITY, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "BANQUET_AREA", name: "Banquet Area", category: SpaceCategoryCode.HOSPITALITY, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "CONFERENCE_HALL", name: "Conference Hall", category: SpaceCategoryCode.HOSPITALITY, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "RECREATION_AREA", name: "Recreation Area", category: SpaceCategoryCode.HOSPITALITY, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  // Healthcare
  { code: "PATIENT_ROOM", name: "Patient Room", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "ICU", name: "ICU", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "OPERATION_THEATRE", name: "Operation Theatre", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "CONSULTATION_ROOM", name: "Consultation Room", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "EMERGENCY_AREA", name: "Emergency Area", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "LABORATORY", name: "Laboratory", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "PHARMACY", name: "Pharmacy", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "WARD", name: "Ward", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "DIAGNOSTIC_ROOM", name: "Diagnostic Room", category: SpaceCategoryCode.HEALTHCARE, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  // Industrial
  { code: "PRODUCTION_AREA", name: "Production Area", category: SpaceCategoryCode.INDUSTRIAL, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "WORKSHOP", name: "Workshop", category: SpaceCategoryCode.INDUSTRIAL, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "MACHINE_ROOM", name: "Machine Room", category: SpaceCategoryCode.INDUSTRIAL, defaultMeasurementUnit: "SQM", supportsCapacity: false },
  { code: "CONTROL_ROOM", name: "Control Room", category: SpaceCategoryCode.INDUSTRIAL, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "UTILITY_AREA", name: "Utility Area", category: SpaceCategoryCode.INDUSTRIAL, defaultMeasurementUnit: "SQM", supportsCapacity: false },
  { code: "LOADING_DOCK", name: "Loading Dock", category: SpaceCategoryCode.INDUSTRIAL, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "STORAGE_AREA", name: "Storage Area", category: SpaceCategoryCode.INDUSTRIAL, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "MAINTENANCE_ROOM", name: "Maintenance Room", category: SpaceCategoryCode.INDUSTRIAL, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  // Warehouse
  { code: "WAREHOUSE_ZONE", name: "Zone", category: SpaceCategoryCode.WAREHOUSE, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "AISLE", name: "Aisle", category: SpaceCategoryCode.WAREHOUSE, defaultMeasurementUnit: "SQM", supportsCapacity: false },
  { code: "RACK", name: "Rack", category: SpaceCategoryCode.WAREHOUSE, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "SHELF", name: "Shelf", category: SpaceCategoryCode.WAREHOUSE, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "BIN", name: "Bin", category: SpaceCategoryCode.WAREHOUSE, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "LOADING_BAY", name: "Loading Bay", category: SpaceCategoryCode.WAREHOUSE, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "COLD_ROOM", name: "Cold Room", category: SpaceCategoryCode.WAREHOUSE, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  { code: "DISPATCH_AREA", name: "Dispatch Area", category: SpaceCategoryCode.WAREHOUSE, defaultMeasurementUnit: "SQM", supportsCapacity: true },
  // Common & Shared
  { code: "LOBBY", name: "Lobby", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "CORRIDOR", name: "Corridor", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "LIFT_LOBBY", name: "Lift Lobby", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "STAIRCASE", name: "Staircase", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "PARKING_AREA", name: "Parking Area", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "GARDEN", name: "Garden", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "CLUBHOUSE", name: "Clubhouse", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "SWIMMING_POOL", name: "Swimming Pool", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "PLAYGROUND", name: "Playground", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "UTILITY_ROOM", name: "Utility Room", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
  { code: "COMMON_TERRACE", name: "Common Terrace", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "SECURITY_CABIN", name: "Security Cabin", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: true },
  { code: "PUMP_ROOM", name: "Pump Room", category: SpaceCategoryCode.COMMON_SHARED, defaultMeasurementUnit: "SQFT", supportsCapacity: false },
];
