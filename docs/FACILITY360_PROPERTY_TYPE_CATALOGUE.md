# FACILITY360 — Property Type Catalogue

**Version:** 1.0  
**Date:** 2026-12-15  
**Source:** `packages/shared-types/src/property-catalogue.ts` → `UNIVERSAL_PROPERTY_TYPE_CATALOGUE` (110 types)  
**Database:** `property_type_definitions` (seeded, `tenant_id = NULL`)

---

## A. Residential (20 Types)

| Code | Name | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|
| INDEPENDENT_HOUSE | Independent House | PROPERTY → BUILDING → ROOM | SQFT | occupants, visitors, complaints, billing, amenities, community |
| VILLA | Villa | PROPERTY → BUILDING → ROOM | SQFT | occupants, visitors, complaints, billing, amenities, community |
| BUNGALOW | Bungalow | PROPERTY → BUILDING → ROOM | SQFT | occupants, visitors, complaints, billing, amenities, community |
| DUPLEX | Duplex | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, billing, amenities, community |
| ROW_HOUSE | Row House | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, billing, amenities, community |
| TOWNHOUSE | Townhouse | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, billing, amenities, community |
| APARTMENT | Apartment | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, billing, amenities, community |
| CONDOMINIUM | Condominium | PROPERTY → TOWER → FLOOR → UNIT → ROOM | SQFT | occupants, visitors, complaints, billing, amenities, community |
| RESIDENTIAL_BUILDING | Residential Building | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, billing, amenities, community |
| MULTI_TOWER_COMPLEX | Multi-Tower Apartment Complex | PROPERTY → TOWER → FLOOR → UNIT → ROOM | SQFT | occupants, visitors, complaints, billing, amenities, community |
| HOUSING_SOCIETY | Housing Society | PROPERTY → TOWER → FLOOR → UNIT → ROOM | SQFT | occupants, visitors, complaints, billing, amenities, community |
| RESIDENTIAL_COOP_SOCIETY | Residential Cooperative Society | PROPERTY → TOWER → FLOOR → UNIT → ROOM | SQFT | occupants, visitors, complaints, billing, amenities, community |
| GATED_COMMUNITY | Gated Community | PROPERTY → CAMPUS → ZONE → TOWER → FLOOR → UNIT | SQFT | occupants, visitors, complaints, billing, amenities, community, utilities |
| TOWNSHIP | Township | PROPERTY → CAMPUS → ZONE → TOWER → FLOOR → UNIT | SQFT | occupants, visitors, complaints, billing, amenities, community, utilities |
| RESIDENTIAL_PLOT | Residential Plot | PROPERTY → ZONE → UNIT | SQFT | visitors, complaints, community |
| STUDENT_HOUSING | Student Housing | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, amenities, community |
| HOSTEL | Hostel | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, amenities, community |
| CO_LIVING | Co-Living Property | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, amenities, community |
| SENIOR_LIVING | Senior Living Community | PROPERTY → TOWER → FLOOR → UNIT → ROOM | SQFT | occupants, visitors, complaints, amenities, community, security |
| SERVICED_APARTMENT | Serviced Apartment | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | occupants, visitors, complaints, housekeeping, amenities, community |

**Common Residential Facilities:** PARKING, GARDEN, CLUBHOUSE, GYM, SWIMMING_POOL, SECURITY_CABIN, COMMUNITY_HALL, PARK, PLAYGROUND, TERRACE, STUDY_LOUNGE, LAUNDRY, DINING, MEDICAL_ROOM, RECEPTION

---

## B. Commercial (15 Types)

| Code | Name | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|
| OFFICE_BUILDING | Office Building | PROPERTY → BUILDING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| CORPORATE_OFFICE | Corporate Office | PROPERTY → BUILDING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| BUSINESS_CENTRE | Business Centre | PROPERTY → BUILDING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| BUSINESS_PARK | Business Park | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| CORPORATE_CAMPUS | Corporate Campus | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| COWORKING_SPACE | Coworking Space | PROPERTY → BUILDING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| SHARED_OFFICE | Shared Office | PROPERTY → BUILDING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| SHOPPING_MALL | Shopping Mall | PROPERTY → BUILDING → FLOOR → ZONE → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| RETAIL_COMPLEX | Retail Complex | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| SHOPPING_CENTRE | Shopping Centre | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| RETAIL_SHOP | Retail Shop | PROPERTY → BUILDING → ROOM | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| SHOWROOM | Showroom | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| COMMERCIAL_COMPLEX | Commercial Complex | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors |
| IT_PARK | IT Park | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors, utilities |
| COMMERCIAL_PLOT | Commercial Plot | PROPERTY → ZONE → UNIT | SQFT | visitors, work_orders, workplace, assets, finance, vendors |

**Common Commercial Facilities:** RECEPTION, MEETING_ROOMS, BOARDROOM, CAFETERIA, BUSINESS_LOUNGE, FOOD_COURT, PARKING, LOADING_DOCK, AUDITORIUM, SERVER_INFRA, SECURITY_CABIN, COMMON_LOBBY, LIFT

---

## C. Hospitality (12 Types)

| Code | Name | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|
| HOTEL | Hotel | PROPERTY → BLOCK → FLOOR → SUITE | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| RESORT | Resort | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| MOTEL | Motel | PROPERTY → BLOCK → FLOOR → SUITE | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| GUEST_HOUSE | Guest House | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| BOUTIQUE_HOTEL | Boutique Hotel | PROPERTY → BLOCK → FLOOR → SUITE | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| SERVICED_RESIDENCE | Serviced Residence | PROPERTY → BLOCK → FLOOR → SUITE | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| RESTAURANT | Restaurant | PROPERTY → BUILDING → ROOM | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| BANQUET_HALL | Banquet Hall | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| CONVENTION_CENTRE | Convention Centre | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| CLUB | Club | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, housekeeping, work_orders, assets, procurement, amenities |
| RECREATION_CENTRE | Recreation Centre | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, housekeeping, work_orders, assets, procurement |
| HOLIDAY_PROPERTY | Holiday Property | PROPERTY → BUILDING → ROOM | SQFT | visitors, housekeeping, work_orders, assets, procurement |

**Common Hospitality Facilities:** RECEPTION, RESTAURANT, BANQUET, SPA, SWIMMING_POOL, GYM, GARDEN, DINING_HALL, KITCHEN, LOUNGE, AUDITORIUM, PARKING

---

## D. Healthcare (10 Types)

| Code | Name | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|
| GENERAL_HOSPITAL | General Hospital | PROPERTY → CAMPUS → BUILDING → WING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | work_orders, housekeeping, assets, security, utilities |
| MULTI_SPECIALITY_HOSPITAL | Multi-Speciality Hospital | PROPERTY → CAMPUS → BUILDING → WING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | work_orders, housekeeping, assets, security, utilities |
| CLINIC | Clinic | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | work_orders, housekeeping, assets, security, utilities |
| NURSING_HOME | Nursing Home | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | work_orders, housekeeping, assets, security, utilities |
| DIAGNOSTIC_CENTRE | Diagnostic Centre | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | work_orders, housekeeping, assets, security, utilities |
| MEDICAL_LABORATORY | Medical Laboratory | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | work_orders, housekeeping, assets, security, utilities |
| REHABILITATION_CENTRE | Rehabilitation Centre | PROPERTY → CAMPUS → BUILDING → WING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | work_orders, housekeeping, assets, security, utilities |
| MEDICAL_COLLEGE | Medical College | PROPERTY → CAMPUS → BUILDING → WING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | work_orders, housekeeping, assets, security, utilities |
| HEALTHCARE_CAMPUS | Healthcare Campus | PROPERTY → CAMPUS → BUILDING → WING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | work_orders, housekeeping, assets, security, utilities |
| ASSISTED_LIVING | Assisted Living Facility | PROPERTY → CAMPUS → BUILDING → WING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | work_orders, housekeeping, assets, security, utilities |

**Common Healthcare Facilities:** EMERGENCY, OT, ICU, PHARMACY, LAB, DIAGNOSTICS, WARDS, CONSULTATION_ROOMS, THERAPY_ROOMS, GYM, MEDICAL_ROOM, DINING, GARDEN, LECTURE_HALLS, HOSPITAL_WING, PARKING

---

## E. Educational (8 Types)

| Code | Name | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|
| SCHOOL | School | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, housekeeping, amenities, security |
| COLLEGE | College | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, housekeeping, amenities, security |
| UNIVERSITY | University | PROPERTY → CAMPUS → ZONE → TOWER → FLOOR → UNIT | SQFT | visitors, work_orders, housekeeping, amenities, security |
| COACHING_CENTRE | Coaching Centre | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, housekeeping, amenities, security |
| TRAINING_INSTITUTE | Training Institute | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, housekeeping, amenities, security |
| RESEARCH_CENTRE | Research Centre | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, housekeeping, amenities, security, assets |
| EDUCATIONAL_CAMPUS | Educational Campus | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, housekeeping, amenities, security |
| STUDENT_HOSTEL | Student Hostel | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, housekeeping, amenities, security |

**Common Educational Facilities:** CLASSROOMS, LIBRARY, AUDITORIUM, PLAYGROUND, LAB, HOSTEL, SPORTS_COMPLEX, CAFETERIA, TRAINING_ROOMS, CLEAN_ROOM, PARKING, SECURITY_CABIN

---

## F. Industrial & Manufacturing (10 Types)

| Code | Name | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|
| FACTORY | Factory | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | work_orders, assets, workforce, security, inventory, utilities |
| MANUFACTURING_PLANT | Manufacturing Plant | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | work_orders, assets, workforce, security, inventory, utilities |
| INDUSTRIAL_UNIT | Industrial Unit | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | work_orders, assets, workforce, security, inventory, utilities |
| INDUSTRIAL_ESTATE | Industrial Estate | PROPERTY → CAMPUS → ZONE → TOWER → FLOOR → UNIT | SQM | work_orders, assets, workforce, security, inventory, utilities |
| INDUSTRIAL_PARK | Industrial Park | PROPERTY → CAMPUS → ZONE → TOWER → FLOOR → UNIT | SQM | work_orders, assets, workforce, security, inventory, utilities |
| PRODUCTION_FACILITY | Production Facility | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | work_orders, assets, workforce, security, inventory, utilities |
| POWER_PLANT | Power Plant | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | work_orders, assets, workforce, security, inventory, utilities |
| PROCESSING_PLANT | Processing Plant | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | work_orders, assets, workforce, security, inventory, utilities |
| WORKSHOP | Workshop | PROPERTY → BUILDING → ROOM | SQM | work_orders, assets, workforce, security, inventory, utilities |
| CONSTRUCTION_SITE | Construction Site | PROPERTY → SITE → ZONE | SQM | work_orders, assets, workforce, security, inventory, utilities |

**Common Industrial Facilities:** PRODUCTION_FLOOR, LOADING_DOCK, UTILITY_AREA, WORKSHOP, POWER_ROOM, QUALITY_LAB, CONTROL_ROOM, SWITCHYARD, PROCESSING_LINE, TOOL_CRIB, MATERIAL_YARD, SECURITY_CABIN, SECURITY_GATE, COMMON_UTILITIES, UTILITY_SUBSTATION

---

## G. Warehouse & Logistics (10 Types)

| Code | Name | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|
| WAREHOUSE | Warehouse | PROPERTY → BUILDING → ZONE → AISLE → RACK → BIN | SQM | inventory, assets, work_orders, workforce, security |
| DISTRIBUTION_CENTRE | Distribution Centre | PROPERTY → BUILDING → ZONE → AISLE → RACK → BIN | SQM | inventory, assets, work_orders, workforce, security |
| FULFILMENT_CENTRE | Fulfilment Centre | PROPERTY → BUILDING → ZONE → AISLE → RACK → BIN | SQM | inventory, assets, work_orders, workforce, security |
| COLD_STORAGE | Cold Storage | PROPERTY → BUILDING → ZONE → AISLE → RACK → BIN | SQM | inventory, assets, work_orders, workforce, security, utilities |
| LOGISTICS_PARK | Logistics Park | PROPERTY → CAMPUS → ZONE → TOWER → FLOOR → UNIT | SQM | inventory, assets, work_orders, workforce, security |
| STORAGE_FACILITY | Storage Facility | PROPERTY → BUILDING → ZONE → AISLE → RACK → BIN | SQM | inventory, assets, work_orders, workforce, security |
| FREIGHT_TERMINAL | Freight Terminal | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | inventory, assets, work_orders, workforce, security |
| TRANSPORT_HUB | Transport Hub | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | inventory, assets, work_orders, workforce, security |
| CONTAINER_YARD | Container Yard | PROPERTY → ZONE → BAY | SQM | inventory, assets, work_orders, workforce, security |
| INDUSTRIAL_STORAGE_COMPLEX | Industrial Storage Complex | PROPERTY → BUILDING → ZONE → AISLE → RACK → BIN | SQM | inventory, assets, work_orders, workforce, security |

**Common Warehouse Facilities:** LOADING_BAY, RACK_ZONES, DISPATCH_AREA, DOCKS, STAGING_AREA, PICK_ZONES, PACK_AREA, COLD_ROOMS, CHILLER_PLANT, TRUCK_PARKING, WEIGHBRIDGE, STORAGE_BAYS, SECURITY_CABIN, CRANE_YARD, GATE_HOUSE, FIRE_PUMP_HOUSE

---

## H. Institutional & Government (10 Types)

| Code | Name | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|
| GOVERNMENT_OFFICE | Government Office | PROPERTY → BUILDING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | visitors, work_orders, assets, security |
| PUBLIC_SERVICE_BUILDING | Public Service Building | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, assets, security |
| MUNICIPAL_FACILITY | Municipal Facility | PROPERTY → SITE → BLOCK → ZONE → BAY | SQFT | visitors, work_orders, assets, security |
| POLICE_FACILITY | Police Facility | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, assets, security |
| FIRE_STATION | Fire Station | PROPERTY → SITE → BLOCK → ZONE → BAY | SQFT | visitors, work_orders, assets, security |
| DEFENCE_FACILITY | Defence Facility | PROPERTY → CAMPUS → BUILDING → WING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | visitors, work_orders, assets, security |
| COURT_BUILDING | Court Building | PROPERTY → BUILDING → FLOOR → FLOOR_DEPARTMENT → ROOM | SQFT | visitors, work_orders, assets, security |
| RELIGIOUS_CULTURAL_INSTITUTION | Religious / Cultural Institution | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, assets, security |
| PUBLIC_COMMUNITY_CENTRE | Public Community Centre | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, assets, security, amenities |
| INSTITUTIONAL_CAMPUS | Institutional Campus | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, assets, security |

**Common Institutional Facilities:** RECEPTION, AUDITORIUM, SECURITY_GATE, WAITING_HALL, PARKING, YARD, OFFICE_BLOCK, ARMOURY_VAULT, APPLIANCE_BAYS, CONTROL_ROOM, COURTROOMS, CHAMBERS, MAIN_HALL, COURTYARD, COMMUNITY_HALL, RESTRICTED_PERIMETER

---

## I. Specialised & Mixed-Use / IFM (15 Types)

| Code | Name | Category | Suggested Hierarchy | Default Unit | Key Modules |
|---|---|---|---|---|---|
| SPORTS_STADIUM | Sports Stadium | SPECIALISED | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | amenities, visitors, work_orders, assets, security |
| SPORTS_COMPLEX | Sports Complex | SPECIALISED | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | amenities, visitors, work_orders, assets, security |
| GYMNASIUM | Gymnasium | SPECIALISED | PROPERTY → BUILDING → ROOM | SQFT | visitors, work_orders, assets, procurement |
| SWIMMING_FACILITY | Swimming Facility | SPECIALISED | PROPERTY → BUILDING → ROOM | SQFT | visitors, work_orders, assets, procurement |
| ENTERTAINMENT_CENTRE | Entertainment Centre | SPECIALISED | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, assets, procurement |
| EXHIBITION_CENTRE | Exhibition Centre | SPECIALISED | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, assets, procurement |
| FILM_STUDIO | Film Studio | SPECIALISED | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQM | work_orders, assets, workforce, security, inventory, utilities |
| DATA_CENTRE | Data Centre | SPECIALISED | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | work_orders, assets, workforce, security, inventory, utilities |
| RESEARCH_LABORATORY | Research Laboratory | SPECIALISED | PROPERTY → BUILDING → FLOOR → UNIT | SQM | work_orders, assets, workforce, security, inventory, utilities |
| UTILITY_FACILITY | Utility Facility | SPECIALISED | PROPERTY → SITE → BLOCK → ZONE → BAY | SQM | work_orders, assets, workforce, security, inventory, utilities |
| TRANSPORT_INFRASTRUCTURE | Transport Infrastructure | SPECIALISED | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT | SQM | work_orders, assets, workforce, security, inventory, utilities |
| INFRASTRUCTURE_PROJECT | Infrastructure Project | SPECIALISED | PROPERTY → SITE → ZONE | SQM | work_orders, assets, workforce, security, inventory, utilities |
| OTHER_SPECIALISED | Other Specialised Property | SPECIALISED | PROPERTY → BUILDING → FLOOR → UNIT | SQFT | visitors, work_orders, assets, procurement |
| MIXED_USE_DEVELOPMENT | Mixed-Use Development | MIXED_USE | PROPERTY → CAMPUS → ZONE → TOWER → FLOOR → UNIT | SQFT | occupants, workplace, visitors, billing, finance |
| IFM_CLIENT_FACILITY | IFM Managed Client Site | IFM_SITE | CLIENT → PROPERTY → SITE → BUILDING → FLOOR → UNIT | SQFT | work_orders, housekeeping, assets, security, visitors |

**Common Specialised Facilities:** STANDS, ARENA, COURTS, POOL, GYM, WORKOUT_FLOOR, LOCKERS, PLANT_ROOM, AUDITORIUMS, FOOD_COURT, EXPO_HALLS, LOADING_DOCK, SOUND_STAGES, POWER_ROOM, WHITE_SPACE, UPS_ROOM, CHILLER_PLANT, MANTRA_SECURITY, CLEAN_ROOM, LAB, UTILITY_AREA, PUMP_ROOM, TRANSFORMER_YARD, CONCOURSE, CONTROL_ROOM, FIELD_CAMP, PARKING, CLUBHOUSE, RECEPTION, SECURITY_CABIN

---

## J. Space Type Catalogue (74 Types)

### Residential (12)
APARTMENT, FLAT, VILLA, HOUSE, BEDROOM, LIVING_ROOM, KITCHEN, BATHROOM, BALCONY, TERRACE, STORE_ROOM

### Office (11)
PRIVATE_OFFICE, OPEN_WORKSPACE, DESK, MEETING_ROOM, BOARDROOM, CONFERENCE_ROOM, RECEPTION, PANTRY, SERVER_ROOM, TRAINING_ROOM

### Hospitality (7)
GUEST_ROOM, SUITE, RESTAURANT, COMMERCIAL_KITCHEN, BANQUET_AREA, CONFERENCE_HALL, RECREATION_AREA

### Healthcare (10)
PATIENT_ROOM, ICU, OPERATION_THEATRE, CONSULTATION_ROOM, EMERGENCY_AREA, LABORATORY, PHARMACY, WARD, DIAGNOSTIC_ROOM

### Industrial (8)
PRODUCTION_AREA, WORKSHOP, MACHINE_ROOM, CONTROL_ROOM, UTILITY_AREA, LOADING_DOCK, STORAGE_AREA, MAINTENANCE_ROOM

### Warehouse (8)
WAREHOUSE_ZONE, AISLE, RACK, SHELF, BIN, LOADING_BAY, COLD_ROOM, DISPATCH_AREA

### Common & Shared (18)
LOBBY, CORRIDOR, LIFT_LOBBY, STAIRCASE, PARKING_AREA, GARDEN, CLUBHOUSE, SWIMMING_POOL, PLAYGROUND, UTILITY_ROOM, COMMON_TERRACE, SECURITY_CABIN, PUMP_ROOM

---

## K. Extensibility

Organisations can create **custom property types** via `POST /properties/universal/types` (creates `PropertyTypeDefinition` with `tenant_id = current_org`, `is_system = false`).

Custom types appear in the organisation's type selector alongside system types.

---

*Generated from `UNIVERSAL_PROPERTY_TYPE_CATALOGUE` and `UNIVERSAL_SPACE_TYPE_CATALOGUE` in `@facility360/shared-types`.*