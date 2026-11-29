import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  CreateAdrInput,
  CreateMentorshipInput,
  CreateReviewFeedbackInput,
  CreateReviewRequestInput,
  UpdateAdrInput,
  UpdateMentorshipInput,
  UpdateReviewRequestInput,
} from "@cascade/shared";
import { REALTIME_EVENTS } from "@cascade/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../common/audit/audit.service";
import type { RequestUser } from "../identity/auth/auth.types";
import { CacheService } from "../platform/cache.service";
import { JobsService } from "../platform/jobs.service";
import { RealtimeGateway } from "../platform/realtime.gateway";

@Injectable()
export class MentorshipService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cache: CacheService,
    private readonly jobs: JobsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async listMentorships(orgId: string) {
    const key = this.mentorshipsCacheKey(orgId);
    const cached = await this.cache.getJson<Awaited<ReturnType<MentorshipService["listMentorshipsUncached"]>>>(
      key,
    );
    if (cached) return cached;

    const mentorships = await this.listMentorshipsUncached(orgId);
    await this.cache.setJson(key, mentorships, 45);
    return mentorships;
  }

  private listMentorshipsUncached(orgId: string) {
    return this.prisma.mentorship.findMany({
      where: { organizationId: orgId },
      select: this.mentorshipSelect(),
      orderBy: [{ status: "asc" }, { startedAt: "desc" }],
    });
  }

  async createMentorship(orgId: string, actor: RequestUser, input: CreateMentorshipInput) {
    if (input.mentorId === input.menteeId) {
      throw new BadRequestException("Mentor and mentee must be different users");
    }

    await this.assertMembers(orgId, [input.mentorId, input.menteeId]);

    try {
      const mentorship = await this.prisma.mentorship.create({
        data: {
          organizationId: orgId,
          mentorId: input.mentorId,
          menteeId: input.menteeId,
          focusAreas: input.focusAreas,
        },
        select: this.mentorshipSelect(),
      });

      await this.audit.record({
        action: "CREATE",
        entityType: "mentorship",
        entityId: mentorship.id,
        actorId: actor.userId,
        organizationId: orgId,
        metadata: { mentorId: input.mentorId, menteeId: input.menteeId },
      });

      await this.invalidateMentorshipCaches(orgId);

      return mentorship;
    } catch (error) {
      if (this.isPrismaUniqueError(error)) {
        throw new ConflictException("An active mentorship already exists for this pair");
      }
      throw error;
    }
  }

  async updateMentorship(
    orgId: string,
    mentorshipId: string,
    actor: RequestUser,
    input: UpdateMentorshipInput,
  ) {
    const mentorship = await this.prisma.mentorship.findFirst({
      where: { id: mentorshipId, organizationId: orgId },
    });
    if (!mentorship) throw new NotFoundException("Mentorship not found");

    const endedAt =
      input.endedAt === undefined
        ? undefined
        : input.endedAt === null
          ? null
          : new Date(input.endedAt);

    const updated = await this.prisma.mentorship.update({
      where: { id: mentorship.id },
      data: {
        status: input.status,
        focusAreas: input.focusAreas,
        endedAt,
      },
      select: this.mentorshipSelect(),
    });

    await this.audit.record({
      action: "UPDATE",
      entityType: "mentorship",
      entityId: updated.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: {
        before: { status: mentorship.status, endedAt: mentorship.endedAt },
        after: { status: updated.status, endedAt: updated.endedAt },
      },
    });

    await this.invalidateMentorshipCaches(orgId);
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.reviewChanged, {
      type: "mentorship.updated",
      mentorshipId: updated.id,
      status: updated.status,
    });

    return updated;
  }

  async listReviewRequests(orgId: string) {
    const key = this.reviewsCacheKey(orgId);
    const cached = await this.cache.getJson<Awaited<ReturnType<MentorshipService["listReviewRequestsUncached"]>>>(
      key,
    );
    if (cached) return cached;

    const reviews = await this.listReviewRequestsUncached(orgId);
    await this.cache.setJson(key, reviews, 30);
    return reviews;
  }

  private listReviewRequestsUncached(orgId: string) {
    return this.prisma.reviewRequest.findMany({
      where: { organizationId: orgId },
      select: this.reviewSelect(),
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });
  }

  async getReviewRequest(orgId: string, reviewId: string) {
    const key = this.reviewCacheKey(orgId, reviewId);
    const cached = await this.cache.getJson<Awaited<ReturnType<MentorshipService["getReviewRequestUncached"]>>>(
      key,
    );
    if (cached) return cached;

    const review = await this.getReviewRequestUncached(orgId, reviewId);
    await this.cache.setJson(key, review, 30);
    return review;
  }

  private async getReviewRequestUncached(orgId: string, reviewId: string) {
    const review = await this.prisma.reviewRequest.findFirst({
      where: { id: reviewId, organizationId: orgId },
      select: this.reviewSelect(),
    });
    if (!review) throw new NotFoundException("Review request not found");
    return review;
  }

  async createReviewRequest(
    orgId: string,
    actor: RequestUser,
    input: CreateReviewRequestInput,
  ) {
    await this.assertMembers(orgId, input.reviewerIds);
    if (input.mentorshipId) await this.assertMentorship(orgId, input.mentorshipId);
    if (input.issueId) await this.assertIssue(orgId, input.issueId);

    const review = await this.prisma.reviewRequest.create({
      data: {
        organizationId: orgId,
        mentorshipId: input.mentorshipId,
        issueId: input.issueId,
        authorId: actor.userId,
        title: input.title,
        summary: input.summary,
        slaDueAt: input.slaDueAt ? new Date(input.slaDueAt) : undefined,
        assignments: {
          createMany: {
            data: input.reviewerIds.map((reviewerId) => ({ reviewerId })),
          },
        },
      },
      select: this.reviewSelect(),
    });

    await this.audit.record({
      action: "CREATE",
      entityType: "review_request",
      entityId: review.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: { mentorshipId: input.mentorshipId, issueId: input.issueId },
    });

    await this.invalidateReviewCaches(orgId, review.id);
    await this.jobs.enqueueActivity({
      kind: "review-event",
      orgId,
      entityId: review.id,
      message: `Review request created: ${review.title}`,
    });
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.reviewChanged, {
      type: "review.created",
      reviewId: review.id,
      status: review.status,
    });

    return review;
  }

  async updateReviewRequest(
    orgId: string,
    reviewId: string,
    actor: RequestUser,
    input: UpdateReviewRequestInput,
  ) {
    const review = await this.prisma.reviewRequest.findFirst({
      where: { id: reviewId, organizationId: orgId },
    });
    if (!review) throw new NotFoundException("Review request not found");

    if (input.reviewerIds) await this.assertMembers(orgId, input.reviewerIds);

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.reviewRequest.update({
        where: { id: review.id },
        data: {
          status: input.status,
          summary: input.summary,
          slaDueAt:
            input.slaDueAt === undefined
              ? undefined
              : input.slaDueAt === null
                ? null
                : new Date(input.slaDueAt),
          closedAt:
            input.status === "CLOSED" || input.status === "APPROVED"
              ? new Date()
              : input.status === "OPEN" || input.status === "CHANGES_REQUESTED"
                ? null
                : undefined,
        },
      });

      if (input.reviewerIds) {
        await tx.reviewAssignment.deleteMany({ where: { reviewRequestId: reviewId } });
        await tx.reviewAssignment.createMany({
          data: input.reviewerIds.map((reviewerId) => ({
            reviewRequestId: reviewId,
            reviewerId,
          })),
        });
      }

      return tx.reviewRequest.findUniqueOrThrow({
        where: { id: next.id },
        select: this.reviewSelect(),
      });
    });

    await this.audit.record({
      action: input.status ? "STATUS_CHANGE" : "UPDATE",
      entityType: "review_request",
      entityId: reviewId,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: {
        before: { status: review.status },
        after: { status: updated.status },
      },
    });

    await this.invalidateReviewCaches(orgId, reviewId);
    await this.jobs.enqueueActivity({
      kind: "review-event",
      orgId,
      entityId: reviewId,
      message: `Review status updated to ${updated.status}`,
    });
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.reviewChanged, {
      type: "review.updated",
      reviewId,
      status: updated.status,
    });

    return updated;
  }

  async addReviewFeedback(
    orgId: string,
    reviewId: string,
    actor: RequestUser,
    input: CreateReviewFeedbackInput,
  ) {
    const review = await this.prisma.reviewRequest.findFirst({
      where: { id: reviewId, organizationId: orgId },
      select: { id: true, status: true },
    });
    if (!review) throw new NotFoundException("Review request not found");

    await this.prisma.$transaction(async (tx) => {
      await tx.reviewFeedback.create({
        data: {
          reviewRequestId: reviewId,
          authorId: actor.userId,
          body: input.body,
          verdict: input.verdict,
        },
      });

      const reviewStatus = input.verdict === "APPROVED" ? "APPROVED" : "CHANGES_REQUESTED";
      await tx.reviewRequest.update({
        where: { id: reviewId },
        data: {
          status: reviewStatus,
          closedAt: input.verdict === "APPROVED" ? new Date() : null,
        },
      });

    });

    await this.audit.record({
      action: "STATUS_CHANGE",
      entityType: "review_request",
      entityId: reviewId,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: { verdict: input.verdict, previousStatus: review.status },
    });

    await this.invalidateReviewCaches(orgId, reviewId);
    await this.jobs.enqueueActivity({
      kind: "review-event",
      orgId,
      entityId: reviewId,
      message: `Review feedback added with verdict ${input.verdict}`,
    });
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.reviewChanged, {
      type: "review.feedback",
      reviewId,
      verdict: input.verdict,
    });

    return this.getReviewRequest(orgId, reviewId);
  }

  async listAdrs(orgId: string) {
    const key = this.adrsCacheKey(orgId);
    const cached = await this.cache.getJson<Awaited<ReturnType<MentorshipService["listAdrsUncached"]>>>(
      key,
    );
    if (cached) return cached;

    const adrs = await this.listAdrsUncached(orgId);
    await this.cache.setJson(key, adrs, 60);
    return adrs;
  }

  private listAdrsUncached(orgId: string) {
    return this.prisma.adr.findMany({
      where: { organizationId: orgId },
      select: this.adrSelect(),
      orderBy: { number: "asc" },
    });
  }

  async getAdr(orgId: string, adrId: string) {
    const key = this.adrCacheKey(orgId, adrId);
    const cached = await this.cache.getJson<Awaited<ReturnType<MentorshipService["getAdrUncached"]>>>(
      key,
    );
    if (cached) return cached;

    const adr = await this.getAdrUncached(orgId, adrId);
    await this.cache.setJson(key, adr, 60);
    return adr;
  }

  private async getAdrUncached(orgId: string, adrId: string) {
    const adr = await this.prisma.adr.findFirst({
      where: { id: adrId, organizationId: orgId },
      select: this.adrSelect(),
    });
    if (!adr) throw new NotFoundException("ADR not found");
    return adr;
  }

  async createAdr(orgId: string, actor: RequestUser, input: CreateAdrInput) {
    if (input.projectId) await this.assertProject(orgId, input.projectId);

    const adr = await this.prisma.$transaction(async (tx) => {
      const latest = await tx.adr.findFirst({
        where: { organizationId: orgId },
        select: { number: true },
        orderBy: { number: "desc" },
      });

      return tx.adr.create({
        data: {
          organizationId: orgId,
          projectId: input.projectId,
          number: (latest?.number ?? 0) + 1,
          title: input.title,
          status: input.status,
          context: input.context,
          decision: input.decision,
          consequences: input.consequences,
          authorId: actor.userId,
        },
        select: this.adrSelect(),
      });
    });

    await this.audit.record({
      action: "CREATE",
      entityType: "adr",
      entityId: adr.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: { number: adr.number, projectId: adr.project?.id ?? null },
    });

    await this.invalidateAdrCaches(orgId, adr.id);
    await this.jobs.enqueueActivity({
      kind: "adr-event",
      orgId,
      entityId: adr.id,
      message: `ADR #${adr.number} created`,
    });
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.adrChanged, {
      type: "adr.created",
      adrId: adr.id,
      number: adr.number,
    });

    return adr;
  }

  async updateAdr(orgId: string, adrId: string, actor: RequestUser, input: UpdateAdrInput) {
    const adr = await this.prisma.adr.findFirst({
      where: { id: adrId, organizationId: orgId },
      select: { id: true, status: true, projectId: true, supersededById: true },
    });
    if (!adr) throw new NotFoundException("ADR not found");

    if (input.projectId) await this.assertProject(orgId, input.projectId);
    if (input.supersededById) {
      if (input.supersededById === adrId) {
        throw new BadRequestException("An ADR cannot supersede itself");
      }
      await this.getAdr(orgId, input.supersededById);
    }

    const updated = await this.prisma.adr.update({
      where: { id: adr.id },
      data: {
        projectId: input.projectId === undefined ? undefined : input.projectId,
        title: input.title,
        status: input.status,
        context: input.context,
        decision: input.decision,
        consequences:
          input.consequences === undefined ? undefined : input.consequences,
        supersededById:
          input.supersededById === undefined ? undefined : input.supersededById,
      },
      select: this.adrSelect(),
    });

    await this.audit.record({
      action: input.status && input.status !== adr.status ? "STATUS_CHANGE" : "UPDATE",
      entityType: "adr",
      entityId: adr.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: {
        before: { status: adr.status, supersededById: adr.supersededById },
        after: { status: updated.status, supersededById: updated.supersededBy?.id ?? null },
      },
    });

    await this.invalidateAdrCaches(orgId, adr.id);
    await this.jobs.enqueueActivity({
      kind: "adr-event",
      orgId,
      entityId: adr.id,
      message: `ADR #${updated.number} updated to ${updated.status}`,
    });
    this.realtime.emitToOrg(orgId, REALTIME_EVENTS.adrChanged, {
      type: "adr.updated",
      adrId: adr.id,
      status: updated.status,
    });

    return updated;
  }

  private async assertMembers(orgId: string, userIds: string[]) {
    const deduped = [...new Set(userIds)];
    if (!deduped.length) return;
    const count = await this.prisma.membership.count({
      where: { organizationId: orgId, userId: { in: deduped }, deletedAt: null },
    });
    if (count !== deduped.length) {
      throw new BadRequestException("All users must belong to this organization");
    }
  }

  private async assertMentorship(orgId: string, mentorshipId: string) {
    const mentorship = await this.prisma.mentorship.findFirst({
      where: { id: mentorshipId, organizationId: orgId },
      select: { id: true },
    });
    if (!mentorship) throw new NotFoundException("Mentorship not found");
  }

  private async assertIssue(orgId: string, issueId: string) {
    const issue = await this.prisma.issue.findFirst({
      where: { id: issueId, organizationId: orgId, deletedAt: null },
      select: { id: true },
    });
    if (!issue) throw new NotFoundException("Issue not found");
  }

  private async assertProject(orgId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, organizationId: orgId, deletedAt: null },
      select: { id: true },
    });
    if (!project) throw new NotFoundException("Project not found");
  }

  private mentorshipSelect() {
    return {
      id: true,
      status: true,
      focusAreas: true,
      startedAt: true,
      endedAt: true,
      mentor: { select: { id: true, name: true, email: true } },
      mentee: { select: { id: true, name: true, email: true } },
      _count: { select: { reviews: true } },
    } as const;
  }

  private reviewSelect() {
    return {
      id: true,
      title: true,
      summary: true,
      status: true,
      slaDueAt: true,
      closedAt: true,
      createdAt: true,
      updatedAt: true,
      author: { select: { id: true, name: true, email: true } },
      mentorship: {
        select: {
          id: true,
          mentor: { select: { id: true, name: true } },
          mentee: { select: { id: true, name: true } },
        },
      },
      issue: {
        select: {
          id: true,
          number: true,
          title: true,
          project: { select: { id: true, key: true, name: true } },
        },
      },
      assignments: {
        select: {
          reviewer: { select: { id: true, name: true, email: true } },
        },
      },
      feedback: {
        select: {
          id: true,
          body: true,
          verdict: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    } as const;
  }

  private adrSelect() {
    return {
      id: true,
      number: true,
      title: true,
      status: true,
      context: true,
      decision: true,
      consequences: true,
      createdAt: true,
      updatedAt: true,
      author: { select: { id: true, name: true, email: true } },
      project: { select: { id: true, key: true, name: true } },
      supersededBy: {
        select: { id: true, number: true, title: true, status: true },
      },
    } as const;
  }

  private isPrismaUniqueError(error: unknown) {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    );
  }

  private mentorshipsCacheKey(orgId: string) {
    return `org:${orgId}:mentorships`;
  }

  private reviewsCacheKey(orgId: string) {
    return `org:${orgId}:reviews`;
  }

  private reviewCacheKey(orgId: string, reviewId: string) {
    return `org:${orgId}:review:${reviewId}`;
  }

  private adrsCacheKey(orgId: string) {
    return `org:${orgId}:adrs`;
  }

  private adrCacheKey(orgId: string, adrId: string) {
    return `org:${orgId}:adr:${adrId}`;
  }

  private async invalidateMentorshipCaches(orgId: string) {
    await this.cache.del(this.mentorshipsCacheKey(orgId));
  }

  private async invalidateReviewCaches(orgId: string, reviewId: string) {
    await this.cache.del(this.reviewsCacheKey(orgId), this.reviewCacheKey(orgId, reviewId));
  }

  private async invalidateAdrCaches(orgId: string, adrId: string) {
    await this.cache.del(this.adrsCacheKey(orgId), this.adrCacheKey(orgId, adrId));
  }
}
