import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Request } from "express";
import { z } from "zod";
import {
  AcceptInvitationInput,
  acceptInvitationSchema,
  LoginInput,
  loginSchema,
  RegisterOrganisationInput,
  registerOrganisationSchema,
} from "@facility360/validation";
import { CurrentUser, Public } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { AuthService } from "./auth.service";

const refreshSchema = z.object({ refreshToken: z.string().min(20) });
const mfaCodeSchema = z.object({
  code: z
    .string()
    .regex(/^(\d{6}|[0-9A-Fa-f]{4}-?[0-9A-Fa-f]{4}-?[0-9A-Fa-f]{4})$/),
});

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("register-organisation")
  async registerOrganisation(
    @Body(new ZodValidationPipe(registerOrganisationSchema))
    body: RegisterOrganisationInput,
    @Req() req: Request
  ) {
    const data = await this.authService.registerOrganisation(body, req.ip);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("accept-invitation")
  async acceptInvitation(
    @Body(new ZodValidationPipe(acceptInvitationSchema)) body: AcceptInvitationInput,
    @Req() req: Request
  ) {
    const data = await this.authService.acceptInvitation(
      body,
      req.ip,
      req.headers["user-agent"]
    );
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("login")
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request
  ) {
    const data = await this.authService.login(
      body,
      req.ip,
      req.headers["user-agent"]
    );
    return { success: true, data };
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post("refresh")
  async refresh(
    @Body(new ZodValidationPipe(refreshSchema)) body: { refreshToken: string },
    @Req() req: Request
  ) {
    const data = await this.authService.refresh(
      body.refreshToken,
      req.ip,
      req.headers["user-agent"]
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Post("logout")
  async logout(
    @Body(new ZodValidationPipe(refreshSchema)) body: { refreshToken: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.authService.logout(body.refreshToken, user.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("mfa/setup")
  async setupMfa(@CurrentUser() user: ServerAuthContext) {
    const data = await this.authService.setupMfa(user.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("mfa/enable")
  async enableMfa(
    @Body(new ZodValidationPipe(mfaCodeSchema)) body: { code: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.authService.verifyAndEnableMfa(
      user.userId,
      body.code
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("mfa/disable")
  async disableMfa(
    @Body(new ZodValidationPipe(mfaCodeSchema)) body: { code: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.authService.disableMfa(
      user.userId,
      body.code,
      user.sessionId
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("mfa/recovery-codes")
  async regenerateRecoveryCodes(
    @Body(new ZodValidationPipe(mfaCodeSchema)) body: { code: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.authService.regenerateRecoveryCodes(
      user.userId,
      body.code
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @Get("me")
  async getMe(@CurrentUser() user: ServerAuthContext) {
    const data = await this.authService.getMe(user);
    return { success: true, data };
  }
}
