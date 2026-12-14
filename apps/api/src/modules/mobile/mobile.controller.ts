import { Body, Controller, Get, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  MobileSyncBatchInput,
  mobileSyncBatchSchema,
  RegisterMobileDeviceInput,
  registerMobileDeviceSchema,
} from "@facility360/validation";
import { CurrentUser } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { MobileService } from "./mobile.service";

@ApiTags("Mobile Applications & Offline Sync")
@ApiBearerAuth()
@Controller("mobile")
export class MobileController {
  constructor(private readonly mobileService: MobileService) {}

  @Get("bootstrap")
  async bootstrap(@CurrentUser() user: ServerAuthContext) {
    const data = await this.mobileService.getBootstrap(user);
    return { success: true, data };
  }

  @Get("devices")
  async listDevices(@CurrentUser() user: ServerAuthContext) {
    const data = await this.mobileService.listDevices(user);
    return { success: true, data };
  }

  @Post("devices/register")
  async registerDevice(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(registerMobileDeviceSchema)) body: RegisterMobileDeviceInput
  ) {
    const data = await this.mobileService.registerDevice(user, body);
    return { success: true, data };
  }

  @Post("sync/batch")
  async syncBatch(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(mobileSyncBatchSchema)) body: MobileSyncBatchInput
  ) {
    const data = await this.mobileService.processSyncBatch(user, body);
    return { success: true, data };
  }
}
