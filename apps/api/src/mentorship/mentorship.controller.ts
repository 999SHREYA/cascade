import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  createAdrSchema,
  createMentorshipSchema,
  createReviewFeedbackSchema,
  createReviewRequestSchema,
  updateAdrSchema,
  updateMentorshipSchema,
  updateReviewRequestSchema,
  type CreateAdrInput,
  type CreateMentorshipInput,
  type CreateReviewFeedbackInput,
  type CreateReviewRequestInput,
  type UpdateAdrInput,
  type UpdateMentorshipInput,
  type UpdateReviewRequestInput,
} from "@cascade/shared";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { MinRole } from "../common/decorators/roles.decorator";
import { OrgRolesGuard } from "../common/guards/org-roles.guard";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import type { RequestUser } from "../identity/auth/auth.types";
import { MentorshipService } from "./mentorship.service";

@ApiTags("mentorship")
@ApiBearerAuth()
@Controller("orgs/:orgId")
@UseGuards(OrgRolesGuard)
export class MentorshipController {
  constructor(private readonly mentorship: MentorshipService) {}

  @Get("mentorships")
  @MinRole("VIEWER")
  listMentorships(@Param("orgId") orgId: string) {
    return this.mentorship.listMentorships(orgId);
  }

  @Post("mentorships")
  @MinRole("TECH_LEAD")
  createMentorship(
    @Param("orgId") orgId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createMentorshipSchema)) body: CreateMentorshipInput,
  ) {
    return this.mentorship.createMentorship(orgId, user, body);
  }

  @Patch("mentorships/:mentorshipId")
  @MinRole("TECH_LEAD")
  updateMentorship(
    @Param("orgId") orgId: string,
    @Param("mentorshipId") mentorshipId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(updateMentorshipSchema)) body: UpdateMentorshipInput,
  ) {
    return this.mentorship.updateMentorship(orgId, mentorshipId, user, body);
  }

  @Get("reviews")
  @MinRole("VIEWER")
  listReviews(@Param("orgId") orgId: string) {
    return this.mentorship.listReviewRequests(orgId);
  }

  @Get("reviews/:reviewId")
  @MinRole("VIEWER")
  getReview(@Param("orgId") orgId: string, @Param("reviewId") reviewId: string) {
    return this.mentorship.getReviewRequest(orgId, reviewId);
  }

  @Post("reviews")
  @MinRole("DEVELOPER")
  createReview(
    @Param("orgId") orgId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createReviewRequestSchema)) body: CreateReviewRequestInput,
  ) {
    return this.mentorship.createReviewRequest(orgId, user, body);
  }

  @Patch("reviews/:reviewId")
  @MinRole("TECH_LEAD")
  updateReview(
    @Param("orgId") orgId: string,
    @Param("reviewId") reviewId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(updateReviewRequestSchema)) body: UpdateReviewRequestInput,
  ) {
    return this.mentorship.updateReviewRequest(orgId, reviewId, user, body);
  }

  @Post("reviews/:reviewId/feedback")
  @MinRole("DEVELOPER")
  addFeedback(
    @Param("orgId") orgId: string,
    @Param("reviewId") reviewId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createReviewFeedbackSchema)) body: CreateReviewFeedbackInput,
  ) {
    return this.mentorship.addReviewFeedback(orgId, reviewId, user, body);
  }

  @Get("adrs")
  @MinRole("VIEWER")
  listAdrs(@Param("orgId") orgId: string) {
    return this.mentorship.listAdrs(orgId);
  }

  @Get("adrs/:adrId")
  @MinRole("VIEWER")
  getAdr(@Param("orgId") orgId: string, @Param("adrId") adrId: string) {
    return this.mentorship.getAdr(orgId, adrId);
  }

  @Post("adrs")
  @MinRole("TECH_LEAD")
  createAdr(
    @Param("orgId") orgId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createAdrSchema)) body: CreateAdrInput,
  ) {
    return this.mentorship.createAdr(orgId, user, body);
  }

  @Patch("adrs/:adrId")
  @MinRole("TECH_LEAD")
  updateAdr(
    @Param("orgId") orgId: string,
    @Param("adrId") adrId: string,
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(updateAdrSchema)) body: UpdateAdrInput,
  ) {
    return this.mentorship.updateAdr(orgId, adrId, user, body);
  }
}
