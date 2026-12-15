import { BadRequestException, Body, Controller, Delete, Get, Headers, Param, Patch, Post, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import { PERMISSIONS } from "@facility360/permissions";
import {
  ActivateAddonInput,
  activateAddonSchema,
  CreateCheckoutInput,
  createCheckoutSchema,
  UpdateWhiteLabelInput,
  updateWhiteLabelSchema,
  VerifyPaymentInput,
  verifyPaymentSchema,
} from "@facility360/validation";
import { AllowRestrictedTenant, CurrentUser, Public, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { SaasService } from "./saas.service";

@ApiTags("SaaS Subscriptions, Entitlements & Razorpay Billing")
@Controller("subscriptions")
export class SubscriptionsController {
  constructor(private readonly saasService: SaasService) {}

  @Public()
  @Get("plans")
  async listPlans() {
    const data = await this.saasService.listPlansAndAddons();
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_READ)
  @Get("current")
  async getCurrent(@CurrentUser() user: ServerAuthContext) {
    const data = await this.saasService.getCurrentSubscriptionOverview(user);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_MANAGE)
  @Post("checkout")
  async createCheckout(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createCheckoutSchema)) body: CreateCheckoutInput
  ) {
    const data = await this.saasService.createCheckoutOrder(user, body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_MANAGE)
  @Post("verify-payment")
  async verifyPayment(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(verifyPaymentSchema)) body: VerifyPaymentInput
  ) {
    const data = await this.saasService.verifyCheckoutPayment(user, body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_MANAGE)
  @Post("addons")
  async activateAddon(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(activateAddonSchema)) body: ActivateAddonInput
  ) {
    const data = await this.saasService.activateAddon(user, body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_MANAGE)
  @Delete("addons/:code")
  async deactivateAddon(
    @CurrentUser() user: ServerAuthContext,
    @Param("code") code: string
  ) {
    const data = await this.saasService.deactivateAddon(user, code);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_MANAGE)
  @Patch("white-label")
  async updateWhiteLabel(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(updateWhiteLabelSchema)) body: UpdateWhiteLabelInput
  ) {
    const data = await this.saasService.updateWhiteLabelBranding(user, body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_READ)
  @Post("usage-snapshot")
  async recordUsage(@CurrentUser() user: ServerAuthContext) {
    const data = await this.saasService.recordCurrentUsageSnapshot(user);
    return { success: true, data };
  }

  @Public()
  @Post("webhooks/razorpay")
  async razorpayWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers("x-razorpay-signature") signatureHeader: string | undefined,
    @Body()
    body: {
      id?: string;
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            currency?: string;
            error_description?: string;
          };
        };
      };
    }
  ) {
    // D09: signature verification requires the exact raw request bytes.
    if (!req.rawBody) {
      throw new BadRequestException("Raw request body is required for webhook verification.");
    }
    const rawPayload = req.rawBody.toString("utf8");
    const data = await this.saasService.handleRazorpayWebhook(
      rawPayload,
      signatureHeader,
      body
    );
    return { success: true, data };
  }
}
