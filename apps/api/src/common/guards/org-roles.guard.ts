import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { hasMinRole, type OrgRole } from "@cascade/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { ROLES_KEY } from "../decorators/roles.decorator";
import type { OrgMembershipContext, RequestUser } from "../../identity/auth/auth.types";

@Injectable()
export class OrgRolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<OrgRole | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<{
      user?: RequestUser;
      params: { orgId?: string };
      orgMembership?: OrgMembershipContext;
    }>();

    const orgId = request.params.orgId;
    if (!orgId) return true;
    if (!request.user) throw new ForbiddenException("Authentication required");

    const membership = await this.prisma.membership.findFirst({
      where: {
        organizationId: orgId,
        userId: request.user.userId,
        deletedAt: null,
        organization: { deletedAt: null },
      },
    });

    // 404 instead of 403 — don't confirm org exists to outsiders
    if (!membership) throw new NotFoundException("Organization not found");

    request.orgMembership = {
      organizationId: membership.organizationId,
      role: membership.role as OrgRole,
      membershipId: membership.id,
    };

    if (!required) return true;
    if (!hasMinRole(membership.role as OrgRole, required)) {
      throw new ForbiddenException("Insufficient role for this action");
    }
    return true;
  }
}
