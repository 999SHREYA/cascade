import { z } from "zod";

export const projectStatusSchema = z.enum(["ACTIVE", "ARCHIVED"]);
export const issueStatusSchema = z.enum([
  "BACKLOG",
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "DONE",
  "CANCELLED",
]);
export const issuePrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);

export const createProjectSchema = z.object({
  name: z.string().min(2).max(120),
  key: z
    .string()
    .min(2)
    .max(10)
    .regex(/^[A-Z][A-Z0-9]+$/, "key must be uppercase letters/numbers"),
  description: z.string().max(2000).optional(),
  ownerId: z.string().cuid(),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(2000).nullable().optional(),
  status: projectStatusSchema.optional(),
  ownerId: z.string().cuid().optional(),
});

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const createLabelSchema = z.object({
  name: z.string().min(1).max(40),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "color must be a hex code").default("#64748B"),
});

export type CreateLabelInput = z.infer<typeof createLabelSchema>;

export const createIssueSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(10_000).optional(),
  status: issueStatusSchema.default("BACKLOG"),
  priority: issuePrioritySchema.default("MEDIUM"),
  dueAt: z.string().datetime().optional(),
  assigneeIds: z.array(z.string().cuid()).max(10).default([]),
  labelIds: z.array(z.string().cuid()).max(20).default([]),
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;

export const updateIssueSchema = z.object({
  version: z.number().int().min(1),
  title: z.string().min(2).max(200).optional(),
  description: z.string().max(10_000).nullable().optional(),
  status: issueStatusSchema.optional(),
  priority: issuePrioritySchema.optional(),
  dueAt: z.string().datetime().nullable().optional(),
  assigneeIds: z.array(z.string().cuid()).max(10).optional(),
  labelIds: z.array(z.string().cuid()).max(20).optional(),
});

export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;

export const createCommentSchema = z.object({
  body: z.string().min(1).max(5000),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
