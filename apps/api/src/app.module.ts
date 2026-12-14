import path from "path";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { GlobalExceptionFilter } from "./common/http-exception.filter";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { TenantPermissionGuard } from "./common/guards/tenant-permission.guard";
import { PrismaService } from "./common/prisma.service";
import { HealthController } from "./health.controller";
import { AuditService } from "./modules/audit/audit.service";
import { AuthController } from "./modules/auth/auth.controller";
import { AuthService } from "./modules/auth/auth.service";
import { OrganisationsController } from "./modules/organisations/organisations.controller";
import { OrganisationsService } from "./modules/organisations/organisations.service";
import { PlatformController } from "./modules/platform/platform.controller";
import { PlatformService } from "./modules/platform/platform.service";
import { PropertiesController } from "./modules/properties/properties.controller";
import { PropertiesService } from "./modules/properties/properties.service";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        path.resolve(process.cwd(), ".env"),
        path.resolve(process.cwd(), "../../.env"),
      ],
    }),
    JwtModule.register({}),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
  ],
  controllers: [
    HealthController,
    AuthController,
    PlatformController,
    OrganisationsController,
    PropertiesController,
  ],
  providers: [
    PrismaService,
    AuditService,
    AuthService,
    PlatformService,
    OrganisationsService,
    PropertiesService,
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantPermissionGuard },
  ],
})
export class AppModule {}
