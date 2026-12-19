import path from "path";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { GlobalExceptionFilter } from "./common/http-exception.filter";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { TenantPermissionGuard } from "./common/guards/tenant-permission.guard";
import { PrismaService } from "./common/prisma.service";
import { RealtimePublisher } from "./common/realtime.publisher";
import { HealthController } from "./health.controller";
import { AmenitiesController } from "./modules/amenities/amenities.controller";
import { AmenitiesService } from "./modules/amenities/amenities.service";
import { AssetsController } from "./modules/assets/assets.controller";
import { AssetsService } from "./modules/assets/assets.service";
import { AssetsExtendedService } from "./modules/assets/assets-extended.service";
import { AuditService } from "./modules/audit/audit.service";
import { AuthController } from "./modules/auth/auth.controller";
import { AuthNotificationsService } from "./modules/auth/auth-notifications.service";
import { AuthService } from "./modules/auth/auth.service";
import { AuthorizationService } from "./modules/auth/authorization.service";
import { SessionSecurityService } from "./modules/auth/session-security.service";
import { TokenVerificationService } from "./modules/auth/token-verification.service";
import { CommunityController } from "./modules/community/community.controller";
import { CommunityService } from "./modules/community/community.service";
import { CommunityOperationsController } from "./modules/community/community-operations.controller";
import { CommunityOperationsService } from "./modules/community/community-operations.service";
import { ComplaintsController } from "./modules/complaints/complaints.controller";
import { ComplaintsService } from "./modules/complaints/complaints.service";
import { TicketsController } from "./modules/tickets/tickets.controller";
import { TicketsService } from "./modules/tickets/tickets.service";
import { HelpdeskConfigController } from "./modules/tickets/helpdesk-config.controller";
import { HelpdeskConfigService } from "./modules/tickets/helpdesk-config.service";
import { KnowledgeCsatController } from "./modules/tickets/knowledge-csat.controller";
import { KnowledgeCsatService } from "./modules/tickets/knowledge-csat.service";
import { HousekeepingController } from "./modules/housekeeping/housekeeping.controller";
import { HousekeepingService } from "./modules/housekeeping/housekeeping.service";
import { OccupancyLifecycleController } from "./modules/occupancy/occupancy-lifecycle.controller";
import { OccupancyLifecycleService } from "./modules/occupancy/occupancy-lifecycle.service";
import { OccupancyExtendedService } from "./modules/occupancy/occupancy-extended.service";
import { OccupantsController } from "./modules/occupants/occupants.controller";
import { OccupantsService } from "./modules/occupants/occupants.service";
import { OperationsSecurityController } from "./modules/operations-security/operations-security.controller";
import { OperationsSecurityService } from "./modules/operations-security/operations-security.service";
import { OrganisationsController } from "./modules/organisations/organisations.controller";
import { OrganisationsService } from "./modules/organisations/organisations.service";
import { RbacController } from "./modules/organisations/rbac.controller";
import { RbacService } from "./modules/organisations/rbac.service";
import { TenantDomainService } from "./modules/organisations/tenant-domain.service";
import { PlatformController } from "./modules/platform/platform.controller";
import { PlatformService } from "./modules/platform/platform.service";
import { PlatformGovernanceController } from "./modules/platform/platform-governance.controller";
import { PlatformGovernanceService } from "./modules/platform/platform-governance.service";
import { TenantSaasController } from "./modules/platform/tenant-saas.controller";
import { PropertiesController } from "./modules/properties/properties.controller";
import { PropertiesService } from "./modules/properties/properties.service";
import { PropertyUniversalController } from "./modules/properties/property-universal.controller";
import { PropertyUniversalService } from "./modules/properties/property-universal.service";
import { SocietyBillingController } from "./modules/society-billing/society-billing.controller";
import { SocietyBillingService } from "./modules/society-billing/society-billing.service";
import { VisitorsController } from "./modules/visitors/visitors.controller";
import { VisitorsService } from "./modules/visitors/visitors.service";
import { WorkOrdersController } from "./modules/work-orders/work-orders.controller";
import { WorkOrdersService } from "./modules/work-orders/work-orders.service";
import { WorkOrdersExtendedService } from "./modules/work-orders/work-orders-extended.service";
import { WorkforceController } from "./modules/workforce/workforce.controller";
import { WorkforceService } from "./modules/workforce/workforce.service";
import { HrmsController } from "./modules/workforce/hrms.controller";
import { HrmsService } from "./modules/workforce/hrms.service";
import { RosterPayrollController } from "./modules/workforce/roster-payroll.controller";
import { RosterPayrollService } from "./modules/workforce/roster-payroll.service";
import { WorkplaceController } from "./modules/workplace/workplace.controller";
import { WorkplaceService } from "./modules/workplace/workplace.service";
import { ProcurementController } from "./modules/procurement/procurement.controller";
import { ProcurementService } from "./modules/procurement/procurement.service";
import { VendorOperationsController } from "./modules/procurement/vendor-operations.controller";
import { VendorOperationsService } from "./modules/procurement/vendor-operations.service";
import { SourcingRfqController } from "./modules/procurement/sourcing-rfq.controller";
import { SourcingRfqService } from "./modules/procurement/sourcing-rfq.service";
import { WarehouseInventoryController } from "./modules/procurement/warehouse-inventory.controller";
import { WarehouseInventoryService } from "./modules/procurement/warehouse-inventory.service";
import { FinanceController } from "./modules/finance/finance.controller";
import { FinanceService } from "./modules/finance/finance.service";
import { AccountingController } from "./modules/finance/accounting.controller";
import { AccountingService } from "./modules/finance/accounting.service";
import { PaymentsReceivablesController } from "./modules/finance/payments-receivables.controller";
import { PaymentsReceivablesService } from "./modules/finance/payments-receivables.service";
import { PayablesBankingController } from "./modules/finance/payables-banking.controller";
import { PayablesBankingService } from "./modules/finance/payables-banking.service";
import { EntitlementService } from "./modules/saas/entitlement.service";
import { SaasService } from "./modules/saas/saas.service";
import { SubscriptionsController } from "./modules/saas/subscriptions.controller";
import { SupportController } from "./modules/saas/support.controller";
import { MobileController } from "./modules/mobile/mobile.controller";
import { MobileService } from "./modules/mobile/mobile.service";
import { EnterpriseController } from "./modules/enterprise/enterprise.controller";
import { EnterpriseService } from "./modules/enterprise/enterprise.service";
import { IfmOperationsController } from "./modules/enterprise/ifm-operations.controller";
import { IfmOperationsService } from "./modules/enterprise/ifm-operations.service";
import { IndustryOperationsController } from "./modules/enterprise/industry-operations.controller";
import { IndustryOperationsService } from "./modules/enterprise/industry-operations.service";
import { NotificationsController } from "./modules/notifications/notifications.controller";
import { NotificationsService } from "./modules/notifications/notifications.service";
import { FeedController } from "./modules/community/feed.controller";
import { FeedService } from "./modules/community/feed.service";
import { StorageController } from "./modules/storage/storage.controller";
import { StorageService } from "./modules/storage/storage.service";
import { SearchController } from "./modules/search/search.controller";
import { SearchService } from "./modules/search/search.service";
import { TasksController } from "./modules/tasks/tasks.controller";
import { TasksService } from "./modules/tasks/tasks.service";
import { RealtimeController } from "./modules/realtime/realtime.controller";
import { SecurityAuditHelper } from "./modules/security-operations/security-audit.helper";
import { VisitorPassService } from "./modules/security-operations/visitor-pass.service";
import { GuardPatrolService } from "./modules/security-operations/guard-patrol.service";
import { IncidentEmergencyService } from "./modules/security-operations/incident-emergency.service";
import { SecurityOperationsController } from "./modules/security-operations/security-operations.controller";
import { DocumentsController } from "./modules/documents/documents.controller";
import { DocumentsService } from "./modules/documents/documents.service";
import { ContractsController } from "./modules/contracts/contracts.controller";
import { ContractsService } from "./modules/contracts/contracts.service";
import { SignaturesService } from "./modules/contracts/signatures.service";
import { UtilitiesController } from "./modules/utilities/utilities.controller";
import { UtilitiesService } from "./modules/utilities/utilities.service";
import { IntegrationsController } from "./modules/integrations/integrations.controller";
import { IntegrationsService } from "./modules/integrations/integrations.service";
import { CommunicationController } from "./modules/intelligence/communication.controller";
import { CommunicationService } from "./modules/intelligence/communication.service";
import { AnalyticsController } from "./modules/intelligence/analytics.controller";
import { AnalyticsService } from "./modules/intelligence/analytics.service";
import { AutomationController } from "./modules/intelligence/automation.controller";
import { AutomationService } from "./modules/intelligence/automation.service";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        path.resolve(process.cwd(), ".env"),
        path.resolve(process.cwd(), "../../.env"),
      ],
    }),
    JwtModule.register({}),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
  ],
  controllers: [
    HealthController,
    AuthController,
    PlatformController,
    OrganisationsController,
    RbacController,
    PropertiesController,
    PropertyUniversalController,
    OccupancyLifecycleController,
    OccupantsController,
    VisitorsController,
    ComplaintsController,
    HelpdeskConfigController,
    KnowledgeCsatController,
    TicketsController,
    CommunityController,
    CommunityOperationsController,
    AmenitiesController,
    SocietyBillingController,
    AssetsController,
    WorkOrdersController,
    HousekeepingController,
    WorkforceController,
    HrmsController,
    RosterPayrollController,
    OperationsSecurityController,
    SecurityOperationsController,
    WorkplaceController,
    ProcurementController,
    VendorOperationsController,
    SourcingRfqController,
    WarehouseInventoryController,
    FinanceController,
    AccountingController,
    PaymentsReceivablesController,
    PayablesBankingController,
    SubscriptionsController,
    SupportController,
    MobileController,
    EnterpriseController,
    IfmOperationsController,
    IndustryOperationsController,
    NotificationsController,
    FeedController,
    StorageController,
    SearchController,
    TasksController,
    RealtimeController,
    DocumentsController,
    ContractsController,
    UtilitiesController,
    IntegrationsController,
    CommunicationController,
    AnalyticsController,
    AutomationController,
    PlatformGovernanceController,
    TenantSaasController,
  ],
  providers: [
    PrismaService,
    RealtimePublisher,
    AuditService,
    AuthNotificationsService,
    AuthorizationService,
    SessionSecurityService,
    TokenVerificationService,
    EntitlementService,
    AuthService,
    PlatformService,
    OrganisationsService,
    RbacService,
    TenantDomainService,
    PropertiesService,
    PropertyUniversalService,
    OccupancyLifecycleService,
    OccupancyExtendedService,
    OccupantsService,
    VisitorsService,
    ComplaintsService,
    HelpdeskConfigService,
    KnowledgeCsatService,
    TicketsService,
    CommunityService,
    CommunityOperationsService,
    AmenitiesService,
    SocietyBillingService,
    AssetsService,
    AssetsExtendedService,
    WorkOrdersService,
    WorkOrdersExtendedService,
    HousekeepingService,
    WorkforceService,
    HrmsService,
    RosterPayrollService,
    OperationsSecurityService,
    SecurityAuditHelper,
    VisitorPassService,
    GuardPatrolService,
    IncidentEmergencyService,
    WorkplaceService,
    ProcurementService,
    VendorOperationsService,
    SourcingRfqService,
    WarehouseInventoryService,
    FinanceService,
    AccountingService,
    PaymentsReceivablesService,
    PayablesBankingService,
    SaasService,
    MobileService,
    EnterpriseService,
    IfmOperationsService,
    IndustryOperationsService,
    NotificationsService,
    FeedService,
    StorageService,
    SearchService,
    TasksService,
    DocumentsService,
    ContractsService,
    SignaturesService,
    UtilitiesService,
    IntegrationsService,
    CommunicationService,
    AnalyticsService,
    AutomationService,
    PlatformGovernanceService,
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantPermissionGuard },
  ],
})
export class AppModule {}
