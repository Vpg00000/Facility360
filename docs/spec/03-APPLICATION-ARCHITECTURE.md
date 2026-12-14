# STEP 3: Application Architecture & Technology Stack

## 1. Architectural Strategy: Modular Monolith First

FACILITY360 adopts an **API-first Modular Monolith** in NestJS backed by PostgreSQL + Prisma, Redis + BullMQ, and S3-compatible object storage. All web portals and React Native mobile apps consume the exact same versioned REST API (`/api/v1/*`) and WebSocket gateway—zero business logic is duplicated on clients.

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        W1["Next.js Web App (apps/web)<br/>Super Admin | Org Admin | Property Admin | Customer/Office Portal"]
        M1["Expo Mobile: Customer & Resident App<br/>(apps/mobile/customer-app)"]
        M2["Expo Mobile: Workforce & Guard App<br/>(apps/mobile/workforce-app)"]
    end

    subgraph Edge["Edge & Security Layer"]
        CDN["CloudFront / CDN + WAF + TLS 1.3"]
        RL["Rate Limiter (Redis) + CORS + Helmet"]
    end

    subgraph Core["NestJS Modular Monolith (apps/api)"]
        GW["REST Controllers (/api/v1/*) + OpenAPI + WebSocket Gateway"]
        AUTH["Auth, MFA, Session & RBAC Guards"]
        TENANT["Tenant Context & Entitlement Interceptor"]
        DOMAINS["Domain Modules:<br/>Platform | Tenancy | Property | Occupant | Visitor | Helpdesk<br/>Maintenance | Housekeeping | Workforce | Asset | Contract<br/>Vendor | Procurement | Finance/GST | Events | Amenities | Security<br/>Utilities | Documents | Notifications | Support | AI"]
        JOBS["BullMQ Producers & Workers (services/background-workers)"]
    end

    subgraph Data["Data & Infrastructure Layer"]
        PG["PostgreSQL 17 + Prisma ORM + Row-Level Security (RLS)"]
        RD["Redis 7 (Cache, Sessions, Locks, Queues)"]
        S3["S3-Compatible Object Storage (Private Buckets + Signed URLs)"]
        EXT["External Providers:<br/>Razorpay | FCM | SES/SMTP | SMS/WhatsApp | AI LLM Gateway"]
    end

    Clients --> CDN --> RL --> GW
    GW --> AUTH --> TENANT --> DOMAINS
    DOMAINS --> PG
    DOMAINS --> RD
    DOMAINS --> S3
    DOMAINS --> JOBS
    JOBS --> PG
    JOBS --> RD
    JOBS --> EXT
```

---

## 2. Monorepo Structure (Aligned with Existing Scaffold)

Building directly upon the existing repository (`apps/web`, `apps/api`, `infra/docker-compose.yml`, `pnpm-workspace.yaml`):

```text
facility360/
├── apps/
│   ├── web/                       # Next.js 15 (App Router, PWA-ready) unified web app with strict route-group portals:
│   │   ├── app/(auth)/            # Login, Register, Org Onboarding, MFA, Property/Org Switcher
│   │   ├── app/(super-admin)/     # Facility360 Platform Super Admin Portal
│   │   ├── app/(org-admin)/       # Organisation Admin Portal (e.g., UVG HQ)
│   │   ├── app/(property-admin)/  # Property / Building / Society / Workplace Admin Portal
│   │   └── app/(portal)/          # Resident, Tenant, Office Employee & Event Organiser Portal
│   ├── api/                       # NestJS 10 Modular Monolith (/api/v1 + Swagger + WebSockets)
│   └── mobile/
│       ├── customer-app/          # React Native + Expo (Resident / Tenant / Office Employee)
│       └── workforce-app/         # React Native + Expo (Technician / Supervisor / Housekeeping / Guard)
├── services/
│   └── background-workers/        # Standalone BullMQ worker process sharing @facility360/database & domain services
├── packages/
│   ├── database/                  # Prisma schema, migrations, RLS helpers, seeders (including UVG seed)
│   ├── shared-types/              # Shared DTO types, enums, API error codes, role constants
│   ├── validation/                # Shared Zod schemas (used by Next.js forms, Mobile, and API)
│   ├── permissions/               # RBAC permission constants, scope evaluators
│   ├── tenancy/                   # Tenant context types, hierarchy path helpers
│   ├── billing/                   # Effective-dated GST calculator, entitlement evaluator, Razorpay types
│   ├── notifications/             # Channel abstractions & template helpers
│   ├── integrations/              # Pluggable provider interfaces (Razorpay, S3, WhatsApp, Email, Maps)
│   ├── configuration/             # Locale (en-IN, hi-IN), currency (INR), date/timezone utils
│   └── ui/                        # Facility360 Design System components (shadcn/ui + Tailwind tokens)
├── infra/
│   ├── docker-compose.yml         # Local Postgres 17, Redis 7, MinIO (S3 local)
│   ├── docker/                    # Production Dockerfiles (api, web, workers)
│   ├── cloud/                     # Terraform / IaC (AWS ECS/EKS, RDS, ElastiCache, S3, CloudFront)
│   ├── ci-cd/                     # GitHub Actions (lint, typecheck, unit, integration, e2e, build)
│   └── monitoring/                # Prometheus, Grafana, OpenTelemetry, Loki configs
├── docs/
│   ├── ARCHITECTURE.md            # Baseline decisions (preserved)
│   ├── ROADMAP.md                 # High-level milestones (preserved)
│   ├── SECURITY.md                # Security baseline (preserved)
│   └── spec/                      # Detailed STEP 1–12 specifications
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

> **Architectural Rationale for `apps/web` Route Groups vs. 4 Separate Next.js Apps:**  
> Maintaining one Next.js 15 application (`apps/web`) with isolated route groups (`(super-admin)`, `(org-admin)`, `(property-admin)`, `(portal)`), distinct layouts, role-specific navigation configs, and optional subdomain/host middleware routing (`admin.facility360.in`, `org.facility360.in`, `app.facility360.in`) eliminates 4x build overhead and allows seamless multi-property/multi-role switching under one session while keeping bundle code-splitting strict per route group. It can still be deployed or split later if needed.

---

## 3. Technology Stack Summary

| Layer | Technology | Rationale |
|---|---|---|
| **Web Frontend** | Next.js 15, React 19, TypeScript, Tailwind CSS, shadcn/ui (Radix), React Hook Form, Zod, TanStack Query v5, Zustand, Recharts, FullCalendar, next-pwa | SSR/RSC performance, accessible UI primitives, shared Zod validation, offline-capable PWA |
| **Mobile Apps** | React Native, Expo (SDK 52+), TypeScript, Expo Router, Expo Camera/Barcode/Location/LocalAuth, SQLite/WatermelonDB (offline queue) | Single React/TS mobile ecosystem across iOS & Android smartphones and tablets |
| **Backend API** | Node.js 22 LTS, NestJS 10, TypeScript, Passport/JWT, Zod/class-validator, Swagger/OpenAPI, Socket.IO | Strong DI, clean module boundaries, strict typing, real-time events |
| **Async Workers** | BullMQ + Redis 7 | Reliable retries, cron schedules (PM generation, billing runs, SLA timers), webhook processing |
| **Primary Database** | PostgreSQL 17 + Prisma ORM + PostgreSQL RLS | ACID transactions, JSONB for dynamic configs, full-text search, tenant RLS defense-in-depth |
| **Object Storage** | AWS S3 (MinIO locally in Docker) | Private buckets, server-side encryption, short-lived pre-signed upload/download URLs |
| **Payments** | Razorpay (Subscriptions, Payment Links, Orders, Refunds, Webhooks) behind `PaymentGatewayAdapter` | India-first UPI/Cards/Netbanking/eMandate support with provider portability |
| **Observability** | Pino structured JSON logs, OpenTelemetry, Sentry, Prometheus/Grafana | Request correlation (`requestId`, `tenantId`, `userId`—never PII/secrets) |

---

## 4. Kubernetes Fault Isolation & Evolution to Separate Services

To guarantee **high availability, smooth performance under partial failure, and strict security** while honoring the **Modular Monolith First** rule (Part 3.3 & Part 25 Rule 9):

### Runtime Process Isolation (Kubernetes Deployments)
Even in Phase 1, the system deploys as **independent, auto-scaling Kubernetes Deployments** so an issue in one workload never takes down the rest of the platform:

1. **`web` Deployment (`apps/web`):** Serves the Next.js UI. Multi-replica behind Ingress/CDN. If API is degraded, cached pages and graceful fallback UI remain responsive.
2. **`api` Deployment (`apps/api`):** Stateless NestJS Core API running across multiple Availability Zones (`replicas >= 2` + HPA + PodDisruptionBudget). If one pod fails `/api/v1/health/ready`, Kubernetes isolates and restarts it with zero user downtime.
3. **`workers` Deployment (`services/background-workers`):** Separate BullMQ process handling notifications (Email/SMS/WhatsApp/Push), PDF/CSV exports, PM schedule runs, and Razorpay webhook retries. **If heavy reporting or a messaging provider spike crashes a worker, the live API, Gate/Visitor app, and Resident portal stay 100% online and fast.**
4. **`ai-gateway` / `realtime` (Optional Isolated Deployments in Phase 3+/8):** WebSocket gate/SOS gateway and AI LLM proxy run as separate pods with strict timeouts and circuit breakers so external LLM latency never blocks core property operations.

### Security & Resilience Controls on Kubernetes
- **Kubernetes NetworkPolicies:** Default-deny pod traffic; only `api` and `workers` pods may reach PostgreSQL and Redis; `web` can only reach `api`.
- **Circuit Breakers & Graceful Degradation:** External providers (Razorpay, WhatsApp, SMS, Maps, LLM) are wrapped in timeouts + circuit breakers + BullMQ dead-letter queues.
- **Clean Extraction Boundary:** Every domain inside `apps/api` communicates strictly via internal service interfaces and domain events (no cross-domain raw table joins). High-scale domains (e.g., `notifications`, `visitors/gate`, `finance`, `ai`) can be extracted into standalone Kubernetes microservices later without rewriting business logic.

