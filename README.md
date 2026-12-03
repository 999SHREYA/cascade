# Cascade

Multi-tenant **engineering delivery & mentorship** platform — the portfolio project built to cover 4+ YOE interview depth (NestJS, PostgreSQL, Redis, jobs, realtime, AWS).

## Monorepo layout

```
cascade/
├── apps/
│   ├── api/        NestJS REST API (`/v1`)
│   ├── worker/     Background jobs (BullMQ in Phase 4)
│   └── web/        Next.js portal
├── packages/
│   ├── database/   Prisma + PostgreSQL schema + seed
│   └── shared/     Shared Zod schemas / role helpers
├── infra/          AWS CDK (Phase 7)
└── docs/           Architecture, interview map, Express map
```

## Prerequisites

- Node.js 20+
- pnpm 9+
- Docker + Docker Compose (your user must be in the `docker` group)

```bash
# one-time if `docker ps` says permission denied
sudo usermod -aG docker "$USER"
# log out/in, or: newgrp docker
```

## Phase 0 — local bootstrap

```bash
cp .env.example .env
pnpm install
bash scripts/phase0-up.sh   # docker up + migrate deploy + seed
pnpm dev:api
```

Or step by step:

```bash
pnpm docker:up
pnpm db:generate
pnpm db:migrate:deploy   # uses committed migration under packages/database/prisma/migrations
pnpm db:seed
pnpm dev:api
```

Health check: [http://localhost:3001/v1/health](http://localhost:3001/v1/health)

Seed logins (password `Password123!`):

- `admin@cascade.dev` — Org Admin
- `lead@cascade.dev` — Tech Lead
- `dev@cascade.dev` — Developer
- `mentor@cascade.dev` — Mentor

## Scripts

| Command | Purpose |
|---|---|
| `pnpm docker:up` | Start Postgres + Redis |
| `pnpm db:migrate` | Prisma migrate (dev) |
| `pnpm db:seed` | Seed demo org / users / project / issue / label / mentorship / review / ADR |
| `pnpm dev:api` | Nest API on `:3001` |
| `pnpm dev:worker` | BullMQ activity worker |
| `pnpm dev:web` | Next.js on `:3000` |
| `pnpm lint` | ESLint across packages |
| `pnpm typecheck` | TypeScript `--noEmit` across packages |
| `pnpm test` | API e2e (Postgres+Redis) + worker Jest + web Vitest |
| `pnpm docker:build:api` | Build API container image |
| `pnpm docker:prod` | Run full stack via `docker-compose.prod.yml` |
| `pnpm docker:migrate` | Run Prisma migrate inside compose |

OpenAPI UI: [http://localhost:3001/v1/docs](http://localhost:3001/v1/docs)

Docker notes: [docs/DOCKER.md](docs/DOCKER.md)

## Roadmap

| Phase | Focus |
|---|---|
| **0** | Monorepo, Prisma schema, Docker Compose, health stubs ✅ |
| **1** | Identity, JWT/refresh, RBAC, audit ✅ |
| **2** | Projects / issues / comments / indexes ✅ |
| **3** | Mentorship + ADR vault ✅ |
| **4** | Redis cache + BullMQ + WebSockets ✅ |
| **5** | Next.js portal UI ✅ |
| **6** | Tests + CI + OpenAPI ✅ |
| **7** | Docker images + AWS CDK deploy (Dockerfiles ✅, AWS next) |
| **8** | Interview map polish + portfolio case study |

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [Interview topic map](docs/INTERVIEW_MAP.md)
- [Nest → Express map](docs/EXPRESS_MAP.md)
- [CODEOWNERS](docs/CODEOWNERS)
- [ADR 0001](docs/adr/0001-stack-choices.md)
