import { PrismaClient, OrgRole, IssueStatus, IssuePriority, AdrStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("Password123!", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@cascade.dev" },
    update: {},
    create: {
      email: "admin@cascade.dev",
      name: "Cascade Admin",
      passwordHash,
    },
  });

  const lead = await prisma.user.upsert({
    where: { email: "lead@cascade.dev" },
    update: {},
    create: {
      email: "lead@cascade.dev",
      name: "Tech Lead",
      passwordHash,
    },
  });

  const dev = await prisma.user.upsert({
    where: { email: "dev@cascade.dev" },
    update: {},
    create: {
      email: "dev@cascade.dev",
      name: "Developer One",
      passwordHash,
    },
  });

  const mentor = await prisma.user.upsert({
    where: { email: "mentor@cascade.dev" },
    update: {},
    create: {
      email: "mentor@cascade.dev",
      name: "Mentor One",
      passwordHash,
    },
  });

  const org = await prisma.organization.upsert({
    where: { slug: "acme" },
    update: {},
    create: {
      name: "Acme Engineering",
      slug: "acme",
    },
  });

  const memberships: Array<{ userId: string; role: OrgRole }> = [
    { userId: admin.id, role: OrgRole.ORG_ADMIN },
    { userId: lead.id, role: OrgRole.TECH_LEAD },
    { userId: dev.id, role: OrgRole.DEVELOPER },
    { userId: mentor.id, role: OrgRole.MENTOR },
  ];

  for (const m of memberships) {
    await prisma.membership.upsert({
      where: {
        organizationId_userId: { organizationId: org.id, userId: m.userId },
      },
      update: { role: m.role },
      create: {
        organizationId: org.id,
        userId: m.userId,
        role: m.role,
      },
    });
  }

  const project = await prisma.project.upsert({
    where: {
      organizationId_key: { organizationId: org.id, key: "CAS" },
    },
    update: {},
    create: {
      organizationId: org.id,
      name: "Cascade Platform",
      key: "CAS",
      description: "Engineering delivery & mentorship platform",
      ownerId: lead.id,
    },
  });

  const backendLabel = await prisma.label.upsert({
    where: {
      projectId_name: {
        projectId: project.id,
        name: "backend",
      },
    },
    update: { color: "#2563EB" },
    create: {
      projectId: project.id,
      name: "backend",
      color: "#2563EB",
    },
  });

  const existingIssue = await prisma.issue.findUnique({
    where: { projectId_number: { projectId: project.id, number: 1 } },
  });
  let issueRef = existingIssue;

  if (!existingIssue) {
    const issue = await prisma.issue.create({
      data: {
        organizationId: org.id,
        projectId: project.id,
        number: 1,
        title: "Scaffold monorepo and Postgres schema",
        description: "Phase 0 foundation for Cascade.",
        status: IssueStatus.IN_PROGRESS,
        priority: IssuePriority.HIGH,
        reporterId: lead.id,
        assignees: { create: [{ userId: dev.id }] },
        labels: { create: [{ labelId: backendLabel.id }] },
      },
    });

    await prisma.comment.create({
      data: {
        issueId: issue.id,
        authorId: lead.id,
        body: "Phase 0: Prisma + Docker Compose + Nest stubs.",
      },
    });

    issueRef = issue;
  }

  await prisma.mentorship.upsert({
    where: {
      organizationId_mentorId_menteeId_status: {
        organizationId: org.id,
        mentorId: mentor.id,
        menteeId: dev.id,
        status: "ACTIVE",
      },
    },
    update: {},
    create: {
      organizationId: org.id,
      mentorId: mentor.id,
      menteeId: dev.id,
      focusAreas: ["NestJS", "PostgreSQL", "system design"],
    },
  });

  const activeMentorship = await prisma.mentorship.findFirstOrThrow({
    where: {
      organizationId: org.id,
      mentorId: mentor.id,
      menteeId: dev.id,
      status: "ACTIVE",
    },
  });

  const existingReview = await prisma.reviewRequest.findFirst({
    where: {
      organizationId: org.id,
      mentorshipId: activeMentorship.id,
      title: "Review Phase 0 foundation",
    },
  });

  if (!existingReview && issueRef) {
    await prisma.reviewRequest.create({
      data: {
        organizationId: org.id,
        mentorshipId: activeMentorship.id,
        issueId: issueRef.id,
        authorId: dev.id,
        title: "Review Phase 0 foundation",
        summary: "Requesting review on monorepo, auth plan, and DB shape.",
        assignments: {
          create: [{ reviewerId: mentor.id }],
        },
      },
    });
  }

  const adrCount = await prisma.adr.count({ where: { organizationId: org.id } });
  if (adrCount === 0) {
    await prisma.adr.create({
      data: {
        organizationId: org.id,
        projectId: project.id,
        number: 1,
        title: "Use NestJS + PostgreSQL + Prisma",
        status: AdrStatus.ACCEPTED,
        context:
          "Need modular boundaries for team ownership and a relational model for tenancy/reporting.",
        decision:
          "NestJS for API modules/DI; PostgreSQL for relational integrity; Prisma for migrations and type-safe access with selective raw SQL.",
        consequences:
          "Team learns Nest patterns; Express interview answers remain via Nest's Express adapter and EXPRESS_MAP.md.",
        authorId: lead.id,
      },
    });
  }

  console.log("Seed complete.");
  console.log("Logins (password: Password123!):");
  console.log("  admin@cascade.dev / lead@cascade.dev / dev@cascade.dev / mentor@cascade.dev");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
