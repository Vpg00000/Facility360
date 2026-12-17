import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Request, Response } from "express";
import { z } from "zod";
import {
  AcceptInvitationInput,
  acceptInvitationSchema,
  ChangePasswordInput,
  changePasswordSchema,
  CompleteActivationInput,
  completeActivationSchema,
  CompleteEmailVerificationInput,
  completeEmailVerificationSchema,
  ForgotPasswordInput,
  forgotPasswordSchema,
  LoginInput,
  loginSchema,
  MfaChallengeInput,
  mfaChallengeSchema,
  RegisterOrganisationInput,
  registerOrganisationSchema,
  RegistrationDraftSaveInput,
  registrationDraftSaveSchema,
  RegistrationDraftVerifyEmailInput,
  registrationDraftVerifyEmailSchema,
  RenameDeviceInput,
  renameDeviceSchema,
  RequestActivationInput,
  requestActivationSchema,
  ResetPasswordInput,
  resetPasswordSchema,
  StartEmailVerificationInput,
  startEmailVerificationSchema,
  StartPhoneVerificationInput,
  startPhoneVerificationSchema,
  SwitchOrganisationInput,
  switchOrganisationSchema,
  VerifyPhoneOtpInput,
  verifyPhoneOtpSchema,
} from "@facility360/validation";
import { AllowRestrictedTenant, CurrentUser, Public } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { AuthService } from "./auth.service";
import {
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  SessionSecurityService,
} from "./session-security.service";
import { TokenVerificationService } from "./token-verification.service";

const refreshSchema = z.object({ refreshToken: z.string().min(20).optional() });
const mfaCodeSchema = z.object({
  code: z
    .string()
    .regex(/^(\d{6}|[0-9A-Fa-f]{4}-?[0-9A-Fa-f]{4}-?[0-9A-Fa-f]{4})$/),
});

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessionSecurity: SessionSecurityService,
    private readonly tokenVerification: TokenVerificationService
  ) {}

  @Public()
  @Get("tenant-context")
  async getTenantContext(
    @Query("host") queryHost: string | undefined,
    @Req() req: Request
  ) {
    const isProd = process.env.NODE_ENV === "production";
    const host = !isProd && queryHost ? queryHost : (req.headers.host as string | undefined);
    const data = await this.authService.getPublicTenantContext(host);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post("registration-drafts")
  async saveRegistrationDraft(
    @Body(new ZodValidationPipe(registrationDraftSaveSchema))
    body: RegistrationDraftSaveInput
  ) {
    const data = await this.authService.saveRegistrationDraft(body);
    return { success: true, data };
  }

  @Public()
  @Get("registration-drafts/current")
  async getRegistrationDraft(@Query("token") token: string) {
    const data = await this.authService.getRegistrationDraft(token);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("registration-drafts/send-verification")
  async sendDraftVerification(@Body("draftToken") draftToken: string) {
    const data = await this.authService.sendDraftEmailVerification(draftToken);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post("registration-drafts/verify-email")
  async verifyDraftEmail(
    @Body(new ZodValidationPipe(registrationDraftVerifyEmailSchema))
    body: RegistrationDraftVerifyEmailInput
  ) {
    const data = await this.authService.verifyDraftEmail(body);
    return { success: true, data };
  }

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
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const data = await this.authService.acceptInvitation(
      body,
      req.ip,
      req.headers["user-agent"]
    );
    this.sessionSecurity.setAuthCookies(res, data);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 25, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("login")
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const data = await this.authService.login(
      body,
      req.ip,
      req.headers["user-agent"],
      req.headers.host as string | undefined
    );
    this.sessionSecurity.setAuthCookies(res, data);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("mfa/challenge")
  async verifyMfaChallenge(
    @Body(new ZodValidationPipe(mfaChallengeSchema)) body: MfaChallengeInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const data = await this.authService.completeMfaChallenge(
      body,
      req.ip,
      req.headers["user-agent"]
    );
    this.sessionSecurity.setAuthCookies(res, data);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 25, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("refresh")
  async refresh(
    @Body(new ZodValidationPipe(refreshSchema)) body: { refreshToken?: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const refreshToken = body?.refreshToken ?? cookieToken;
    if (!refreshToken) {
      throw new UnauthorizedException({
        code: "MISSING_REFRESH_TOKEN",
        message: "Refresh token is required",
      });
    }
    if (!body?.refreshToken && cookieToken) {
      const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
      const csrfHeader = req.headers["x-csrf-token"] as string | undefined;
      if (csrfCookie && (!csrfHeader || csrfHeader !== csrfCookie)) {
        throw new ForbiddenException({
          code: "INVALID_CSRF_TOKEN",
          message: "Missing or invalid CSRF protection token",
        });
      }
    }
    const data = await this.authService.refresh(
      refreshToken,
      req.ip,
      req.headers["user-agent"]
    );
    this.sessionSecurity.setAuthCookies(res, data);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @HttpCode(HttpStatus.OK)
  @Post("logout")
  async logout(
    @Body(new ZodValidationPipe(refreshSchema)) body: { refreshToken?: string },
    @CurrentUser() user: ServerAuthContext,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const data = await this.authService.logout(
      body?.refreshToken ?? cookieToken,
      user.userId,
      user.sessionId
    );
    this.sessionSecurity.clearAuthCookies(res);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @HttpCode(HttpStatus.OK)
  @Post("logout-all")
  async logoutAll(
    @CurrentUser() user: ServerAuthContext,
    @Res({ passthrough: true }) res: Response
  ) {
    const data = await this.sessionSecurity.revokeAllUserSessions(
      user.userId,
      "USER_LOGOUT_ALL"
    );
    this.sessionSecurity.clearAuthCookies(res);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("mfa/setup")
  async setupMfa(@CurrentUser() user: ServerAuthContext) {
    const data = await this.authService.setupMfa(user.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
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
  @AllowRestrictedTenant()
  @Get("me")
  async getMe(@CurrentUser() user: ServerAuthContext) {
    const data = await this.authService.getMe(user);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @HttpCode(HttpStatus.OK)
  @Post("switch-organisation")
  async switchOrganisation(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(switchOrganisationSchema)) body: SwitchOrganisationInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const data = await this.authService.switchOrganisation(
      user,
      body.tenantId,
      req.ip,
      req.headers["user-agent"]
    );
    this.sessionSecurity.setAuthCookies(res, data);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Get("mfa/status")
  async getMfaStatus(@CurrentUser() user: ServerAuthContext) {
    const data = await this.authService.getMfaStatus(user.userId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @HttpCode(HttpStatus.OK)
  @Post("account/deactivate")
  async deactivateAccount(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(z.object({
      currentPassword: z.string().min(1).max(128),
      reason: z.string().max(500).optional(),
    }))) body: { currentPassword: string; reason?: string },
    @Res({ passthrough: true }) res: Response
  ) {
    const data = await this.authService.deactivateAccount(
      user.userId,
      body.currentPassword,
      body.reason
    );
    this.sessionSecurity.clearAuthCookies(res);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @HttpCode(HttpStatus.OK)
  @Post("change-password")
  async changePassword(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
    @Req() req: Request
  ) {
    const data = await this.authService.changePassword(
      user.userId,
      user.sessionId,
      body,
      req.ip
    );
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("forgot-password")
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
    @Req() req: Request
  ) {
    const data = await this.tokenVerification.forgotPassword(body.identifier, req.ip);
    return { success: true, data };
  }

  @Public()
  @Get("reset-password/validate")
  async validateResetToken(@Query("token") token: string) {
    const data = await this.tokenVerification.validateResetToken(token ?? "");
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("reset-password")
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @Req() req: Request
  ) {
    const data = await this.tokenVerification.resetPassword(body, req.ip);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("activation/request")
  async requestActivation(
    @Body(new ZodValidationPipe(requestActivationSchema)) body: RequestActivationInput,
    @Req() req: Request
  ) {
    const data = await this.tokenVerification.requestActivationResend(body.email, req.ip);
    return { success: true, data };
  }

  @Public()
  @Get("activation/validate")
  async validateActivationToken(@Query("token") token: string) {
    const data = await this.tokenVerification.validateActivationToken(token ?? "");
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("activation/complete")
  async completeActivation(
    @Body(new ZodValidationPipe(completeActivationSchema)) body: CompleteActivationInput,
    @Req() req: Request
  ) {
    const data = await this.tokenVerification.completeActivation(body, req.ip);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("email-verification/start")
  async startEmailVerification(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(startEmailVerificationSchema)) body: StartEmailVerificationInput
  ) {
    const data = await this.tokenVerification.startEmailVerification(user.userId, body.email);
    return { success: true, data };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("email-verification/complete")
  async completeEmailVerification(
    @Body(new ZodValidationPipe(completeEmailVerificationSchema))
    body: CompleteEmailVerificationInput,
    @Req() req: Request
  ) {
    const data = await this.tokenVerification.completeEmailVerification(body.token, req.ip);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("phone-verification/start")
  async startPhoneVerification(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(startPhoneVerificationSchema)) body: StartPhoneVerificationInput,
    @Req() req: Request
  ) {
    const data = await this.tokenVerification.startPhoneVerification(
      user.userId,
      body.phone,
      req.ip
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post("phone-verification/verify")
  async verifyPhoneOtp(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(verifyPhoneOtpSchema)) body: VerifyPhoneOtpInput,
    @Req() req: Request
  ) {
    const data = await this.tokenVerification.verifyPhoneOtp(user.userId, body, req.ip);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Get("sessions")
  async listSessions(@CurrentUser() user: ServerAuthContext) {
    const data = await this.sessionSecurity.listUserSessions(user.userId, user.sessionId);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Post("sessions/revoke-other")
  async revokeOtherSessions(@CurrentUser() user: ServerAuthContext) {
    const data = await this.sessionSecurity.revokeAllUserSessions(
      user.userId,
      "REVOKE_OTHER_SESSIONS",
      user.sessionId
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Delete("sessions/:sessionId")
  async revokeSession(
    @CurrentUser() user: ServerAuthContext,
    @Param("sessionId", new ParseUUIDPipe()) sessionId: string
  ) {
    const data = await this.sessionSecurity.revokeSpecificSession(
      user.userId,
      sessionId,
      user.userId
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Patch("sessions/:sessionId/device")
  async renameDevice(
    @CurrentUser() user: ServerAuthContext,
    @Param("sessionId", new ParseUUIDPipe()) sessionId: string,
    @Body(new ZodValidationPipe(renameDeviceSchema)) body: RenameDeviceInput
  ) {
    const data = await this.sessionSecurity.renameSessionDevice(
      user.userId,
      sessionId,
      body.deviceName
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @AllowRestrictedTenant()
  @Get("security-events")
  async getSecurityEvents(@CurrentUser() user: ServerAuthContext) {
    const data = await this.sessionSecurity.listSecurityEvents(user.userId);
    return { success: true, data };
  }
}
