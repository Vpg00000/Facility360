import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

export interface RealtimeEvent {
  type: string;
  tenantId?: string;
  userId?: string;
  userIds?: string[];
  propertyId?: string;
  payload?: Record<string, unknown>;
}

const CHANNEL = "facility360:events";

/**
 * Best-effort publisher for the realtime-gateway. Never throws — realtime
 * delivery is an enhancement over the REST API, not a dependency of it.
 */
@Injectable()
export class RealtimePublisher implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimePublisher.name);
  private client: Redis | null = null;
  private disabled = false;

  constructor(private readonly config: ConfigService) {}

  private get redis(): Redis | null {
    if (this.disabled) return null;
    if (!this.client) {
      try {
        this.client = new Redis({
          host: this.config.get<string>("REDIS_HOST") ?? "localhost",
          port: Number(this.config.get<string>("REDIS_PORT") ?? 6379),
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          retryStrategy: () => null, // don't retry forever; realtime is optional
        });
        this.client.on("error", () => {
          this.disabled = true;
          this.logger.warn("Realtime publisher disabled (Redis unavailable).");
        });
        void this.client.connect().catch(() => {
          this.disabled = true;
        });
      } catch {
        this.disabled = true;
      }
    }
    return this.client;
  }

  publish(event: RealtimeEvent): void {
    const client = this.redis;
    if (!client || this.disabled) return;
    void client.publish(CHANNEL, JSON.stringify(event)).catch(() => {
      this.disabled = true;
    });
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
      this.client = null;
    }
  }
}
