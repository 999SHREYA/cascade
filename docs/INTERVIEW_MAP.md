# Interview topic → Cascade feature

Use this as your study script. As phases land, links get more specific.

| Topic | Where it lives / will live | Sample prompt |
|---|---|---|
| Relational modeling | `packages/database/prisma/schema.prisma` | Design multi-tenant issues + memberships |
| Indexes / EXPLAIN | Issue/project indexes in schema; `work/work.service.ts` queries | Why composite `(project_id, status, priority)`? |
| Transactions | `WorkService.createIssue` | Assign two users atomically |
| Optimistic locking | `WorkService.updateIssue` + `issues.version` | Two leads edit same issue |
| Soft delete | `deletedAt` fields | Recover vs hard delete |
| Audit trail | `audit_events` | Immutable security log |
| JWT + refresh rotation | `identity/auth/auth.service.ts` | Steal refresh token — what happens? |
| RBAC | `OrgRolesGuard` + `MinRole` + memberships | Tech Lead vs Viewer on same org |
| 404 vs 403 tenancy | `OrgRolesGuard` | Why hide org existence? |
| Audit trail writes | `AuditService` on login/invite/role change | Immutable security log |
| Nest modules / DI | `apps/api` | Why modules over one `app.js`? |
| Express familiarity | `docs/EXPRESS_MAP.md` | Rewrite login as Express |
| Caching | `platform/cache.service.ts` + cached work/mentorship queries | Cache-aside for project board |
| Queues / retries / DLQ | `platform/jobs.service.ts` + `apps/worker/src/main.ts` | Email failed 3 times |
| WebSockets | `platform/realtime.gateway.ts` | Scale WS across 3 API pods |
| CRUD depth without chaos | `work/work.controller.ts` + `work/work.service.ts` | How do you keep a growing module readable? |
| SPA auth + same-origin proxy | `apps/web` + Next `/api` rewrite | Access token in memory, refresh cookie path |
| Mentorship domain design | `mentorship/mentorship.service.ts` | How do mentors, mentees, and reviews connect? |
| Decision records / ADRs | `mentorship/mentorship.service.ts` + `adrs` table | How would you preserve architecture history? |
| Status workflows | review feedback -> review status transitions | When does a review become approved vs changes requested? |
| Pagination | shared `paginationQuerySchema` | Cursor vs offset |
| File uploads | S3 signed URLs Phase 4/7 | Why not upload through API body forever? |
| Testing | `apps/api/test/app.e2e-spec.ts`, `apps/worker/**/*.spec.ts`, `apps/web/**/*.test.ts(x)` | Integration test with Postgres |
| CI/CD | `.github/workflows/ci.yml` | What blocks merge? |
| OpenAPI | `/v1/docs` via `create-app.ts` | How do you keep API contracts discoverable? |
| Docker | `docker-compose.yml` | Local parity with prod |
| AWS deploy | `infra/` Phase 7 | Draw ECS + RDS + Redis |
| System design | `docs/ARCHITECTURE.md` | Design Linear-like SaaS |
| Leadership | CODEOWNERS, ADRs, mentorship module | How do you split work across 3 devs? |

## Seed story for behavioral / lead questions

Demo org `acme` ships with Admin / Tech Lead / Developer / Mentor, one project `CAS`, issue `#1`, a mentorship link, a sample review request, and ADR 0001 — walk the same narrative you would use with a real team.
