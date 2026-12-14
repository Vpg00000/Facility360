import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateBuildingInput,
  createBuildingSchema,
  CreateClientInput,
  createClientSchema,
  CreateFloorInput,
  createFloorSchema,
  CreatePropertyInput,
  createPropertySchema,
  CreateUnitInput,
  createUnitSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { PropertiesService } from "./properties.service";

@ApiTags("Properties & Configurable Hierarchy")
@ApiBearerAuth()
@Controller("properties")
export class PropertiesController {
  constructor(private readonly propertiesService: PropertiesService) {}

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("dashboard")
  async getDashboard(@CurrentUser() user: ServerAuthContext) {
    const data = await this.propertiesService.getDashboard(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_CLIENTS_READ)
  @Get("clients")
  async listClients(@CurrentUser() user: ServerAuthContext) {
    const data = await this.propertiesService.listClients(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_CLIENTS_MANAGE)
  @Post("clients")
  async createClient(
    @Body(new ZodValidationPipe(createClientSchema)) body: CreateClientInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertiesService.createClient(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get()
  async listProperties(@CurrentUser() user: ServerAuthContext) {
    const data = await this.propertiesService.listProperties(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_CREATE)
  @Post()
  async createProperty(
    @Body(new ZodValidationPipe(createPropertySchema))
    body: CreatePropertyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertiesService.createProperty(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get(":id")
  async getPropertyTree(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertiesService.getPropertyTree(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("buildings")
  async createBuilding(
    @Body(new ZodValidationPipe(createBuildingSchema))
    body: CreateBuildingInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertiesService.createBuilding(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("floors")
  async createFloor(
    @Body(new ZodValidationPipe(createFloorSchema)) body: CreateFloorInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertiesService.createFloor(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("units")
  async createUnit(
    @Body(new ZodValidationPipe(createUnitSchema)) body: CreateUnitInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertiesService.createUnit(user, body);
    return { success: true, data };
  }
}
