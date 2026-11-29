import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomBytes } from "crypto";
import type { CreateInviteInput, CreateOrgInput, OrgRole, UpdateMemberRoleInput } from "@cascade/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../common/audit/audit.service";
import type { RequestUser } from "../auth/auth.types";

@Injectable()
export class OrgsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(user: RequestUser, input: CreateOrgInput) {
    const existing = await this.prisma.organization.findUnique({ where: { slug: input.slug } });
    if (existing) throw new ConflictException("Slug already taken");

    const org = await this.prisma.organization.create({
      data: {
        name: input.name,
        slug: input.slug,
        memberships: {
          create: { userId: user.userId, role: "ORG_ADMIN" },
        },
      },
    });

    await this.audit.record({
      action: "CREATE",
      entityType: "organization",
      entityId: org.id,
      actorId: user.userId,
      organizationId: org.id,
      metadata: { slug: org.slug },
    });

    return org;
  }

  async listMine(user: RequestUser) {
    return this.prisma.membership.findMany({
      where: { userId: user.userId, deletedAt: null, organization: { deletedAt: null } },
      select: {
        id: true,
        role: true,
        createdAt: true,
        organization: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async listMembers(orgId: string) {
    return this.prisma.membership.findMany({
      where: { organizationId: orgId, deletedAt: null },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: { select: { id: true, email: true, name: true, avatarUrl: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async createInvite(orgId: string, actor: RequestUser, input: CreateInviteInput) {
    const email = input.email.toLowerCase();
    const alreadyMember = await this.prisma.membership.findFirst({
      where: {
        organizationId: orgId,
        deletedAt: null,
        user: { email, deletedAt: null },
      },
    });
    if (alreadyMember) throw new ConflictException("User is already a member");

    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invite = await this.prisma.invite.create({
      data: {
        organizationId: orgId,
        email,
        role: input.role,
        tokenHash,
        invitedById: actor.userId,
        expiresAt,
      },
    });

    await this.audit.record({
      action: "INVITE",
      entityType: "invite",
      entityId: invite.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: { email, role: input.role },
    });

    // Phase 1: return token in response (later: email via SES/worker)
    return {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      inviteToken: rawToken,
    };
  }

  async acceptInvite(rawToken: string, user: RequestUser) {
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const invite = await this.prisma.invite.findUnique({ where: { tokenHash } });
    if (!invite || invite.status !== "PENDING") {
      throw new NotFoundException("Invite not found");
    }
    if (invite.expiresAt < new Date()) {
      await this.prisma.invite.update({
        where: { id: invite.id },
        data: { status: "EXPIRED" },
      });
      throw new BadRequestException("Invite expired");
    }
    if (invite.email !== user.email.toLowerCase()) {
      throw new BadRequestException("Invite email does not match signed-in user");
    }

    const membership = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.membership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: invite.organizationId,
            userId: user.userId,
          },
        },
      });
      if (existing && !existing.deletedAt) {
        throw new ConflictException("Already a member");
      }

      const m = existing
        ? await tx.membership.update({
            where: { id: existing.id },
            data: { deletedAt: null, role: invite.role },
          })
        : await tx.membership.create({
            data: {
              organizationId: invite.organizationId,
              userId: user.userId,
              role: invite.role,
            },
          });

      await tx.invite.update({
        where: { id: invite.id },
        data: { status: "ACCEPTED", acceptedAt: new Date() },
      });

      return m;
    });

    await this.audit.record({
      action: "CREATE",
      entityType: "membership",
      entityId: membership.id,
      actorId: user.userId,
      organizationId: invite.organizationId,
      metadata: { via: "invite", role: invite.role },
    });

    return {
      organizationId: invite.organizationId,
      role: membership.role,
      membershipId: membership.id,
    };
  }

  async updateMemberRole(
    orgId: string,
    targetUserId: string,
    actor: RequestUser,
    input: UpdateMemberRoleInput,
  ) {
    if (targetUserId === actor.userId && input.role !== "ORG_ADMIN") {
      // prevent accidental self-demotion lockout without another admin — soft check
      const admins = await this.prisma.membership.count({
        where: { organizationId: orgId, role: "ORG_ADMIN", deletedAt: null },
      });
      if (admins <= 1) {
        throw new BadRequestException("Cannot demote the last org admin");
      }
    }

    const membership = await this.prisma.membership.findFirst({
      where: { organizationId: orgId, userId: targetUserId, deletedAt: null },
    });
    if (!membership) throw new NotFoundException("Member not found");

    const updated = await this.prisma.membership.update({
      where: { id: membership.id },
      data: { role: input.role as OrgRole },
    });

    await this.audit.record({
      action: "ROLE_CHANGE",
      entityType: "membership",
      entityId: updated.id,
      actorId: actor.userId,
      organizationId: orgId,
      metadata: { from: membership.role, to: input.role, userId: targetUserId },
    });

    return updated;
  }
}
