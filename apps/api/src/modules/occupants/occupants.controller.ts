import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PERMISSIONS } from "@facility360/permissions";
import { CreateOccupantInput, createOccupantSchema } from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { OccupantsService } from "./occupants.service";

const delegationSchema = z.object({
  canViewDues: z.boolean(),
  canPayMaintenance: z.boolean(),
  canApproveVisitors: z.boolean(),
});

@ApiTags("Occupants & Residents")
@ApiBearerAuth()
@Controller("occupants")
export class OccupantsController {
  constructor(private readonly occupantsService: OccupantsService) {}

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("my-units")
  async getMyUnits(@CurrentUser() user: ServerAuthContext) {
    const data = await this.occupantsService.getMyUnits(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_READ)
  @Get()
  async listOccupants(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.occupantsService.listOccupants(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.OCCUPANT_MANAGE)
  @Post()
  async createOccupant(
    @Body(new ZodValidationPipe(createOccupantSchema)) body: CreateOccupantInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupantsService.createOccupant(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Patch(":id/permissions")
  async updateDelegatedPermissions(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(delegationSchema))
    body: { canViewDues: boolean; canPayMaintenance: boolean; canApproveVisitors: boolean },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.occupantsService.updateDelegatedPermissions(user, id, body);
    return { success: true, data };
  }
}
