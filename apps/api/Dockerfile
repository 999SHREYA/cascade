# Cascade API — multi-stage image
# Principle: build in a fat stage, run a smaller stage that only needs Node + dist + deps.

FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat openssl
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

# 1) Install deps with only manifests (better layer cache)
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/database/package.json packages/database/
COPY infra/package.json infra/
RUN pnpm install --frozen-lockfile

# 2) Copy source + compile
FROM deps AS build
COPY packages/shared packages/shared
COPY packages/database packages/database
COPY apps/api apps/api
RUN pnpm --filter @cascade/shared build \
  && pnpm --filter @cascade/database generate \
  && pnpm --filter @cascade/database build \
  && pnpm --filter @cascade/api build

# 3) Runtime — same tree for now (pnpm symlinks); optimize with `pnpm deploy` later
FROM base AS runner
ENV NODE_ENV=production
ENV API_PORT=3001
COPY --from=build /app /app
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
