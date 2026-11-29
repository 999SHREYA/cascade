import { Body, Controller, Get, Param, Patch, Post, UseGuards, UsePipes } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  acceptInviteSchema,
  createInviteSchema,
  createOrgSchema,
  updateMemberRoleSchema,
  type AcceptInviteInput,
  type CreateInviteInput,
  type CreateOrgInput,
  type UpdateMemberRoleInput,
} from "@cascade/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { MinRole } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { OrgRolesGuard } from "../../common/guards/org-roles.guard";
import type { RequestUser } from "../auth/auth.types";
import { OrgsService } from "./orgs.service";

@ApiTags("orgs")
@ApiBearerAuth()
@Controller()
export class OrgsController {
  constructor(private readonly orgs: OrgsService) {}

  @Post("orgs")
  @UsePipes(new ZodValidationPipe(createOrgSchema))
  create(@CurrentUser() user: RequestUser, @Body() body: CreateOrgInput) {
    return this.orgs.create(user, body);
  }

  @Get("orgs")
  listMine(@CurrentUser() user: RequestUser) {
    return this.orgs.listMine(user);
  }

  @Get("orgs/:orgId/members")
  @UseGuards(OrgRolesGuard)
  @MinRole("VIEWER")
  listMembers(@Param("orgId") _orgId: string) {
    return this.orgs.listMembers(_orgId);
  }

  @Post("orgs/:orgId/invites")
  @UseGuards(OrgRolesGuard)
  @MinRole("TECH_LEAD")
  createInvite(
    @Param("orgId") orgId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createInviteSchema)) body: CreateInviteInput,
  ) {
    return this.orgs.createInvite(orgId, user, body);
  }

  @Post("invites/accept")
  acceptInvite(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(acceptInviteSchema)) body: AcceptInviteInput,
  ) {
    return this.orgs.acceptInvite(body.token, user);
  }

  @Patch("orgs/:orgId/members/:userId")
  @UseGuards(OrgRolesGuard)
  @MinRole("ORG_ADMIN")
  updateRole(
    @Param("orgId") orgId: string,
    @Param("userId") userId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(updateMemberRoleSchema)) body: UpdateMemberRoleInput,
  ) {
    return this.orgs.updateMemberRole(orgId, userId, user, body);
  }
}
