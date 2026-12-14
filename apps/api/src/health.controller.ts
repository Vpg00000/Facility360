import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Public } from "./common/decorators";
import { PrismaService } from "./common/prisma.service";

@ApiTags("Health")
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async getHealth() {
    await this.prisma.client.$queryRaw`SELECT 1`;
    return {
      status: "ok",
      service: "facility360-api",
      version: "v1",
      database: "connected",
      timestamp: new Date().toISOString(),
    };
  }
}
