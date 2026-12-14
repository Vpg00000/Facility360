import {
  Body,
  Controller,
  ForbiddenException,
  NotFoundException,
  Post,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";
import { CurrentUser } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";

const roomTokenSchema = z.object({
  tenantId: z.string().uuid(),
  propertyId: z.string().uuid(),
});

export const ROOM_TOKEN_TTL_SECONDS = 5 * 60;

/**
 * Issues short-lived, narrowly-scoped credentials that the realtime gateway
 * requires before joining tenant/property rooms. The gateway never trusts
 * client-supplied tenant/property IDs — it verifies this signed token.
 */
@ApiTags("Realtime")
@ApiBearerAuth()
@Controller("realtime")
export class RealtimeController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService
  ) {}

  @Post("room-token")
  async issueRoomToken(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(roomTokenSchema)) body: { tenantId: string; propertyId: string }
  ) {
    // 1. Active membership in the requested tenant.
    const member = await this.prisma.withPlatform((tx) =>
      tx.organisationMember.findFirst({
        where: { tenantId: body.tenantId, userId: user.userId, status: "ACTIVE" },
        select: { id: true },
      })
    );
    if (!member) {
      throw new ForbiddenException({
        code: "TENANT_ACCESS_DENIED",
        message: "Not a member of this organisation.",
      });
    }

    // 2. Property must exist in the tenant.
    const property = await this.prisma.withPlatform((tx) =>
      tx.property.findFirst({
        where: { id: body.propertyId, tenantId: body.tenantId },
        select: { id: true },
      })
    );
    if (!property) {
      throw new NotFoundException({
        code: "PROPERTY_NOT_FOUND",
        message: "Property not found in this organisation.",
      });
    }

    // 3. Property-scope check: org-wide users (allowedPropertyIds === null)
    //    may join any property room; scoped users only their properties.
    //    When the JWT context already resolved a tenant, prefer its scope;
    //    otherwise resolve scopes for the requested tenant.
    let allowed: string[] | null = user.allowedPropertyIds;
    if (user.activeTenantId !== body.tenantId) {
      allowed = await this.resolveAllowedPropertyIds(user.userId, body.tenantId);
    }
    if (allowed !== null && !allowed.includes(body.propertyId)) {
      throw new ForbiddenException({
        code: "PROPERTY_ACCESS_DENIED",
        message: "No access to this property.",
      });
    }

    const roomToken = await this.jwtService.signAsync(
      {
        sub: user.userId,
        tid: body.tenantId,
        pid: body.propertyId,
        scope: "rt-room",
        sid: user.sessionId,
      },
      {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        expiresIn: ROOM_TOKEN_TTL_SECONDS,
      }
    );

    return {
      success: true,
      data: {
        roomToken,
        expiresIn: ROOM_TOKEN_TTL_SECONDS,
        room: `tenant:${body.tenantId}:property:${body.propertyId}`,
      },
    };
  }

  private async resolveAllowedPropertyIds(userId: string, tenantId: string) {
    return this.prisma.withPlatform(async (tx) => {
      const assignments = await tx.userRoleAssignment.findMany({
        where: { tenantId, userId },
        include: { scopes: true },
      });
      const scopes = assignments.flatMap((a) => a.scopes);
      const orgWide = scopes.some(
        (s) => s.scopeType === "ORGANISATION" || s.scopeType === "PLATFORM"
      );
      if (orgWide) return null;
      return scopes
        .filter((s) => s.scopeType === "PROPERTY" && s.scopeEntityId)
        .map((s) => s.scopeEntityId as string);
    });
  }
}
