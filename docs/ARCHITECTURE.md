# Architecture

## Goals

1. Multi-tenant SaaS with org-scoped data access on every query.
2. Clear module boundaries so a lead can assign ownership (Identity / Work / Mentorship / ADR).
3. Production path: Nest API + worker + Postgres + Redis → AWS ECS.

## Runtime (local Phase 4)

```
Next.js (:3000) ──► Nest API (:3001/v1 + /events)
                         │
                    Prisma ──► PostgreSQL (:5433)
                         │
             cache + BullMQ + Socket rooms
                         │
Worker ───────────────── Redis (:6379)
```

## Container rehearsal (`docker-compose.prod.yml`)

Same topology as AWS, on your laptop:

```
web  →  api  →  postgres
         │         redis
       worker ──┘
```

Images: `apps/api/Dockerfile`, `apps/worker/Dockerfile`, `apps/web/Dockerfile`. See `docs/DOCKER.md`.

## Target (Phase 7)

```
CloudFront / Next
      │
     ALB ──► ECS: cascade-api (stateless)
                │
         ┌──────┼──────────┐
         ▼      ▼          ▼
       RDS   Redis     ECS: worker
      Postgres        (BullMQ / SQS)
         │
        S3 uploads · SES email · CloudWatch
```

## Module ownership (team lead story)

| Module | Owns | Primary tables |
|---|---|---|
| Identity | Auth, invites, memberships, refresh rotation | `users`, `organizations`, `memberships`, `invites`, `refresh_tokens` |
| Work | Projects, issues, comments, labels | `projects`, `issues`, `comments`, `labels`, … |
| Mentorship | Mentor links, review requests, reviewer assignments, feedback | `mentorships`, `review_requests`, `review_assignments`, `review_feedback` |
| ADR | Decision records with supersession history | `adrs` |
| Platform | Health, audit, jobs, realtime | `audit_events`, queues, WS |

## Tenancy rule

Every business query includes `organizationId` (and membership role). UI hiding is not security — the API enforces scope.

## Optimistic concurrency

`issues.version` is incremented on update; stale writes fail (interview: lost-update problem).

## Soft delete + audit

User-facing entities carry `deletedAt`. `audit_events` is **append-only** (no updates/deletes in app code).

## Quality gates (Phase 6)

- OpenAPI at `/v1/docs` (Swagger via Nest)
- API e2e (Vitest + Supertest) against Postgres schema `cascade_e2e` + Redis DB 1
- Worker unit tests (Jest); web unit tests (Vitest + Testing Library)
- GitHub Actions: typecheck → lint → test → build with Compose-equivalent Postgres/Redis services
