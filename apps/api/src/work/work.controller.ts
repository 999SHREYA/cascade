import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  createCommentSchema,
  createIssueSchema,
  createLabelSchema,
  createProjectSchema,
  updateIssueSchema,
  updateProjectSchema,
  type CreateCommentInput,
  type CreateIssueInput,
  type CreateLabelInput,
  type CreateProjectInput,
  type UpdateIssueInput,
  type UpdateProjectInput,
} from "@cascade/shared";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { MinRole } from "../common/decorators/roles.decorator";
import { OrgRolesGuard } from "../common/guards/org-roles.guard";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import type { RequestUser } from "../identity/auth/auth.types";
import { WorkService } from "./work.service";

@ApiTags("work")
@ApiBearerAuth()
@Controller("orgs/:orgId")
@UseGuards(OrgRolesGuard)
export class WorkController {
  constructor(private readonly work: WorkService) {}

  @Get("projects")
  @MinRole("VIEWER")
  listProjects(@Param("orgId") orgId: string) {
    return this.work.listProjects(orgId);
  }

  @Post("projects")
  @MinRole("TECH_LEAD")
  createProject(
    @Param("orgId") orgId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createProjectSchema)) body: CreateProjectInput,
  ) {
    return this.work.createProject(orgId, user, body);
  }

  @Get("projects/:projectId")
  @MinRole("VIEWER")
  getProject(@Param("orgId") orgId: string, @Param("projectId") projectId: string) {
    return this.work.getProject(orgId, projectId);
  }

  @Patch("projects/:projectId")
  @MinRole("TECH_LEAD")
  updateProject(
    @Param("orgId") orgId: string,
    @Param("projectId") projectId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(updateProjectSchema)) body: UpdateProjectInput,
  ) {
    return this.work.updateProject(orgId, projectId, user, body);
  }

  @Get("projects/:projectId/labels")
  @MinRole("VIEWER")
  listProjectLabels(@Param("orgId") orgId: string, @Param("projectId") projectId: string) {
    return this.work.listProjectLabels(orgId, projectId);
  }

  @Post("projects/:projectId/labels")
  @MinRole("TECH_LEAD")
  createLabel(
    @Param("orgId") orgId: string,
    @Param("projectId") projectId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createLabelSchema)) body: CreateLabelInput,
  ) {
    return this.work.createLabel(orgId, projectId, user, body);
  }

  @Get("projects/:projectId/issues")
  @MinRole("VIEWER")
  listIssues(@Param("orgId") orgId: string, @Param("projectId") projectId: string) {
    return this.work.listIssues(orgId, projectId);
  }

  @Post("projects/:projectId/issues")
  @MinRole("DEVELOPER")
  createIssue(
    @Param("orgId") orgId: string,
    @Param("projectId") projectId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createIssueSchema)) body: CreateIssueInput,
  ) {
    return this.work.createIssue(orgId, projectId, user, body);
  }

  @Get("issues/:issueId")
  @MinRole("VIEWER")
  getIssue(@Param("orgId") orgId: string, @Param("issueId") issueId: string) {
    return this.work.getIssue(orgId, issueId);
  }

  @Patch("issues/:issueId")
  @MinRole("DEVELOPER")
  updateIssue(
    @Param("orgId") orgId: string,
    @Param("issueId") issueId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(updateIssueSchema)) body: UpdateIssueInput,
  ) {
    return this.work.updateIssue(orgId, issueId, user, body);
  }

  @Get("issues/:issueId/comments")
  @MinRole("VIEWER")
  listComments(@Param("orgId") orgId: string, @Param("issueId") issueId: string) {
    return this.work.listComments(orgId, issueId);
  }

  @Post("issues/:issueId/comments")
  @MinRole("DEVELOPER")
  createComment(
    @Param("orgId") orgId: string,
    @Param("issueId") issueId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createCommentSchema)) body: CreateCommentInput,
  ) {
    return this.work.createComment(orgId, issueId, user, body);
  }
}
