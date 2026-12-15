import { Injectable } from "@nestjs/common";
import { Prisma } from "@facility360/database";
import { PrismaService } from "../../common/prisma.service";

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: {
    tenantId?: string | null;
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }) {
    await this.prisma.withPlatform(async (tx) => {
      await tx.auditLog.create({
        data: {
          tenantId: params.tenantId ?? null,
          actorId: params.actorId ?? null,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId ?? null,
          metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
          ipAddress: params.ipAddress,
        },
      });
    });
  }
}
