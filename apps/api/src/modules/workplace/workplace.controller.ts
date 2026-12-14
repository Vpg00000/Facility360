import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { WorkplaceRequestStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import {
  BookMeetingRoomInput,
  bookMeetingRoomSchema,
  BookWorkstationInput,
  bookWorkstationSchema,
  CreateDepartmentInput,
  createDepartmentSchema,
  CreateMeetingRoomInput,
  createMeetingRoomSchema,
  CreateWorkplaceRequestInput,
  createWorkplaceRequestSchema,
  CreateWorkstationInput,
  createWorkstationSchema,
  UpdateDepartmentInput,
  updateDepartmentSchema,
  ReserveParkingInput,
  reserveParkingSchema,
  UpdateWorkplaceRequestInput,
  updateWorkplaceRequestSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { WorkplaceService } from "./workplace.service";

@ApiTags("Office & Workplace Management")
@ApiBearerAuth()
@Controller("workplace")
export class WorkplaceController {
  constructor(private readonly workplaceService: WorkplaceService) {}

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("analytics")
  async getAnalytics(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workplaceService.getAnalytics(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("directory")
  async getDirectory(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workplaceService.getDirectory(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("departments")
  async listDepartments(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workplaceService.listDepartments(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_MANAGE)
  @Post("departments")
  async createDepartment(
    @Body(new ZodValidationPipe(createDepartmentSchema)) body: CreateDepartmentInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.createDepartment(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_MANAGE)
  @Patch("departments/:id")
  async updateDepartment(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateDepartmentSchema)) body: UpdateDepartmentInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.updateDepartment(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("workstations")
  async listWorkstations(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workplaceService.listWorkstations(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_MANAGE)
  @Post("workstations")
  async createWorkstation(
    @Body(new ZodValidationPipe(createWorkstationSchema)) body: CreateWorkstationInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.createWorkstation(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("workstations/bookings")
  async listWorkstationBookings(@CurrentUser() user: ServerAuthContext) {
    const data = await this.workplaceService.listWorkstationBookings(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_BOOK)
  @Post("workstations/book")
  async bookWorkstation(
    @Body(new ZodValidationPipe(bookWorkstationSchema)) body: BookWorkstationInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.bookWorkstation(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("meeting-rooms")
  async listMeetingRooms(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workplaceService.listMeetingRooms(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_MANAGE)
  @Post("meeting-rooms")
  async createMeetingRoom(
    @Body(new ZodValidationPipe(createMeetingRoomSchema)) body: CreateMeetingRoomInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.createMeetingRoom(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("meeting-rooms/bookings")
  async listMeetingBookings(@CurrentUser() user: ServerAuthContext) {
    const data = await this.workplaceService.listMeetingBookings(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_BOOK)
  @Post("meeting-rooms/book")
  async bookMeetingRoom(
    @Body(new ZodValidationPipe(bookMeetingRoomSchema)) body: BookMeetingRoomInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.bookMeetingRoom(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("parking")
  async listParking(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workplaceService.listParkingSpaces(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("parking/reservations")
  async listParkingReservations(@CurrentUser() user: ServerAuthContext) {
    const data = await this.workplaceService.listParkingReservations(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_BOOK)
  @Post("parking/reserve")
  async reserveParking(
    @Body(new ZodValidationPipe(reserveParkingSchema)) body: ReserveParkingInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.reserveParking(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_READ)
  @Get("requests")
  async listRequests(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workplaceService.listRequests(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_BOOK)
  @Post("requests")
  async createRequest(
    @Body(new ZodValidationPipe(createWorkplaceRequestSchema))
    body: CreateWorkplaceRequestInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.createRequest(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKPLACE_MANAGE)
  @Patch("requests/:id/status")
  async updateRequestStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateWorkplaceRequestSchema))
    body: UpdateWorkplaceRequestInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workplaceService.updateRequestStatus(
      user,
      id,
      body.status as WorkplaceRequestStatus
    );
    return { success: true, data };
  }
}
