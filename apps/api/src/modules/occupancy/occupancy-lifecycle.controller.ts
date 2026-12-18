import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AddHouseholdMemberInput,
  addHouseholdMemberSchema,
  CreateFamilyRelationshipInput,
  createFamilyRelationshipSchema,
  CreateGuardianRelationshipInput,
  createGuardianRelationshipSchema,
  CreateHouseholdInput,
  createHouseholdSchema,
  CreateMoveRequestInput,
  createMoveRequestSchema,
  CreateOccupancyInput,
  createOccupancySchema,
  CreateOwnershipInput,
  createOwnershipSchema,
  CreateOwnerRepresentativeInput,
  createOwnerRepresentativeSchema,
  CreatePersonIdentityReferenceInput,
  createPersonIdentityReferenceSchema,
  CreatePersonInput,
  createPersonSchema,
  CreateTenancyInput,
  createTenancySchema,
  UpdateHouseholdInput,
  updateHouseholdSchema,
  UpdateHouseholdMemberInput,
  updateHouseholdMemberSchema,
  UpdateMoveRequestInput,
  updateMoveRequestSchema,
  UpdateOccupancyInput,
  updateOccupancySchema,
  UpdateOwnerRepresentativeInput,
  updateOwnerRepresentativeSchema,
  UpdateOwnershipInput,
  updateOwnershipSchema,
  UpdatePersonInput,
  updatePersonSchema,
  UpdateTenancyInput,
  updateTenancySchema,
  VerifyPersonIdentityReferenceInput,
  verifyPersonIdentityReferenceSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { OccupancyLifecycleService } from "./occupancy-lifecycle.service";
import { OccupancyExtendedService } from "./occupancy-extended.service";

@ApiTags("Occupancy Lifecycle & People Management")
@ApiBearerAuth()
@Controller("occupancy")
export class OccupancyLifecycleController {
  constructor(
    private readonly occupancyService: OccupancyLifecycleService,
    private readonly occupancyExtended: OccupancyExtendedService
  ) {}

  // ==========================================
  // PERSON MANAGEMENT
  // ==========================================

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("people")
  async createPerson(
    @Body(new ZodValidationPipe(createPersonSchema)) body: CreatePersonInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createPerson(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("my-summary")
  async getMySummary(@CurrentUser() user: ServerAuthContext) {
    const data = await this.occupancyExtended.getMyOccupancySummary(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Get("people/duplicates")
  async detectDuplicates(@CurrentUser() user: ServerAuthContext) {
    const data = await this.occupancyExtended.detectDuplicatePeople(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("people/merge")
  async mergePeople(
    @Body() body: { sourcePersonId: string; targetPersonId: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyExtended.mergePeople(user, body.sourcePersonId, body.targetPersonId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("people")
  async listPeople(
    @CurrentUser() user: ServerAuthContext,
    @Query("status") status?: string,
    @Query("search") search?: string
  ) {
    const data = await this.occupancyService.listPeople(user, { status: status as any, search });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("people/:personId")
  async getPerson(
    @Param("personId") personId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.getPerson(user, personId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("people/:personId")
  async updatePerson(
    @Param("personId") personId: string,
    @Body(new ZodValidationPipe(updatePersonSchema)) body: UpdatePersonInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.updatePerson(user, personId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("people/:personId/link-user")
  async linkPersonToUser(
    @Param("personId") personId: string,
    @Body("userId") userId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.linkPersonToUser(user, personId, userId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("people/:personId/identities")
  async addPersonIdentityReference(
    @Param("personId") personId: string,
    @Body(new ZodValidationPipe(createPersonIdentityReferenceSchema)) body: CreatePersonIdentityReferenceInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.addPersonIdentityReference(user, { ...body, personId });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("identities/:identityId/verify")
  async verifyPersonIdentityReference(
    @Param("identityId") identityId: string,
    @Body(new ZodValidationPipe(verifyPersonIdentityReferenceSchema)) body: VerifyPersonIdentityReferenceInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.verifyPersonIdentityReference(user, identityId, body);
    return { success: true, data };
  }

  // ==========================================
  // HOUSEHOLD MANAGEMENT
  // ==========================================

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("households")
  async createHousehold(
    @Body(new ZodValidationPipe(createHouseholdSchema)) body: CreateHouseholdInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createHousehold(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("households")
  async listHouseholds(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("unitId") unitId?: string
  ) {
    const data = await this.occupancyService.listHouseholds(user, propertyId, unitId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("households/:householdId")
  async getHousehold(
    @Param("householdId") householdId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.getHousehold(user, householdId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("households/:householdId")
  async updateHousehold(
    @Param("householdId") householdId: string,
    @Body(new ZodValidationPipe(updateHouseholdSchema)) body: UpdateHouseholdInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.updateHousehold(user, householdId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("households/:householdId/members")
  async addHouseholdMember(
    @Param("householdId") householdId: string,
    @Body(new ZodValidationPipe(addHouseholdMemberSchema)) body: AddHouseholdMemberInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.addHouseholdMember(user, householdId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("households/:householdId/members/:personId")
  async updateHouseholdMember(
    @Param("householdId") householdId: string,
    @Param("personId") personId: string,
    @Body(new ZodValidationPipe(updateHouseholdMemberSchema)) body: UpdateHouseholdMemberInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.updateHouseholdMember(user, householdId, personId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("households/:householdId/members/:personId/remove")
  async removeHouseholdMember(
    @Param("householdId") householdId: string,
    @Param("personId") personId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.removeHouseholdMember(user, householdId, personId);
    return { success: true, data };
  }

  // ==========================================
  // FAMILY & GUARDIAN RELATIONSHIPS
  // ==========================================

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("people/:personId/family")
  async createFamilyRelationship(
    @Param("personId") personId: string,
    @Body(new ZodValidationPipe(createFamilyRelationshipSchema)) body: CreateFamilyRelationshipInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createFamilyRelationship(user, { ...body, personId });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("people/:personId/guardian")
  async createGuardianRelationship(
    @Param("personId") personId: string,
    @Body(new ZodValidationPipe(createGuardianRelationshipSchema)) body: CreateGuardianRelationshipInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createGuardianRelationship(user, { ...body, personId });
    return { success: true, data };
  }

  // ==========================================
  // TENANCY MANAGEMENT
  // ==========================================

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("tenancies")
  async createTenancy(
    @Body(new ZodValidationPipe(createTenancySchema)) body: CreateTenancyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createTenancy(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("tenancies")
  async listTenancies(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("status") status?: string
  ) {
    const data = await this.occupancyService.listTenancies(user, { propertyId, status: status as any });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("tenancies/:tenancyId")
  async getTenancy(
    @Param("tenancyId") tenancyId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.getTenancy(user, tenancyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("tenancies/:tenancyId")
  async updateTenancy(
    @Param("tenancyId") tenancyId: string,
    @Body(new ZodValidationPipe(updateTenancySchema)) body: UpdateTenancyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.updateTenancy(user, tenancyId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("tenancies/:tenancyId/approve")
  async approveTenancy(
    @Param("tenancyId") tenancyId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.approveTenancy(user, tenancyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("tenancies/:tenancyId/renew")
  async renewTenancy(
    @Param("tenancyId") tenancyId: string,
    @Body() body: { newEndDate: string; rentAmount?: number; agreementReference?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyExtended.renewTenancy(user, tenancyId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("tenancies/:tenancyId/terminate")
  async terminateTenancy(
    @Param("tenancyId") tenancyId: string,
    @Body() body: { noticeDate?: string; reason?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyExtended.terminateTenancy(user, tenancyId, body);
    return { success: true, data };
  }

  // ==========================================
  // OWNERSHIP MANAGEMENT
  // ==========================================

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("ownerships")
  async createOwnership(
    @Body(new ZodValidationPipe(createOwnershipSchema)) body: CreateOwnershipInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createOwnership(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("ownerships")
  async listOwnerships(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("personId") personId?: string,
    @Query("isCurrent") isCurrent?: string
  ) {
    const data = await this.occupancyService.listOwnerships(user, {
      propertyId,
      personId,
      isCurrent: isCurrent === "true" ? true : isCurrent === "false" ? false : undefined,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("ownerships/:ownershipId")
  async getOwnership(
    @Param("ownershipId") ownershipId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.getOwnership(user, ownershipId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("ownerships/:ownershipId")
  async updateOwnership(
    @Param("ownershipId") ownershipId: string,
    @Body(new ZodValidationPipe(updateOwnershipSchema)) body: UpdateOwnershipInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.updateOwnership(user, ownershipId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("ownerships/:ownershipId/representatives")
  async createOwnerRepresentative(
    @Param("ownershipId") ownershipId: string,
    @Body(new ZodValidationPipe(createOwnerRepresentativeSchema)) body: CreateOwnerRepresentativeInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createOwnerRepresentative(user, { ...body, ownershipId });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("ownerships/:ownershipId/transfer")
  async transferOwnership(
    @Param("ownershipId") ownershipId: string,
    @Body() body: { newPersonId?: string; newOrganisationId?: string; sharePercentage?: number; notes?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyExtended.transferOwnership(user, ownershipId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("representatives/:representativeId")
  async updateOwnerRepresentative(
    @Param("representativeId") representativeId: string,
    @Body(new ZodValidationPipe(updateOwnerRepresentativeSchema)) body: UpdateOwnerRepresentativeInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.updateOwnerRepresentative(user, representativeId, body);
    return { success: true, data };
  }

  // ==========================================
  // MOVE REQUESTS
  // ==========================================

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("move-requests")
  async createMoveRequest(
    @Body(new ZodValidationPipe(createMoveRequestSchema)) body: CreateMoveRequestInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createMoveRequest(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("move-requests")
  async listMoveRequests(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("status") status?: string
  ) {
    const data = await this.occupancyService.listMoveRequests(user, { propertyId, status: status as any });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("move-requests/:moveRequestId")
  async getMoveRequest(
    @Param("moveRequestId") moveRequestId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.getMoveRequest(user, moveRequestId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("move-requests/:moveRequestId")
  async updateMoveRequest(
    @Param("moveRequestId") moveRequestId: string,
    @Body(new ZodValidationPipe(updateMoveRequestSchema)) body: UpdateMoveRequestInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.updateMoveRequest(user, moveRequestId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("move-requests/:moveRequestId/complete")
  async completeMoveRequest(
    @Param("moveRequestId") moveRequestId: string,
    @Body("completedBy") completedBy: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.completeMoveRequest(user, moveRequestId, completedBy);
    return { success: true, data };
  }

  // ==========================================
  // AUDIT EVENTS
  // ==========================================

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("audit-events")
  async getAuditEvents(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("personId") personId?: string,
    @Query("eventType") eventType?: string
  ) {
    const data = await this.occupancyService.getOccupancyAuditEvents(user, { propertyId, personId, eventType });
    return { success: true, data };
  }

  // ==========================================
  // OCCUPANCY MANAGEMENT
  // ==========================================

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post("")
  async createOccupancy(
    @Body(new ZodValidationPipe(createOccupancySchema)) body: CreateOccupancyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.createOccupancy(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get("")
  async listOccupancies(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("unitId") unitId?: string,
    @Query("status") status?: string
  ) {
    const data = await this.occupancyService.listOccupancies(user, { propertyId, unitId, status: status as any });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get(":occupancyId")
  async getOccupancy(
    @Param("occupancyId") occupancyId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.getOccupancy(user, occupancyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post(":occupancyId")
  async updateOccupancy(
    @Param("occupancyId") occupancyId: string,
    @Body(new ZodValidationPipe(updateOccupancySchema)) body: UpdateOccupancyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.updateOccupancy(user, occupancyId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post(":occupancyId/approve")
  async approveOccupancy(
    @Param("occupancyId") occupancyId: string,
    @Body("approvalReference") approvalReference: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupancyService.approveOccupancy(user, occupancyId, approvalReference);
    return { success: true, data };
  }
}