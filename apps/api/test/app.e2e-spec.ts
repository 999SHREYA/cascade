import { execSync } from "node:child_process";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createApp } from "../src/create-app";

describe("Cascade API e2e", () => {
  let app: INestApplication;
  const suffix = `${Date.now()}`;
  const password = "Password123!";
  const leadEmail = `lead-${suffix}@cascade.test`;
  const viewerEmail = `viewer-${suffix}@cascade.test`;
  const outsiderEmail = `out-${suffix}@cascade.test`;

  beforeAll(async () => {
    const repoRoot = path.resolve(__dirname, "../../..");
    const databaseUrl =
      process.env.TEST_DATABASE_URL ??
      process.env.DATABASE_URL ??
      "postgresql://cascade:cascade@localhost:5433/cascade?schema=cascade_e2e";

    execSync("node apps/api/test/ensure-schema.cjs", {
      cwd: repoRoot,
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: databaseUrl, TEST_DATABASE_URL: databaseUrl },
    });
    execSync("pnpm --filter @cascade/database migrate:deploy", {
      cwd: repoRoot,
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: databaseUrl },
    });

    app = await createApp();
    await app.init();
  }, 90_000);

  afterAll(async () => {
    await app.close();
  });

  function auth(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  it("exposes health and OpenAPI docs without auth", async () => {
    const health = await request(app.getHttpServer()).get("/v1/health").expect(200);
    expect(health.body.status).toBe("ok");
    expect(health.body.database).toBe("up");

    const docs = await request(app.getHttpServer()).get("/v1/docs").expect(200);
    expect(docs.text).toContain("Swagger UI");
  });

  it("covers auth, RBAC, optimistic locking, mentorship and ADRs", async () => {
    const leadReg = await request(app.getHttpServer())
      .post("/v1/auth/register")
      .send({
        email: leadEmail,
        password,
        name: "Lead Tester",
        organizationName: `Org ${suffix}`,
      })
      .expect(201);

    const orgId = leadReg.body.organization.id as string;
    expect(orgId).toBeTruthy();

    const leadLogin = await request(app.getHttpServer())
      .post("/v1/auth/login")
      .send({ email: leadEmail, password })
      .expect(201);
    const leadToken = leadLogin.body.accessToken as string;
    const cookies = leadLogin.headers["set-cookie"];
    const cookieHeader = Array.isArray(cookies) ? cookies.join("") : String(cookies ?? "");
    expect(cookieHeader).toContain("cascade_refresh");

    const me = await request(app.getHttpServer()).get("/v1/auth/me").set(auth(leadToken)).expect(200);
    expect(me.body.email).toBe(leadEmail);

    await request(app.getHttpServer())
      .post("/v1/auth/register")
      .send({ email: viewerEmail, password, name: "Viewer Tester" })
      .expect(201);

    const invite = await request(app.getHttpServer())
      .post(`/v1/orgs/${orgId}/invites`)
      .set(auth(leadToken))
      .send({ email: viewerEmail, role: "VIEWER" })
      .expect(201);

    const viewerLogin = await request(app.getHttpServer())
      .post("/v1/auth/login")
      .send({ email: viewerEmail, password })
      .expect(201);
    const viewerToken = viewerLogin.body.accessToken as string;

    await request(app.getHttpServer())
      .post("/v1/invites/accept")
      .set(auth(viewerToken))
      .send({ token: invite.body.inviteToken })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/v1/orgs/${orgId}/projects`)
      .set(auth(viewerToken))
      .send({
        name: "Blocked Project",
        key: "BLK",
        ownerId: me.body.id,
      })
      .expect(403);

    const project = await request(app.getHttpServer())
      .post(`/v1/orgs/${orgId}/projects`)
      .set(auth(leadToken))
      .send({
        name: "Delivery",
        key: "DEL",
        ownerId: me.body.id,
        description: "e2e project",
      })
      .expect(201);

    const issue = await request(app.getHttpServer())
      .post(`/v1/orgs/${orgId}/projects/${project.body.id}/issues`)
      .set(auth(leadToken))
      .send({
        title: "Locking demo",
        description: "Optimistic concurrency",
        status: "TODO",
        priority: "HIGH",
      })
      .expect(201);
    expect(issue.body.version).toBe(1);

    await request(app.getHttpServer())
      .patch(`/v1/orgs/${orgId}/issues/${issue.body.id}`)
      .set(auth(leadToken))
      .send({ version: 1, status: "IN_PROGRESS" })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/v1/orgs/${orgId}/issues/${issue.body.id}`)
      .set(auth(leadToken))
      .send({ version: 1, status: "DONE" })
      .expect(409);

    const viewerMe = await request(app.getHttpServer())
      .get("/v1/auth/me")
      .set(auth(viewerToken))
      .expect(200);

    const mentorship = await request(app.getHttpServer())
      .post(`/v1/orgs/${orgId}/mentorships`)
      .set(auth(leadToken))
      .send({
        mentorId: me.body.id,
        menteeId: viewerMe.body.id,
        focusAreas: ["testing"],
      })
      .expect(201);

    const review = await request(app.getHttpServer())
      .post(`/v1/orgs/${orgId}/reviews`)
      .set(auth(leadToken))
      .send({
        mentorshipId: mentorship.body.id,
        issueId: issue.body.id,
        title: "Review locking",
        reviewerIds: [me.body.id],
      })
      .expect(201);
    expect(review.body.status).toBe("OPEN");

    const adr = await request(app.getHttpServer())
      .post(`/v1/orgs/${orgId}/adrs`)
      .set(auth(leadToken))
      .send({
        projectId: project.body.id,
        title: "Use optimistic locking on issues",
        status: "ACCEPTED",
        context: "Concurrent edits can silently overwrite issue state without a version check.",
        decision: "Require issues.version on every update and reject stale writes with 409.",
        consequences: "Clients must refresh before retrying a conflicting edit.",
      })
      .expect(201);
    expect(adr.body.number).toBeGreaterThan(0);

    await request(app.getHttpServer())
      .post("/v1/auth/register")
      .send({ email: outsiderEmail, password, name: "Outsider" })
      .expect(201);
    const outsiderLogin = await request(app.getHttpServer())
      .post("/v1/auth/login")
      .send({ email: outsiderEmail, password })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/v1/orgs/${orgId}/members`)
      .set(auth(outsiderLogin.body.accessToken))
      .expect(404);
  });
});
