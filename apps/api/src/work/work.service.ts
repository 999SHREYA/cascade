import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  CreateCommentInput,
  CreateIssueInput,
  CreateLabelInput,
  CreateProjectInput,
  UpdateIssueInput,
  UpdateProjectInput,
} from "@cascade/shared";
import { REALTIME_EVENTS } from "@cascade/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import type { RequestUser } from "../identity/auth/auth.types";
import { CacheService } from "../platform/cache.service";
import { JobsService } from "../platform/jobs.service";
import { RealtimeGateway } from "../platform/realtime.gateway";

@Injectable()
export class WorkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cache: CacheService,
    private readonly jobs: JobsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async listProjects(orgId: string) {
    const key = this.projectsCacheKey(orgId);
    const cached = await this.cache.getJson<Awaited<ReturnType<WorkService["listProjectsUncached"]>>>(key);
    if (cached) return cached;

    const projects = await this.listProjectsUncached(orgId);
    await this.cache.setJson(key, projects, 45);
    return projects;
  }

  private listProjectsUncached(orgId: string) {
    return this.prisma.project.findMany({
      where: { organizationId: orgId, deletedAt: null },
      select: {
        id: true,
        name: true,
        key: true,
        description: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { issues: true, labels: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    });
  }

  async getProject(orgId: string, projectId: string) {
    const key = this.projectCacheKey(orgId, projectId);
    const cached = await this.cache.getJson<Awaited<ReturnType<WorkService["getProjectUncached"]>>>(key);
    if (cached) return cached;

    const project = await this.getProjectUncached(orgId, projectId);
    await this.cache.setJson(key, project, 45);
    return project;
  }

  private async getProjectUncached(orgId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, organizationId: orgId, deletedAt: null },
      select: {
        id: true,
        name: true,
        key: true,
        description: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        owner: { select: { id: true, name: true, email: true } },
        labels: {
          select: { id: true, name: true, color: true, createdAt: true },
          orderBy: { name: "asc" },
        },
        _count: { select: { issues: true } },
      },
    });
    if (!project) throw new NotFoundException("Project not found");
    return project;
  }

  async createProject(orgId: string, actor: RequestUser, input: CreateProjectInput) {
    const ownerMembership = await this.prisma.membership.findFirst({
      where: { organizationId: orgId, userId: input.ownerId, deletedAt: null },
    });
    if (!ownerMembership) throw new BadRequestException("Owner must be a member of this org");

    try {
      const project = await this.prisma.project.create({
        data: {
          organizationId: orgId,
          name: input.name,
          key: input.key,
          description: input.description,
          ownerId: input.ownerId,
        },
      });

      await this.audit.record({
        action: "CREATE",
        entityType: "project",
        entityId: project.id,
        actorId: actor.userId,
        organizationId: orgId,
        metadata: { key: project.key, ownerId: project.ownerId },
      });

      await this.invalidateProjectCaches(orgId, project.id);
      this.realtime.emitToOrg(orgId, REALTIME_EVENTS.issueChanged, {
        type: "project.created",
        projectId: project.id,
        key: project.key,
      });

      return project;
    } catch (error) {
      if (this.isPrismaUniqueError(error)) {
        throw new ConflictException("Project key already exists in this organization");
      }
      throw error;
    }
  }

  async updateProject(
    orgId: string,
    projectId: string,
    actor: RequestUser,
    input: UpdateProjectInput,
  ) {
    const existing = await this.prisma.project.findFirst({
      where: { id: projectId, organizationId: orgId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException("Project not found");

    if (input.ownerId) {
      const ownerMembership = await this.prisma.membership.findFirst({
        where: { organizationId: orgId, userId: input.ownerId, deletedAt: null },
      });
      if (!ownerMembership) throw new BadRequestException("Owner must be a member of this org");
    }

    const updated = await this.prisma.project.update({
      where: { id: existing.id },
      data: {
        name: input.name,
        description: input.description,
        status: input.status,
        ownerId: input.ownerId,
      },
    });

    await this.audit.record({
      action: "UPDATE",
      entityType: "project",
      entityId: updated.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: {
        before: {
          name: existing.name,
          status: existing.status,
          ownerId: existing.ownerId,
        },
        after: {
          name: updated.name,
          status: updated.status,
          ownerId: updated.ownerId,
        },
      },
    });

    await this.invalidateProjectCaches(orgId, updated.id);
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.issueChanged, {
      type: "project.updated",
      projectId: updated.id,
      status: updated.status,
    });

    return updated;
  }

  async listProjectLabels(orgId: string, projectId: string) {
    await this.assertProject(orgId, projectId);
    return this.prisma.label.findMany({
      where: { projectId },
      select: { id: true, name: true, color: true, createdAt: true },
      orderBy: { name: "asc" },
    });
  }

  async createLabel(
    orgId: string,
    projectId: string,
    actor: RequestUser,
    input: CreateLabelInput,
  ) {
    await this.assertProject(orgId, projectId);
    try {
      const label = await this.prisma.label.create({
        data: {
          projectId,
          name: input.name.trim(),
          color: input.color,
        },
      });

      await this.audit.record({
        action: "CREATE",
        entityType: "label",
        entityId: label.id,
        actorId: actor.userId,
        organizationId: orgId,
        metadata: { projectId, name: label.name },
      });

      await this.invalidateProjectCaches(orgId, projectId);

      return label;
    } catch (error) {
      if (this.isPrismaUniqueError(error)) {
        throw new ConflictException("Label name already exists on this project");
      }
      throw error;
    }
  }

  async listIssues(orgId: string, projectId: string) {
    await this.assertProject(orgId, projectId);
    const key = this.issuesCacheKey(orgId, projectId);
    const cached = await this.cache.getJson<Awaited<ReturnType<WorkService["listIssuesUncached"]>>>(key);
    if (cached) return cached;

    const issues = await this.listIssuesUncached(orgId, projectId);
    await this.cache.setJson(key, issues, 30);
    return issues;
  }

  private listIssuesUncached(orgId: string, projectId: string) {
    return this.prisma.issue.findMany({
      where: { organizationId: orgId, projectId, deletedAt: null },
      select: this.issueSelect(),
      orderBy: [{ status: "asc" }, { priority: "desc" }, { number: "asc" }],
    });
  }

  async getIssue(orgId: string, issueId: string) {
    const cached = await this.cache.getJson<Awaited<ReturnType<WorkService["getIssueUncached"]>>>(
      this.issueCacheKey(orgId, issueId),
    );
    if (cached) return cached;

    const issue = await this.getIssueUncached(orgId, issueId);
    await this.cache.setJson(this.issueCacheKey(orgId, issueId), issue, 30);
    return issue;
  }

  private async getIssueUncached(orgId: string, issueId: string) {
    const issue = await this.prisma.issue.findFirst({
      where: { id: issueId, organizationId: orgId, deletedAt: null },
      select: this.issueSelect(),
    });
    if (!issue) throw new NotFoundException("Issue not found");
    return issue;
  }

  async createIssue(
    orgId: string,
    projectId: string,
    actor: RequestUser,
    input: CreateIssueInput,
  ) {
    await this.assertProject(orgId, projectId);
    await this.assertMembers(orgId, input.assigneeIds);
    await this.assertProjectLabels(projectId, input.labelIds);

    const created = await this.prisma.$transaction(async (tx) => {
      const lastIssue = await tx.issue.findFirst({
        where: { projectId },
        select: { number: true },
        orderBy: { number: "desc" },
      });
      const nextNumber = (lastIssue?.number ?? 0) + 1;

      return tx.issue.create({
        data: {
          organizationId: orgId,
          projectId,
          number: nextNumber,
          title: input.title,
          description: input.description,
          status: input.status,
          priority: input.priority,
          dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
          reporterId: actor.userId,
          assignees: input.assigneeIds.length
            ? {
                createMany: {
                  data: input.assigneeIds.map((userId) => ({ userId })),
                },
              }
            : undefined,
          labels: input.labelIds.length
            ? {
                createMany: {
                  data: input.labelIds.map((labelId) => ({ labelId })),
                },
              }
            : undefined,
        },
      });
    });

    await this.audit.record({
      action: "CREATE",
      entityType: "issue",
      entityId: created.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: { projectId, issueNumber: created.number, status: created.status },
    });

    await this.invalidateIssueCaches(orgId, projectId, created.id);
    await this.jobs.enqueueActivity({
      kind: "issue-event",
      orgId,
      entityId: created.id,
      message: `Issue #${created.number} created in project ${projectId}`,
    });
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.issueChanged, {
      type: "issue.created",
      issueId: created.id,
      projectId,
      number: created.number,
    });

    return this.getIssue(orgId, created.id);
  }

  async updateIssue(
    orgId: string,
    issueId: string,
    actor: RequestUser,
    input: UpdateIssueInput,
  ) {
    const existing = await this.prisma.issue.findFirst({
      where: { id: issueId, organizationId: orgId, deletedAt: null },
      select: {
        id: true,
        projectId: true,
        version: true,
        title: true,
        description: true,
        status: true,
        priority: true,
        dueAt: true,
      },
    });
    if (!existing) throw new NotFoundException("Issue not found");

    if (input.version !== existing.version) {
      throw new ConflictException("Issue version mismatch; refresh and retry");
    }

    if (input.assigneeIds) await this.assertMembers(orgId, input.assigneeIds);
    if (input.labelIds) await this.assertProjectLabels(existing.projectId, input.labelIds);

    const updated = await this.prisma.$transaction(async (tx) => {
      const issue = await tx.issue.updateMany({
        where: { id: issueId, version: input.version, deletedAt: null },
        data: {
          title: input.title,
          description: input.description,
          status: input.status,
          priority: input.priority,
          dueAt:
            input.dueAt === undefined
              ? undefined
              : input.dueAt === null
                ? null
                : new Date(input.dueAt),
          version: { increment: 1 },
        },
      });

      if (issue.count !== 1) {
        throw new ConflictException("Issue version mismatch; refresh and retry");
      }

      if (input.assigneeIds) {
        await tx.issueAssignee.deleteMany({ where: { issueId } });
        if (input.assigneeIds.length) {
          await tx.issueAssignee.createMany({
            data: input.assigneeIds.map((userId) => ({ issueId, userId })),
          });
        }
      }

      if (input.labelIds) {
        await tx.issueLabel.deleteMany({ where: { issueId } });
        if (input.labelIds.length) {
          await tx.issueLabel.createMany({
            data: input.labelIds.map((labelId) => ({ issueId, labelId })),
          });
        }
      }

      return tx.issue.findUniqueOrThrow({
        where: { id: issueId },
        select: this.issueSelect(),
      });
    });

    await this.audit.record({
      action: "UPDATE",
      entityType: "issue",
      entityId: issueId,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: {
        projectId: existing.projectId,
        previousVersion: existing.version,
        nextVersion: updated.version,
      },
    });

    await this.invalidateIssueCaches(orgId, existing.projectId, issueId);
    await this.jobs.enqueueActivity({
      kind: "issue-event",
      orgId,
      entityId: issueId,
      message: `Issue #${updated.number} moved to ${updated.status}`,
    });
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.issueChanged, {
      type: "issue.updated",
      issueId,
      projectId: existing.projectId,
      version: updated.version,
      status: updated.status,
    });

    return updated;
  }

  async listComments(orgId: string, issueId: string) {
    const issue = await this.assertIssue(orgId, issueId);
    const cached = await this.cache.getJson<Awaited<ReturnType<WorkService["listCommentsUncached"]>>>(
      this.commentsCacheKey(orgId, issueId),
    );
    if (cached) return cached;

    const comments = await this.listCommentsUncached(issueId);
    await this.cache.setJson(this.commentsCacheKey(orgId, issueId), comments, 30);
    return comments;
  }

  private listCommentsUncached(issueId: string) {
    return this.prisma.comment.findMany({
      where: { issueId, deletedAt: null },
      select: {
        id: true,
        body: true,
        createdAt: true,
        updatedAt: true,
        author: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async createComment(
    orgId: string,
    issueId: string,
    actor: RequestUser,
    input: CreateCommentInput,
  ) {
    const issue = await this.assertIssue(orgId, issueId);
    const comment = await this.prisma.comment.create({
      data: {
        issueId,
        authorId: actor.userId,
        body: input.body,
      },
      select: {
        id: true,
        body: true,
        createdAt: true,
        updatedAt: true,
        author: { select: { id: true, name: true, email: true } },
      },
    });

    await this.audit.record({
      action: "CREATE",
      entityType: "comment",
      entityId: comment.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: { issueId },
    });

    await this.invalidateIssueCaches(orgId, issue.projectId, issueId);
    await this.jobs.enqueueActivity({
      kind: "comment-event",
      orgId,
      entityId: comment.id,
      message: `Comment added on issue ${issueId}`,
    });
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.commentCreated, {
      type: "comment.created",
      issueId,
      commentId: comment.id,
    });

    return comment;
  }

  private async assertProject(orgId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, organizationId: orgId, deletedAt: null },
      select: { id: true },
    });
    if (!project) throw new NotFoundException("Project not found");
  }

  private async assertIssue(orgId: string, issueId: string) {
    const issue = await this.prisma.issue.findFirst({
      where: { id: issueId, organizationId: orgId, deletedAt: null },
      select: { id: true, projectId: true },
    });
    if (!issue) throw new NotFoundException("Issue not found");
    return issue;
  }

  private async assertMembers(orgId: string, userIds: string[]) {
    if (!userIds.length) return;
    const count = await this.prisma.membership.count({
      where: { organizationId: orgId, userId: { in: userIds }, deletedAt: null },
    });
    if (count !== new Set(userIds).size) {
      throw new BadRequestException("All assignees must belong to this organization");
    }
  }

  private async assertProjectLabels(projectId: string, labelIds: string[]) {
    if (!labelIds.length) return;
    const count = await this.prisma.label.count({
      where: { projectId, id: { in: labelIds } },
    });
    if (count !== new Set(labelIds).size) {
      throw new BadRequestException("All labels must belong to this project");
    }
  }

  private issueSelect() {
    return {
      id: true,
      projectId: true,
      number: true,
      title: true,
      description: true,
      status: true,
      priority: true,
      dueAt: true,
      version: true,
      createdAt: true,
      updatedAt: true,
      reporter: { select: { id: true, name: true, email: true } },
      assignees: {
        select: {
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { assignedAt: "asc" },
      },
      labels: {
        select: {
          label: { select: { id: true, name: true, color: true } },
        },
      },
      _count: { select: { comments: true } },
    } as const;
  }

  private projectsCacheKey(orgId: string) {
    return `org:${orgId}:projects`;
  }

  private projectCacheKey(orgId: string, projectId: string) {
    return `org:${orgId}:project:${projectId}`;
  }

  private issuesCacheKey(orgId: string, projectId: string) {
    return `org:${orgId}:project:${projectId}:issues`;
  }

  private issueCacheKey(orgId: string, issueId: string) {
    return `org:${orgId}:issue:${issueId}`;
  }

  private commentsCacheKey(orgId: string, issueId: string) {
    return `org:${orgId}:issue:${issueId}:comments`;
  }

  private async invalidateProjectCaches(orgId: string, projectId: string) {
    await this.cache.del(this.projectsCacheKey(orgId), this.projectCacheKey(orgId, projectId));
  }

  private async invalidateIssueCaches(orgId: string, projectId: string, issueId: string) {
    await this.cache.del(
      this.projectsCacheKey(orgId),
      this.projectCacheKey(orgId, projectId),
      this.issuesCacheKey(orgId, projectId),
      this.issueCacheKey(orgId, issueId),
      this.commentsCacheKey(orgId, issueId),
    );
  }

  private isPrismaUniqueError(error: unknown) {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    );
  }
}
