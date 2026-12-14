FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/web/package.json ./apps/web/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json
COPY services/realtime-gateway/package.json ./services/realtime-gateway/package.json
COPY services/background-workers/package.json ./services/background-workers/package.json
RUN pnpm install --frozen-lockfile
COPY apps/web ./apps/web
RUN NODE_ENV=production pnpm --filter @facility360/web build

FROM node:22-alpine AS runner
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
RUN addgroup -S f360 && adduser -S f360 -G f360
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder --chown=f360:f360 /app ./
USER f360
EXPOSE 3000
CMD ["pnpm", "--filter", "@facility360/web", "start"]
