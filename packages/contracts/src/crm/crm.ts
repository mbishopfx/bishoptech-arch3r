import { z } from "zod";

/** Pipeline order. A lead moves forward, or to lost, and the history keeps the old stage. */
export const CRM_STAGES = [
  "new",
  "qualified",
  "outreach",
  "replied",
  "meeting",
  "won",
  "lost",
] as const;

export const CrmStageSchema = z.enum(CRM_STAGES);
export type CrmStage = z.infer<typeof CrmStageSchema>;

export const CrmLeadSchema = z.object({
  id: z.string(),
  name: z.string(),
  company: z.string().nullable(),
  title: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  website: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  sourceLabel: z.string().nullable(),
  stage: CrmStageSchema,
  tags: z.array(z.string()),
  summary: z.string().nullable(),
  updatedAt: z.string(),
});
export type CrmLead = z.infer<typeof CrmLeadSchema>;

export const CrmActivitySchema = z.object({
  id: z.string(),
  leadId: z.string(),
  kind: z.string(),
  summary: z.string(),
  sourceUrl: z.string().nullable(),
  createdAt: z.string(),
});
export type CrmActivity = z.infer<typeof CrmActivitySchema>;

export const CrmStatusSchema = z.object({
  leadCount: z.number(),
  importCount: z.number(),
  mcpPath: z.string(),
  /** The ARCH3R CRM connector is signed in, so the bot can save leads. */
  connected: z.boolean(),
  /** Present after the account asks for a token. Empty until then. */
  token: z.string().nullable(),
});

export const CrmImportResultSchema = z.object({
  added: z.number(),
  updated: z.number(),
  skipped: z.number(),
  sourceUrl: z.string().nullable(),
});
