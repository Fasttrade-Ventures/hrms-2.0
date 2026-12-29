FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

# Step 1: Install dependencies
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/domain/package.json ./packages/domain/
COPY packages/platform/package.json ./packages/platform/
COPY packages/db/package.json ./packages/db/
COPY packages/ui/package.json ./packages/ui/
COPY packages/validation/package.json ./packages/validation/
COPY packages/testkit/package.json ./packages/testkit/

RUN pnpm install --frozen-lockfile

# Step 2: Build the application
FROM base AS builder
COPY --from=deps /app ./
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

RUN pnpm --filter @hrms/web build

# Step 3: Production runner
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Copy standalone build and static assets
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public
COPY --from=builder /app/apps/web/vercel.json ./apps/web/vercel.json
COPY --from=builder /app/apps/web/cron-scheduler.mjs ./apps/web/cron-scheduler.mjs
COPY --from=builder /app/apps/web/start-production.mjs ./apps/web/start-production.mjs

EXPOSE 3000

CMD ["node", "apps/web/start-production.mjs"]

