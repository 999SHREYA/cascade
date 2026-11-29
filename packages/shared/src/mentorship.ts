import { z } from "zod";

export const mentorshipStatusSchema = z.enum(["ACTIVE", "PAUSED", "ENDED"]);
export const reviewStatusSchema = z.enum(["OPEN", "APPROVED", "CHANGES_REQUESTED", "CLOSED"]);
export const adrStatusSchema = z.enum(["PROPOSED", "ACCEPTED", "SUPERSEDED", "DEPRECATED"]);

export const createMentorshipSchema = z.object({
  mentorId: z.string().cuid(),
  menteeId: z.string().cuid(),
  focusAreas: z.array(z.string().min(1).max(80)).max(10).default([]),
});

export type CreateMentorshipInput = z.infer<typeof createMentorshipSchema>;

export const updateMentorshipSchema = z.object({
  status: mentorshipStatusSchema.optional(),
  focusAreas: z.array(z.string().min(1).max(80)).max(10).optional(),
  endedAt: z.string().datetime().nullable().optional(),
});

export type UpdateMentorshipInput = z.infer<typeof updateMentorshipSchema>;

export const createReviewRequestSchema = z
  .object({
    mentorshipId: z.string().cuid().optional(),
    issueId: z.string().cuid().optional(),
    title: z.string().min(2).max(200),
    summary: z.string().max(4000).optional(),
    reviewerIds: z.array(z.string().cuid()).min(1).max(5),
    slaDueAt: z.string().datetime().optional(),
  })
  .refine((value) => Boolean(value.mentorshipId || value.issueId), {
    message: "Either mentorshipId or issueId is required",
    path: ["mentorshipId"],
  });

export type CreateReviewRequestInput = z.infer<typeof createReviewRequestSchema>;

export const updateReviewRequestSchema = z.object({
  status: reviewStatusSchema.optional(),
  summary: z.string().max(4000).nullable().optional(),
  slaDueAt: z.string().datetime().nullable().optional(),
  reviewerIds: z.array(z.string().cuid()).min(1).max(5).optional(),
});

export type UpdateReviewRequestInput = z.infer<typeof updateReviewRequestSchema>;

export const createReviewFeedbackSchema = z.object({
  body: z.string().min(1).max(5000),
  verdict: z.enum(["APPROVED", "CHANGES_REQUESTED"]),
});

export type CreateReviewFeedbackInput = z.infer<typeof createReviewFeedbackSchema>;

export const createAdrSchema = z.object({
  projectId: z.string().cuid().optional(),
  title: z.string().min(4).max(200),
  status: adrStatusSchema.default("PROPOSED"),
  context: z.string().min(10).max(8000),
  decision: z.string().min(10).max(8000),
  consequences: z.string().max(8000).optional(),
});

export type CreateAdrInput = z.infer<typeof createAdrSchema>;

export const updateAdrSchema = z.object({
  projectId: z.string().cuid().nullable().optional(),
  title: z.string().min(4).max(200).optional(),
  status: adrStatusSchema.optional(),
  context: z.string().min(10).max(8000).optional(),
  decision: z.string().min(10).max(8000).optional(),
  consequences: z.string().max(8000).nullable().optional(),
  supersededById: z.string().cuid().nullable().optional(),
});

export type UpdateAdrInput = z.infer<typeof updateAdrSchema>;
