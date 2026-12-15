import "reflect-metadata";
import crypto from "crypto";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { NextFunction, Request, Response } from "express";
import { AppModule } from "./app.module";

async function bootstrap() {
  // rawBody is required for Razorpay webhook signature verification (D09)
  const app = await NestFactory.create(AppModule, { rawBody: true });

  app.use(helmet());
  app.use(cookieParser());
  app.use((req: Request & { requestId?: string }, res: Response, next: NextFunction) => {
    const reqId = (req.headers["x-request-id"] as string) || crypto.randomUUID();
    req.requestId = reqId;
    res.setHeader("X-Request-Id", reqId);
    next();
  });

  app.setGlobalPrefix("api/v1");
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Tenant-Id",
      "X-Property-Id",
      "X-CSRF-Token",
      "Idempotency-Key",
      "X-Request-Id",
    ],
  });

  if (process.env.NODE_ENV !== "production") {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("FACILITY360 API")
      .setDescription("One Platform. Every Property. Complete Facility Management.")
      .setVersion("1.0")
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("api/v1/docs", app, document);
  }

  app.enableShutdownHooks();
  await app.listen(Number(process.env.API_PORT ?? 4000));
}
bootstrap();
