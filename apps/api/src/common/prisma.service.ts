import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import {
  Prisma,
  prisma,
  withPlatformContext,
  withTenantContext,
  withUserContext,
} from "@facility360/database";

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly client = prisma;

  async onModuleInit() {
    await this.client.$connect();
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
  }

  withTenant<T>(
    tenantId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    userId?: string
  ): Promise<T> {
    return withTenantContext(tenantId, fn, userId);
  }

  withUser<T>(
    userId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return withUserContext(userId, fn);
  }

  withPlatform<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return withPlatformContext(fn);
  }
}
