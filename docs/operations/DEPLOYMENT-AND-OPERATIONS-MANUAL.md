# FACILITY360 — Deployment & Operations Manual

**Owner:** Facility360 Technologies Private Limited  
**Product:** FACILITY360 Multi-Tenant Property & Integrated Facility Management SaaS  

---

## 1. Runtime Services & Fault Isolation
FACILITY360 deploys as four independently scalable, fault-isolated runtime workloads backed by PostgreSQL 17, Redis 7, and S3-compatible object storage:

| Service | Package / Path | Port | Responsibility | Health Probe |
|---|---|---|---|---|
| **Web Portal** | `apps/web` | `3000` | Next.js 15 responsive portals (`/super-admin`, `/org-admin`, `/property-admin`, `/workforce`, `/portal`) | `GET /login` |
| **API Core** | `apps/api` | `4000` | NestJS modular monolith REST API (`/api/v1/*`), Swagger docs (`/api/v1/docs`), PostgreSQL RLS enforcement | `GET /api/v1/health` |
| **Realtime Gateway** | `services/realtime-gateway` | `4100` | Isolated Socket.IO + Redis Pub/Sub live notifications, visitor alerts & SOS broadcasts | `GET /health` |
| **Background Workers** | `services/background-workers` | `4200` | Isolated BullMQ workers for Preventive Maintenance (PM) work order sweeps & queued notifications | `GET /health` |

## 2. Environment Variables (Secrets Management)
Never commit real credentials to Git. Configure secrets via AWS Secrets Manager / Kubernetes SealedSecrets:
- `DATABASE_URL` — PostgreSQL 17 connection string (using an app role WITHOUT `BYPASSRLS`)
- `REDIS_URL` — Redis 7 endpoint for BullMQ, rate limiting & Socket.IO adapter
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` — minimum 32+ random hex bytes
- `MFA_ENCRYPTION_KEY` — 64-char hex (32-byte AES-256-GCM key for TOTP secrets)
- `RAZORPAY_KEY_SECRET` & `RAZORPAY_WEBHOOK_SECRET` — payment verification & webhook HMAC secrets
- `NEXT_PUBLIC_API_URL` — API base URL used by `apps/web`

## 3. Local Bring-Up Runbook
```bash
# 1. Start PostgreSQL 17 & Redis 7
docker compose -f infra/docker-compose.yml up -d postgres redis

# 2. Install workspace packages & generate Prisma client
pnpm install
pnpm --filter @facility360/database db:generate

# 3. Apply all Phase 1–8 migrations + Row-Level Security (RLS) policies
set -a && source .env && set +a
pnpm --filter @facility360/database db:migrate
pnpm --filter @facility360/database db:seed

# 4. Build & start services
pnpm --filter @facility360/api build
NODE_ENV=production pnpm --filter @facility360/web build
pnpm --filter @facility360/api start
```

## 4. Kubernetes & AWS Cloud Deployment
- **Terraform IaC:** `infra/cloud/terraform/main.tf` provisions Multi-AZ VPC, private EKS subnets, encrypted RDS PostgreSQL 17, ElastiCache Redis 7, and KMS-encrypted S3 storage (`ap-south-1` Mumbai).
- **Kubernetes Manifests:** `infra/k8s/security-and-ha.yaml` configures `NetworkPolicy` default-deny/allow-list rules, `HorizontalPodAutoscaler` (`minReplicas: 2`), `PodDisruptionBudget`, non-root read-only root filesystem contexts, and Liveness/Readiness probes.
- **Docker Images:** `infra/docker/api.Dockerfile`, `web.Dockerfile`, `realtime.Dockerfile`, `workers.Dockerfile`.

## 5. Production Pre-Deployment Checklist
1. Verify `pnpm typecheck`, `nest build`, `next build`, and `pnpm --filter @facility360/api test` (13/13 suites) pass in CI.
2. Verify PostgreSQL application DB role does **not** hold `SUPERUSER` or `BYPASSRLS` privileges.
3. Rotate `JWT_*`, `MFA_ENCRYPTION_KEY`, and Razorpay webhook secrets per environment (`dev`, `staging`, `production`).
4. Confirm CloudWatch / Prometheus alerts monitor `/api/v1/health`, `/health` on `:4100`/`:4200`, failed payment webhooks, and DB connection saturation.
