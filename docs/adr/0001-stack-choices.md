# ADR 0001: Stack choices for Cascade

- **Status:** Accepted
- **Date:** 2026-03-29
- **Author:** Tech Lead (Cascade)

## Context

Need one project that covers 4+ YOE interview depth: modular backend, relational data, caching/jobs, AWS deploy, and clear team ownership. Current company uses MySQL; interviews expect strong relational skills. Express is still common; Nest teaches structure companies probe at mid/senior level.

## Decision

- **NestJS** for the API (Express adapter underneath)
- **PostgreSQL + Prisma** for persistence and migrations (raw SQL where useful)
- **Redis + BullMQ** for cache and jobs (Phase 4)
- **Next.js** for the portal
- **AWS CDK → ECS/RDS/Redis/S3** for production (Phase 7)

## Consequences

- Faster path to module boundaries and guards/pipes that map to interview answers
- Must keep `docs/EXPRESS_MAP.md` sharp so Express whiteboard questions stay easy
- Prisma speeds delivery; we still practice indexes/transactions/EXPLAIN in Phase 2
