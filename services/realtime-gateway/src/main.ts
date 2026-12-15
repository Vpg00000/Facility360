import http from "http";
import jwt from "jsonwebtoken";
import Redis from "ioredis";
import { Server } from "socket.io";

// Load repo-root .env when running locally (no dotenv dep; Node >=20.12).
for (const envPath of [".env", "../../.env", "../../../.env"]) {
  try {
    process.loadEnvFile?.(envPath);
    break;
  } catch {
    // try next candidate
  }
}

const port = Number(process.env.REALTIME_PORT ?? 4100);
const redisHost = process.env.REDIS_HOST ?? "localhost";
const redisPort = Number(process.env.REDIS_PORT ?? 6379);
const jwtSecret = process.env.JWT_ACCESS_SECRET;
const jwtIssuer = process.env.JWT_ISSUER ?? "facility360-api";
const jwtAudience = process.env.JWT_AUDIENCE ?? "facility360-clients";
const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
const revokedPrefix = "rt:revoked:";

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "ok",
        service: "facility360-realtime",
        redis: sub.status,
      })
    );
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server(server, {
  cors: { origin: webOrigin, credentials: true },
});

// Subscriber connection for pub/sub fan-out.
const sub = new Redis({ host: redisHost, port: redisPort });
// Separate connection for denylist lookups (subscriber mode forbids GET).
const kv = new Redis({ host: redisHost, port: redisPort });
kv.on("error", (err) => console.error("[realtime] Redis kv error:", err.message));

interface AccessPayload {
  sub: string;
  email?: string;
  sid?: string;
  scope?: string;
  tid?: string;
  pid?: string;
}

function verifyToken(token: string, expectedScope?: string): AccessPayload | null {
  if (!jwtSecret) return null;
  try {
    const options = expectedScope
      ? undefined
      : { issuer: jwtIssuer, audience: jwtAudience };
    const payload = jwt.verify(token, jwtSecret, options) as AccessPayload;
    if (expectedScope && payload.scope !== expectedScope) return null;
    return payload;
  } catch {
    return null;
  }
}

function readCookieToken(cookieHeader: string | undefined, name = "f360_at"): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

async function isRevoked(payload: AccessPayload): Promise<boolean> {
  try {
    if (payload.sid) {
      const hit = await kv.get(`${revokedPrefix}sid:${payload.sid}`);
      if (hit) return true;
    }
    const userHit = await kv.get(`${revokedPrefix}user:${payload.sub}`);
    return Boolean(userHit);
  } catch {
    return false; // Redis blip must not take down realtime; REST still enforces
  }
}

io.use(async (socket, next) => {
  const token =
    (socket.handshake.auth?.token as string | undefined) ??
    readCookieToken(socket.handshake.headers.cookie);
  if (!token || !jwtSecret) {
    return next(new Error("UNAUTHORIZED"));
  }
  const payload = verifyToken(token);
  if (!payload?.sub) {
    return next(new Error("INVALID_TOKEN"));
  }
  if (await isRevoked(payload)) {
    return next(new Error("SESSION_REVOKED"));
  }
  socket.data.userId = payload.sub;
  socket.data.sid = payload.sid;
  socket.data.accessPayload = payload;
  return next();
});

sub.subscribe("facility360:sos", "facility360:gate", "facility360:events");

sub.on("message", (channel, message) => {
  try {
    const evt = JSON.parse(message) as {
      type?: string;
      tenantId?: string;
      propertyId?: string;
      userId?: string;
      userIds?: string[];
      payload?: { sessionId?: string | null };
    };

    if (channel === "facility360:events") {
      // Session revocation: disconnect matching live sockets immediately.
      if (evt.type === "session:revoked" && evt.userId) {
        const sid = evt.payload?.sessionId ?? null;
        for (const socket of io.sockets.sockets.values()) {
          if (socket.data.userId !== evt.userId) continue;
          if (sid && socket.data.sid && socket.data.sid !== sid) continue;
          socket.disconnect(true);
        }
        return;
      }
      // Route to user-scoped rooms; never broadcast cross-user payloads broadly.
      const targets = new Set<string>([
        ...(evt.userId ? [evt.userId] : []),
        ...(evt.userIds ?? []),
      ]);
      for (const uid of targets) {
        io.to(`user:${uid}`).emit(evt.type ?? "event", evt);
      }
      return;
    }

    if (evt.tenantId && evt.propertyId) {
      io.to(`tenant:${evt.tenantId}:property:${evt.propertyId}`).emit(channel, evt);
    }
  } catch {
    // ignore malformed events
  }
});

io.on("connection", (socket) => {
  const userId = socket.data.userId as string | undefined;
  if (userId) {
    void socket.join(`user:${userId}`);
  }

  // Property rooms require a short-lived server-issued room token —
  // client-supplied tenant/property IDs alone are never sufficient.
  socket.on(
    "subscribe:property",
    async (payload: { tenantId?: string; propertyId?: string; roomToken?: string }) => {
      const accessPayload = socket.data.accessPayload as AccessPayload | undefined;
      if (accessPayload && (await isRevoked(accessPayload))) {
        socket.emit("subscribe:error", { code: "SESSION_REVOKED" });
        socket.disconnect(true);
        return;
      }
      const claims = payload?.roomToken ? verifyToken(payload.roomToken, "rt-room") : null;
      if (
        !claims?.tid ||
        !claims?.pid ||
        claims.tid !== payload?.tenantId ||
        claims.pid !== payload?.propertyId ||
        claims.sub !== socket.data.userId
      ) {
        socket.emit("subscribe:error", { code: "ROOM_TOKEN_INVALID" });
        return;
      }
      void socket.join(`tenant:${claims.tid}:property:${claims.pid}`);
      socket.emit("subscribe:ok", {
        room: `tenant:${claims.tid}:property:${claims.pid}`,
      });
    }
  );
});

server.listen(port, () => {
  console.log(`[realtime] Socket.IO gateway listening on ${port}`);
});

sub.on("ready", () => console.log("[realtime] Redis subscriber ready"));
sub.on("close", () => console.warn("[realtime] Redis subscriber connection closed"));
sub.on("error", (err) => console.error("[realtime] Redis subscriber error:", err.message));
