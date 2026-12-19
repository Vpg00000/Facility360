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
const REVOKED_KEY_PREFIX = "rt:revoked:";

/**
 * Best-effort publisher for the realtime-gateway. Never throws — realtime
 * delivery is an enhancement over the REST API, not a dependency of it.
 *
 * Reconnection: bounded exponential backoff so a transient Redis outage does
 * not permanently disable realtime for the process lifetime.
 */
@Injectable()
export class RealtimePublisher implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimePublisher.name);
  private client: Redis | null = null;
  private destroyed = false;
  private connecting: Promise<Redis | null> | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private readonly maxReconnectAttempts: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private lastError: string | null = null;
  private connected = false;

  constructor(private readonly config: ConfigService) {
    this.maxReconnectAttempts = Number(
      this.config.get<string>("REALTIME_REDIS_MAX_RETRIES") ?? 10
    );
    this.baseBackoffMs = Number(
      this.config.get<string>("REALTIME_REDIS_BACKOFF_MS") ?? 1000
    );
    this.maxBackoffMs = Number(
      this.config.get<string>("REALTIME_REDIS_MAX_BACKOFF_MS") ?? 30000
    );
  }

  /** True when the underlying Redis connection is believed to be up. */
  get isConnected(): boolean {
    return this.connected;
  }

  get status(): { connected: boolean; lastError: string | null; reconnectAttempts: number } {
    return {
      connected: this.connected,
      lastError: this.lastError,
      reconnectAttempts: this.reconnectAttempts,
    };
  }

  private get redis(): Redis | null {
    if (this.client) return this.client;
    if (this.reconnectTimer) return null; // reconnect scheduled
    if (this.reconnectAttempts >= this.maxReconnectAttempts) return null;
    void this.connect();
    return null;
  }

  private connect(): Promise<Redis | null> {
    if (this.destroyed) return Promise.resolve(null);
    if (this.connecting) return this.connecting;
    this.connecting = (async () => {
      try {
        const client = new Redis({
          host: this.config.get<string>("REDIS_HOST") ?? "localhost",
          port: Number(this.config.get<string>("REDIS_PORT") ?? 6379),
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          retryStrategy: () => null,
          connectTimeout: 5000,
        });

        client.on("ready", () => {
          this.connected = true;
          this.reconnectAttempts = 0;
          this.lastError = null;
          this.logger.log("Realtime publisher connected to Redis.");
        });
        client.on("end", () => {
          this.connected = false;
        });
        client.on("error", (err) => {
          this.connected = false;
          this.lastError = err.message;
        });
        client.on("close", () => {
          this.connected = false;
          this.scheduleReconnect();
        });

        await client.connect();
        this.client = client;
        return client;
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : String(err);
        this.scheduleReconnect();
        return null;
      } finally {
        this.connecting = null;
      }
    })();
    return this.connecting;
  }

  private scheduleReconnect() {
    if (this.destroyed) return;
    if (this.client) {
      const old = this.client;
      this.client = null;
      void old.quit().catch(() => undefined);
    }
    if (this.reconnectTimer) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.logger.warn(
        `Realtime publisher gave up after ${this.maxReconnectAttempts} reconnect attempts.`
      );
      return;
    }
    const delay = Math.min(
      this.baseBackoffMs * 2 ** this.reconnectAttempts,
      this.maxBackoffMs
    );
    this.reconnectAttempts += 1;
    this.logger.warn(
      `Realtime publisher reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`
    );
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
    this.reconnectTimer.unref?.();
  }

  publish(event: RealtimeEvent): void {
    if (this.destroyed) return;
    const client = this.client ?? null;
    if (!client || !this.connected) {
      void this.connect().then((c) => {
        if (c) void c.publish(CHANNEL, JSON.stringify(event)).catch(() => undefined);
      });
      return;
    }
    void client.publish(CHANNEL, JSON.stringify(event)).catch(() => {
      this.connected = false;
      this.scheduleReconnect();
    });
  }

  /**
   * Revoke realtime access for a session (or a whole user when sessionId is
   * omitted). Writes a short-lived Redis denylist entry the gateway checks on
   * connect, and emits an event so live sockets are disconnected promptly.
   * TTL bounds the denylist to the remaining access-token lifetime.
   */
  revokeSession(userId: string, sessionId: string | null, ttlSeconds: number): void {
    const client = this.client;
    // Session-scoped revocation only blocks that session; a user-wide entry is
    // written solely when the whole account is being revoked (sessionId null).
    const keys: string[] = sessionId
      ? [`${REVOKED_KEY_PREFIX}sid:${sessionId}`]
      : [`${REVOKED_KEY_PREFIX}user:${userId}`];
    const ttl = Math.max(60, Math.min(ttlSeconds, 24 * 60 * 60));

    if (client && this.connected) {
      for (const key of keys) {
        void client.set(key, "1", "EX", ttl).catch(() => undefined);
      }
    }
    this.publish({
      type: "session:revoked",
      userId,
      payload: { sessionId },
    });
  }

  async isSessionRevoked(sessionId: string | null, userId: string): Promise<boolean> {
    const client = this.client;
    if (!client || !this.connected || (!sessionId && !userId)) return false;
    try {
      if (sessionId) {
        const sidHit = await client.get(`${REVOKED_KEY_PREFIX}sid:${sessionId}`);
        if (sidHit) return true;
      }
      const userHit = await client.get(`${REVOKED_KEY_PREFIX}user:${userId}`);
      return Boolean(userHit);
    } catch {
      return false; // fail open for realtime only; REST guard still enforces
    }
  }

  async onModuleDestroy() {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.client) {
      await this.client.quit().catch(() => undefined);
      this.client = null;
    }
  }
}
