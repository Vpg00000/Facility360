import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AccessDeviceWebhookInput,
  accessDeviceWebhookSchema,
  AttachIncidentEvidenceInput,
  attachIncidentEvidenceSchema,
  CreateDeliveryInput,
  createDeliverySchema,
  CreateGateInput,
  createGateSchema,
  CreateGuardShiftInput,
  createGuardShiftSchema,
  CreatePatrolRouteInput,
  createPatrolRouteSchema,
  CreateRestrictedAreaInput,
  createRestrictedAreaSchema,
  CreateSecurityIncidentInput,
  createSecurityIncidentSchema,
  CreateSecurityStationInput,
  createSecurityStationSchema,
  CreateServiceVisitInput,
  createServiceVisitSchema,
  CreateShiftHandoverInput,
  createShiftHandoverSchema,
  CreateVehicleInput,
  createVehicleSchema,
  CreateVisitorPassInput,
  createVisitorPassSchema,
  CreateWalkInVisitorInput,
  createWalkInVisitorSchema,
  DeliveryActionInput,
  deliveryActionSchema,
  LogVehicleMovementInput,
  logVehicleMovementSchema,
  RegisterAccessDeviceInput,
  registerAccessDeviceSchema,
  ScanRouteCheckpointInput,
  scanRouteCheckpointSchema,
  ServiceVisitTransitionInput,
  serviceVisitTransitionSchema,
  TransitionEmergencyAlertInput,
  transitionEmergencyAlertSchema,
  TransitionSecurityIncidentInput,
  transitionSecurityIncidentSchema,
  TriggerEmergencyAlertInput,
  triggerEmergencyAlertSchema,
  UpdateGateStatusInput,
  updateGateStatusSchema,
  UpsertGuardProfileInput,
  upsertGuardProfileSchema,
  UpsertSecurityPolicyInput,
  upsertSecurityPolicySchema,
  VerifyPassScanInput,
  verifyPassScanSchema,
  VisitorDecisionInput,
  visitorDecisionSchema,
  WalkInDecisionInput,
  walkInDecisionSchema,
} from "@facility360/validation";
import { CurrentUser, Public, RequireAnyPermission, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { GuardPatrolService } from "./guard-patrol.service";
import { IncidentEmergencyService } from "./incident-emergency.service";
import { VisitorPassService } from "./visitor-pass.service";

const SECURITY_STAFF_PERMS = [
  PERMISSIONS.SECURITY_GATE_MANAGE,
  PERMISSIONS.SECURITY_ROSTER_MANAGE,
  PERMISSIONS.SECURITY_ACCESS_MANAGE,
  PERMISSIONS.SECURITY_POLICY_MANAGE,
  PERMISSIONS.SECURITY_REPORTS_READ,
  PERMISSIONS.SECURITY_PATROL,
  PERMISSIONS.VISITOR_CHECKIN,
  PERMISSIONS.INCIDENT_READ,
] as const;

const completePatrolSchema = z.object({ notes: z.string().max(1000).optional() });
const ackHandoverSchema = z.object({ reviewNotes: z.string().max(1000).optional() });

@ApiTags("Security Operations & Visitor Management")
@ApiBearerAuth()
@Controller("security")
export class SecurityOperationsController {
  constructor(
    private readonly visitorService: VisitorPassService,
    private readonly guardPatrolService: GuardPatrolService,
    private readonly incidentEmergencyService: IncidentEmergencyService
  ) {}

  // ── DASHBOARD, POLICIES & REPORTS ─────────────────────────────────────────

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("control-room/dashboard")
  async getControlRoomDashboard(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.incidentEmergencyService.getControlRoomDashboard(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_REPORTS_READ)
  @Get("reports")
  async getSecurityReports(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.incidentEmergencyService.getSecurityReports(user, propertyId);
    return { success: true, data };
  }

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("policies")
  async getPolicy(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.incidentEmergencyService.getEffectivePolicy(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_POLICY_MANAGE)
  @Put("policies")
  async upsertPolicy(
    @Body(new ZodValidationPipe(upsertSecurityPolicySchema)) body: UpsertSecurityPolicyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.upsertSecurityPolicy(user, body);
    return { success: true, data };
  }

  // ── VISITOR PASSES & WALK-INS ─────────────────────────────────────────────

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Get("passes")
  async listPasses(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("status") status?: string
  ) {
    const data = await this.visitorService.listVisitorPasses(user, { propertyId, status });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CREATE)
  @Post("passes")
  async createPass(
    @Body(new ZodValidationPipe(createVisitorPassSchema)) body: CreateVisitorPassInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.createVisitorPass(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Post("passes/:id/decision")
  async decidePass(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(visitorDecisionSchema)) body: VisitorDecisionInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.decideVisitorPass(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CREATE)
  @Post("passes/:id/cancel")
  async cancelPass(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.cancelVisitorPass(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Post("passes/scan")
  async scanPass(
    @Body(new ZodValidationPipe(verifyPassScanSchema)) body: VerifyPassScanInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.verifyOrProcessQrPass(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Get("walk-ins")
  async listWalkIns(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.visitorService.listWalkIns(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Post("walk-ins")
  async createWalkIn(
    @Body(new ZodValidationPipe(createWalkInVisitorSchema)) body: CreateWalkInVisitorInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.registerWalkIn(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Post("walk-ins/:id/decision")
  async decideWalkIn(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(walkInDecisionSchema)) body: WalkInDecisionInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.decideWalkIn(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Post("walk-ins/:id/check-in")
  async checkInWalkIn(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.checkInWalkIn(user, id);
    return { success: true, data };
  }

  // ── DELIVERIES & CONTRACTORS ──────────────────────────────────────────────

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Get("deliveries")
  async listDeliveries(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.visitorService.listDeliveries(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Post("deliveries")
  async createDelivery(
    @Body(new ZodValidationPipe(createDeliverySchema)) body: CreateDeliveryInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.registerDelivery(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Post("deliveries/:id/action")
  async actionDelivery(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(deliveryActionSchema)) body: DeliveryActionInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.transitionDelivery(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Get("service-visits")
  async listServiceVisits(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.visitorService.listServiceVisits(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CREATE)
  @Post("service-visits")
  async createServiceVisit(
    @Body(new ZodValidationPipe(createServiceVisitSchema)) body: CreateServiceVisitInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.createServiceVisit(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Post("service-visits/:id/transition")
  async transitionServiceVisit(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(serviceVisitTransitionSchema)) body: ServiceVisitTransitionInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorService.transitionServiceVisit(user, id, body);
    return { success: true, data };
  }

  // ── GATES, STATIONS & VEHICLES ────────────────────────────────────────────

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("gates")
  async listGates(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.guardPatrolService.listGates(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_GATE_MANAGE)
  @Post("gates")
  async createGate(
    @Body(new ZodValidationPipe(createGateSchema)) body: CreateGateInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.createGate(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_GATE_MANAGE)
  @Patch("gates/:id/status")
  async updateGateStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateGateStatusSchema)) body: UpdateGateStatusInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.updateGateStatus(user, id, body);
    return { success: true, data };
  }

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("stations")
  async listStations(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.guardPatrolService.listStations(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_GATE_MANAGE)
  @Post("stations")
  async createStation(
    @Body(new ZodValidationPipe(createSecurityStationSchema)) body: CreateSecurityStationInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.createStation(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CREATE)
  @Post("vehicles")
  async registerVehicle(
    @Body(new ZodValidationPipe(createVehicleSchema)) body: CreateVehicleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.registerVehicle(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Post("vehicles/movements")
  async logVehicleMovement(
    @Body(new ZodValidationPipe(logVehicleMovementSchema)) body: LogVehicleMovementInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.logVehicleMovement(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Get("vehicles/movements")
  async listVehicleMovements(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.guardPatrolService.listVehicleLogs(user, propertyId);
    return { success: true, data };
  }

  // ── GUARDS, SHIFTS, HANDOVERS & PATROL ROUTES ─────────────────────────────

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("guards/profiles")
  async listGuardProfiles(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.guardPatrolService.listGuardProfiles(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_ROSTER_MANAGE)
  @Post("guards/profiles")
  async upsertGuardProfile(
    @Body(new ZodValidationPipe(upsertGuardProfileSchema)) body: UpsertGuardProfileInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.upsertGuardProfile(user, body);
    return { success: true, data };
  }

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("shifts")
  async listShifts(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.guardPatrolService.listGuardShifts(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_ROSTER_MANAGE)
  @Post("shifts")
  async createShift(
    @Body(new ZodValidationPipe(createGuardShiftSchema)) body: CreateGuardShiftInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.createGuardShift(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ATTENDANCE_CHECKIN)
  @Post("shifts/:id/start")
  async startShift(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.startOrEndShift(user, id, "START");
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ATTENDANCE_CHECKIN)
  @Post("shifts/:id/end")
  async endShift(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.startOrEndShift(user, id, "END");
    return { success: true, data };
  }

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("handovers")
  async listHandovers(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.guardPatrolService.listHandovers(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_PATROL)
  @Post("handovers")
  async createHandover(
    @Body(new ZodValidationPipe(createShiftHandoverSchema)) body: CreateShiftHandoverInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.submitShiftHandover(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_PATROL)
  @Post("handovers/:id/acknowledge")
  async acknowledgeHandover(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(ackHandoverSchema)) body: { reviewNotes?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.acknowledgeHandover(user, id, body.reviewNotes);
    return { success: true, data };
  }

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("patrols")
  async listPatrols(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.guardPatrolService.listPatrolRoutes(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_ROSTER_MANAGE)
  @Post("patrols")
  async createPatrol(
    @Body(new ZodValidationPipe(createPatrolRouteSchema)) body: CreatePatrolRouteInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.createPatrolRoute(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_PATROL)
  @Post("patrols/:id/start")
  async startPatrol(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.startPatrolExecution(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_PATROL)
  @Post("patrols/checkpoints/scan")
  async scanCheckpoint(
    @Body(new ZodValidationPipe(scanRouteCheckpointSchema)) body: ScanRouteCheckpointInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.scanRouteCheckpoint(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_PATROL)
  @Post("patrols/executions/:executionId/complete")
  async completePatrol(
    @Param("executionId", new ParseUUIDPipe()) executionId: string,
    @Body(new ZodValidationPipe(completePatrolSchema)) body: { notes?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.guardPatrolService.completePatrolExecution(user, executionId, body.notes);
    return { success: true, data };
  }

  // ── ACCESS CONTROL DEVICES, RESTRICTED AREAS & WEBHOOKS ───────────────────

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("devices")
  async listDevices(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.incidentEmergencyService.listDevices(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_ACCESS_MANAGE)
  @Post("devices")
  async registerDevice(
    @Body(new ZodValidationPipe(registerAccessDeviceSchema)) body: RegisterAccessDeviceInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.registerDevice(user, body);
    return { success: true, data };
  }

  @Public()
  @Post("devices/:deviceId/webhook")
  async deviceWebhook(
    @Param("deviceId", new ParseUUIDPipe()) deviceId: string,
    @Headers("x-device-signature") signature: string | undefined,
    @Body(new ZodValidationPipe(accessDeviceWebhookSchema)) body: AccessDeviceWebhookInput
  ) {
    const data = await this.incidentEmergencyService.processDeviceWebhook(deviceId, signature, body);
    return { success: true, data };
  }

  @RequireAnyPermission(...SECURITY_STAFF_PERMS)
  @Get("restricted-areas")
  async listRestrictedAreas(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.incidentEmergencyService.listRestrictedAreas(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_ACCESS_MANAGE)
  @Post("restricted-areas")
  async createRestrictedArea(
    @Body(new ZodValidationPipe(createRestrictedAreaSchema)) body: CreateRestrictedAreaInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.createRestrictedArea(user, body);
    return { success: true, data };
  }

  // ── INCIDENTS, EVIDENCE & EMERGENCY SOS ───────────────────────────────────

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("incidents")
  async listIncidents(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.incidentEmergencyService.listIncidents(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INCIDENT_CREATE)
  @Post("incidents")
  async createIncident(
    @Body(new ZodValidationPipe(createSecurityIncidentSchema)) body: CreateSecurityIncidentInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.createIncident(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("incidents/:id")
  async getIncident(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.getIncidentDetail(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INCIDENT_INVESTIGATE)
  @Post("incidents/:id/transition")
  async transitionIncident(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(transitionSecurityIncidentSchema)) body: TransitionSecurityIncidentInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.transitionIncident(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INCIDENT_CREATE)
  @Post("incidents/:id/evidence")
  async attachEvidence(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(attachIncidentEvidenceSchema)) body: AttachIncidentEvidenceInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.attachEvidence(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("emergencies")
  async listEmergencies(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.incidentEmergencyService.listEmergencies(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Post("emergencies/sos")
  async triggerSos(
    @Body(new ZodValidationPipe(triggerEmergencyAlertSchema)) body: TriggerEmergencyAlertInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.triggerEmergency(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SOS_MANAGE)
  @Post("emergencies/:id/transition")
  async transitionSos(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(transitionEmergencyAlertSchema)) body: TransitionEmergencyAlertInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.incidentEmergencyService.transitionEmergency(user, id, body);
    return { success: true, data };
  }
}
