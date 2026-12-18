import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  addLabourSchema,
  addMaterialSchema,
  approveMaterialSchema,
  approveSafetyPermitSchema,
  completeInspectionSchema,
  createChecklistTemplateSchema,
  createInspectionSchema,
  createMaintenanceMeterSchema,
  createMaintenanceJobPlanSchema,
  createMaintenancePlanSchema,
  createMaintenanceTeamSchema,
  createInspectionTemplateSchema,
  createPmScheduleSchema,
  createSafetyPermitSchema,
  createTechnicianProfileSchema,
  createWorkOrderSchema,
  dispatchWorkOrderSchema,
  generatePmOccurrencesSchema,
  generateWorkOrderFromOccurrenceSchema,
  listWorkOrdersFilterSchema,
  recordBreakdownSchema,
  recordDowntimeSchema,
  recordFailureAnalysisSchema,
  respondToDispatchSchema,
  submitChecklistSchema,
  submitMeterReadingSchema,
  updateWorkOrderSchema,
  upsertCostReferenceSchema,
  verifyWorkOrderSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { WorkOrdersService } from "./work-orders.service";
import { WorkOrdersExtendedService } from "./work-orders-extended.service";

@ApiTags("Work Orders & Preventive Maintenance")
@ApiBearerAuth()
@Controller("work-orders")
export class WorkOrdersController {
  constructor(
    private readonly workOrdersService: WorkOrdersService,
    private readonly workOrdersExt: WorkOrdersExtendedService
  ) {}

  // =========================================================================
  // WORK ORDERS
  // =========================================================================

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get()
  async list(
    @CurrentUser() user: ServerAuthContext,
    @Query(new ZodValidationPipe(listWorkOrdersFilterSchema)) filters: any
  ) {
    const data = await this.workOrdersService.listWorkOrders(
      user,
      filters.propertyId,
      filters
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post()
  async create(
    @Body(new ZodValidationPipe(createWorkOrderSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createWorkOrder(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  @Patch(":id")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateWorkOrderSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.updateWorkOrder(user, id, body);
    return { success: true, data };
  }

  // =========================================================================
  // COMPLETION EVIDENCE / CHECKLIST / VERIFICATION
  // =========================================================================

  @RequirePermissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  @Post("checklist/submit")
  async submitChecklist(
    @Body(new ZodValidationPipe(submitChecklistSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.submitChecklist(
      user,
      body.workOrderId,
      body.items,
      body.submittedById
    );
    return { success: true, data };
  }

  // Guard is WORK_ORDER_READ; the service enforces MANAGE-or-APPROVE so that
  // both supervisor (MANAGE) and approver-only roles can verify.
  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Post("verify")
  async verifyWorkOrder(
    @Body(new ZodValidationPipe(verifyWorkOrderSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.verifyWorkOrder(user, body.workOrderId, {
      status: body.status as any,
      checklistCompleted: body.checklistCompleted,
      measurementsVerified: body.measurementsVerified,
      evidenceReviewed: body.evidenceReviewed,
      safetyCompliance: body.safetyCompliance,
      rejectedReason: body.rejectedReason,
      reworkRequired: body.reworkRequired,
      reworkDetails: body.reworkDetails,
    });
    return { success: true, data };
  }

  // =========================================================================
  // PREVENTIVE MAINTENANCE — PLANS & OCCURRENCES
  // =========================================================================

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("pm/schedules")
  async listPmSchedules(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workOrdersService.listPmSchedules(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("pm/schedules")
  async createPmSchedule(
    @Body(new ZodValidationPipe(createPmScheduleSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createPmSchedule(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("pm/plans")
  async createMaintenancePlan(
    @Body(new ZodValidationPipe(createMaintenancePlanSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createMaintenancePlan(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("pm/occurrences/generate")
  async generatePmOccurrences(
    @Body(new ZodValidationPipe(generatePmOccurrencesSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.generatePmOccurrences(
      user,
      body.planId,
      new Date(body.fromDate),
      new Date(body.toDate)
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("pm/occurrences/:occurrenceId/generate-wo")
  async generateWorkOrderFromOccurrence(
    @Param("occurrenceId", new ParseUUIDPipe()) occurrenceId: string,
    @Body(new ZodValidationPipe(generateWorkOrderFromOccurrenceSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.generateWorkOrderFromOccurrence(
      user,
      occurrenceId,
      body.overrideTitle
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("pm/generate-due")
  async generateDue(@CurrentUser() user: ServerAuthContext) {
    const data = await this.workOrdersService.generateDuePmWorkOrders(user);
    return { success: true, data };
  }

  // =========================================================================
  // METER-BASED MAINTENANCE
  // =========================================================================

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("meters")
  async listMeters(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workOrdersService.listMeters(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("meters")
  async createMaintenanceMeter(
    @Body(new ZodValidationPipe(createMaintenanceMeterSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createMaintenanceMeter(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  @Post("meters/readings")
  async submitMeterReading(
    @Body(new ZodValidationPipe(submitMeterReadingSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.submitMeterReading(user, {
      meterId: body.meterId,
      readingValue: body.readingValue,
      readingAt: new Date(body.readingAt),
      source: body.source,
      notes: body.notes,
    });
    return { success: true, data };
  }

  // =========================================================================
  // CHECKLIST TEMPLATES & INSPECTIONS
  // =========================================================================

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("checklist-templates")
  async listChecklistTemplates(
    @CurrentUser() user: ServerAuthContext,
    @Query("category") category?: string
  ) {
    const data = await this.workOrdersService.listChecklistTemplates(
      user,
      category as any
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("checklist-templates")
  async createChecklistTemplate(
    @Body(new ZodValidationPipe(createChecklistTemplateSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createChecklistTemplate(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("inspections")
  async createInspection(
    @Body(new ZodValidationPipe(createInspectionSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createInspection(user, {
      propertyId: body.propertyId,
      assetId: body.assetId,
      templateId: body.templateId,
      inspectorId: body.inspectorId,
      inspectionType: body.inspectionType,
      scheduledAt: new Date(body.scheduledAt),
      workOrderId: body.workOrderId,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Patch("inspections/:id/complete")
  async completeInspection(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(completeInspectionSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.completeInspection(user, id, {
      overallResult: body.overallResult,
      findingsJson: body.findingsJson,
      correctiveWorkOrderId: body.correctiveWorkOrderId,
    });
    return { success: true, data };
  }

  // =========================================================================
  // TEAMS, TECHNICIANS & DISPATCH
  // =========================================================================

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("teams")
  async listTeams(@CurrentUser() user: ServerAuthContext) {
    const data = await this.workOrdersService.listTeams(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("teams")
  async createMaintenanceTeam(
    @Body(new ZodValidationPipe(createMaintenanceTeamSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createMaintenanceTeam(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("technicians")
  async createTechnicianProfile(
    @Body(new ZodValidationPipe(createTechnicianProfileSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createTechnicianProfile(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_ASSIGN)
  @Post("dispatch")
  async dispatchWorkOrder(
    @Body(new ZodValidationPipe(dispatchWorkOrderSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.dispatchWorkOrder(user, {
      workOrderId: body.workOrderId,
      technicianId: body.technicianId,
      teamId: body.teamId,
      assignedById: body.assignedById,
      scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : undefined,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  @Patch("dispatch/:id/respond")
  async respondToDispatch(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(respondToDispatchSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.respondToDispatch(user, id, {
      action: body.action,
      declineReason: body.declineReason,
    });
    return { success: true, data };
  }

  // =========================================================================
  // MATERIALS & LABOUR
  // =========================================================================

  @RequirePermissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  @Post(":workOrderId/materials")
  async addMaterial(
    @Param("workOrderId", new ParseUUIDPipe()) workOrderId: string,
    @Body(new ZodValidationPipe(addMaterialSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.addMaterial(user, workOrderId, {
      itemId: body.itemId,
      itemName: body.itemName,
      itemCode: body.itemCode,
      category: body.category,
      quantityRequired: body.quantityRequired,
      unitOfMeasurement: body.unitOfMeasurement,
      unitCostInr: body.unitCostInr,
      storeId: body.storeId,
      requestedById: body.requestedById,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  @Post(":workOrderId/labour")
  async addLabour(
    @Param("workOrderId", new ParseUUIDPipe()) workOrderId: string,
    @Body(new ZodValidationPipe(addLabourSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.addLabour(user, workOrderId, {
      technicianId: body.technicianId,
      role: body.role,
      startTime: new Date(body.startTime),
      endTime: body.endTime ? new Date(body.endTime) : undefined,
      labourCategory: body.labourCategory,
      costRateInrPerHour: body.costRateInrPerHour,
      notes: body.notes,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Patch("materials/:id/approve")
  async approveMaterial(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(approveMaterialSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.approveMaterial(user, id, user.userId, body.quantityApproved);
    return { success: true, data };
  }

  // =========================================================================
  // SAFETY PERMITS
  // =========================================================================

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("safety-permits")
  async createSafetyPermit(
    @Body(new ZodValidationPipe(createSafetyPermitSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createSafetyPermit(user, {
      propertyId: body.propertyId,
      workOrderId: body.workOrderId,
      permitType: body.permitType,
      permitNumber: body.permitNumber,
      title: body.title,
      description: body.description,
      requiredQualifications: body.requiredQualifications,
      ppeRequirementsJson: body.ppeRequirementsJson,
      isolationRequirements: body.isolationRequirements,
      lockoutTagoutRef: body.lockoutTagoutRef,
      validFrom: body.validFrom ? new Date(body.validFrom) : undefined,
      validTo: body.validTo ? new Date(body.validTo) : undefined,
      requestedById: body.requestedById,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Patch("safety-permits/:id/approve")
  async approveSafetyPermit(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(approveSafetyPermitSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.approveSafetyPermit(user, id, user.userId);
    return { success: true, data };
  }

  // =========================================================================
  // BREAKDOWN & FAILURE ANALYSIS
  // =========================================================================

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("breakdowns")
  async recordBreakdown(
    @Body(new ZodValidationPipe(recordBreakdownSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.recordBreakdown(user, {
      propertyId: body.propertyId,
      assetId: body.assetId,
      category: body.category,
      symptoms: body.symptoms,
      detectedById: body.detectedById,
      reportedById: body.reportedById,
      operationalImpact: body.operationalImpact,
      affectedService: body.affectedService,
      downtimeStartAt: new Date(body.downtimeStartAt),
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("failure-analysis")
  async recordFailureAnalysis(
    @Body(new ZodValidationPipe(recordFailureAnalysisSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.recordFailureAnalysis(user, {
      breakdownId: body.breakdownId,
      assetId: body.assetId,
      category: body.category,
      failureCode: body.failureCode,
      symptom: body.symptom,
      identifiedCause: body.identifiedCause,
      contributingFactorsJson: body.contributingFactorsJson,
      correctiveAction: body.correctiveAction,
      preventiveAction: body.preventiveAction,
      followUpRequired: body.followUpRequired,
      followUpDate: body.followUpDate ? new Date(body.followUpDate) : undefined,
      reviewedById: body.reviewedById,
      analysisDate: new Date(body.analysisDate),
    });
    return { success: true, data };
  }

  // =========================================================================
  // JOB PLANS & INSPECTION TEMPLATES
  // =========================================================================

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("job-plans")
  async listJobPlans(
    @CurrentUser() user: ServerAuthContext,
    @Query("category") category?: string,
    @Query("isActive") isActive?: string
  ) {
    const data = await this.workOrdersService.listJobPlans(user, {
      category: category as any,
      isActive: isActive === undefined ? undefined : isActive === "true",
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("job-plans/:id")
  async getJobPlan(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.getJobPlan(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("job-plans")
  async createJobPlan(
    @Body(new ZodValidationPipe(createMaintenanceJobPlanSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createJobPlan(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("inspection-templates")
  async listInspectionTemplates(
    @CurrentUser() user: ServerAuthContext,
    @Query("category") category?: string
  ) {
    const data = await this.workOrdersService.listInspectionTemplates(user, category as any);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("inspection-templates")
  async createInspectionTemplate(
    @Body(new ZodValidationPipe(createInspectionTemplateSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createInspectionTemplate(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("inspections")
  async listInspections(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("status") status?: string,
    @Query("workOrderId") workOrderId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string
  ) {
    const data = await this.workOrdersService.listInspections(user, {
      propertyId,
      status,
      workOrderId,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
    return { success: true, data };
  }

  // =========================================================================
  // PM PLANS & OCCURRENCES — READ
  // =========================================================================

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("pm/plans")
  async listMaintenancePlans(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workOrdersService.listMaintenancePlans(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("pm/occurrences")
  async listMaintenanceOccurrences(
    @CurrentUser() user: ServerAuthContext,
    @Query("planId") planId?: string,
    @Query("propertyId") propertyId?: string,
    @Query("status") status?: string,
    @Query("from") from?: string,
    @Query("to") to?: string
  ) {
    const data = await this.workOrdersService.listMaintenanceOccurrences(user, {
      planId,
      propertyId,
      status,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
    return { success: true, data };
  }

  // =========================================================================
  // DISPATCH / BREAKDOWNS / FAILURE ANALYSIS / PERMITS / DOWNTIME — READ
  // =========================================================================

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("dispatches")
  async listDispatches(
    @CurrentUser() user: ServerAuthContext,
    @Query("workOrderId") workOrderId?: string,
    @Query("technicianId") technicianId?: string,
    @Query("teamId") teamId?: string,
    @Query("status") status?: string
  ) {
    const data = await this.workOrdersService.listDispatches(user, {
      workOrderId,
      technicianId,
      teamId,
      status: status as any,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("breakdowns")
  async listBreakdowns(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("assetId") assetId?: string,
    @Query("isRecurring") isRecurring?: string,
    @Query("from") from?: string,
    @Query("to") to?: string
  ) {
    const data = await this.workOrdersService.listBreakdowns(user, {
      propertyId,
      assetId,
      isRecurring: isRecurring === undefined ? undefined : isRecurring === "true",
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Patch("breakdowns/:id/resolve")
  async resolveBreakdown(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: { downtimeEndAt: string; resolutionWorkOrderId?: string; resolutionReference?: string; notes?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.resolveBreakdown(user, id, {
      downtimeEndAt: new Date(body.downtimeEndAt),
      resolutionWorkOrderId: body.resolutionWorkOrderId,
      resolutionReference: body.resolutionReference,
      notes: body.notes,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("failure-analyses")
  async listFailureAnalyses(
    @CurrentUser() user: ServerAuthContext,
    @Query("breakdownId") breakdownId?: string,
    @Query("assetId") assetId?: string,
    @Query("followUpRequired") followUpRequired?: string
  ) {
    const data = await this.workOrdersService.listFailureAnalyses(user, {
      breakdownId,
      assetId,
      followUpRequired: followUpRequired === undefined ? undefined : followUpRequired === "true",
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("safety-permits")
  async listSafetyPermits(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("workOrderId") workOrderId?: string,
    @Query("status") status?: string
  ) {
    const data = await this.workOrdersService.listSafetyPermits(user, {
      propertyId,
      workOrderId,
      status: status as any,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("downtimes")
  async listDowntimes(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("assetId") assetId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string
  ) {
    const data = await this.workOrdersService.listDowntimes(user, {
      propertyId,
      assetId,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("downtimes")
  async recordDowntime(
    @Body(new ZodValidationPipe(recordDowntimeSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.recordDowntime(user, {
      propertyId: body.propertyId,
      assetId: body.assetId,
      breakdownId: body.breakdownId,
      category: body.category,
      startAt: new Date(body.startAt),
      endAt: body.endAt ? new Date(body.endAt) : undefined,
      affectedUnits: body.affectedUnits,
      affectedSpaces: body.affectedSpaces,
      serviceDisruption: body.serviceDisruption,
      notes: body.notes,
    });
    return { success: true, data };
  }

  // =========================================================================
  // COST REFERENCES / TECHNICIANS / METER READINGS / DASHBOARD
  // =========================================================================

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("cost-references")
  async upsertCostReference(
    @Body(new ZodValidationPipe(upsertCostReferenceSchema)) body: any,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.upsertCostReference(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Get("technicians")
  async listTechnicians(@CurrentUser() user: ServerAuthContext) {
    const data = await this.workOrdersService.listTechnicianProfiles(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Get("meters/:id/readings")
  async listMeterReadings(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("take") take?: string
  ) {
    const data = await this.workOrdersService.listMeterReadings(user, id, {
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      take: take ? Number(take) : undefined,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("dashboard")
  async getDashboard(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workOrdersService.getMaintenanceDashboard(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("schedule")
  async getSchedule(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("fromDate") fromDate?: string,
    @Query("toDate") toDate?: string
  ) {
    return { success: true, data: await this.workOrdersExt.getWorkSchedule(user, propertyId, fromDate, toDate) };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("reports")
  async getReports(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.workOrdersExt.getMaintenanceReports(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("materials/:id/issue")
  async issueMaterial(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: { quantityIssued: number }
  ) {
    return { success: true, data: await this.workOrdersExt.issueMaterial(user, id, body.quantityIssued) };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("materials/:id/return")
  async returnMaterial(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: { quantityReturned: number }
  ) {
    return { success: true, data: await this.workOrdersExt.returnMaterial(user, id, body.quantityReturned) };
  }

  // NOTE: keep the :id catch-all LAST — literal routes above would otherwise
  // be shadowed by the parameterised route.
  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get(":id")
  async getOne(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.getWorkOrder(user, id);
    return { success: true, data };
  }
}
