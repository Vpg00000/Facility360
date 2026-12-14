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

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "facility360-realtime" }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server(server, {
  cors: { origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", credentials: true },
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!token || !secret) {
    return next(new Error("UNAUTHORIZED"));
  }
  try {
    const payload = jwt.verify(token, secret) as { sub: string; email: string };
    socket.data.userId = payload.sub;
    return next();
  } catch {
    return next(new Error("INVALID_TOKEN"));
  }
});

const sub = new Redis({ host: redisHost, port: redisPort });
sub.subscribe("facility360:sos", "facility360:gate", "facility360:events");
sub.on("message", (channel, message) => {
  try {
    const evt = JSON.parse(message) as {
      tenantId?: string;
      propertyId?: string;
      userId?: string;
      userIds?: string[];
      type?: string;
    };

    if (channel === "facility360:events") {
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
  socket.on("subscribe:property", (payload: { tenantId: string; propertyId: string }) => {
    if (payload?.tenantId && payload?.propertyId) {
      socket.join(`tenant:${payload.tenantId}:property:${payload.propertyId}`);
    }
  });
});

server.listen(port, () => {
  console.log(`[realtime] Socket.IO gateway listening on ${port}`);
});
