FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @facility360/web build

FROM node:22-alpine AS runner
RUN addgroup -S f360 && adduser -S f360 -G f360
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder --chown=f360:f360 /app ./
USER f360
EXPOSE 3000
CMD ["pnpm", "--filter", "@facility360/web", "start"]
