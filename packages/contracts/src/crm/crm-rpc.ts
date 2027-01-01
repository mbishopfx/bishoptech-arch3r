import { oc } from "@orpc/contract";
import { z } from "zod";
import {
  CrmActivitySchema,
  CrmImportResultSchema,
  CrmLeadSchema,
  CrmStageSchema,
  CrmStatusSchema,
} from "./crm.js";

const leadInput = z.object({
  name: z.string().min(1).max(200),
  company: z.string().max(200).nullable().optional(),
  title: z.string().max(200).nullable().optional(),
  email: z.string().max(320).nullable().optional(),
  phone: z.string().max(80).nullable().optional(),
  website: z.string().max(2000).nullable().optional(),
  sourceUrl: z.string().max(2000).nullable().optional(),
  sourceLabel: z.string().max(200).nullable().optional(),
  stage: CrmStageSchema.optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  summary: z.string().max(4000).nullable().optional(),
});

export const crmRpc = {
  crm: {
    status: oc.output(CrmStatusSchema),
    list: oc
      .input(
        z.object({
          query: z.string().max(200).optional(),
          stage: CrmStageSchema.optional(),
          tag: z.string().max(40).optional(),
        }),
      )
      .output(z.array(CrmLeadSchema)),
    get: oc
      .input(z.object({ id: z.string() }))
      .output(z.object({ lead: CrmLeadSchema, activities: z.array(CrmActivitySchema) })),
    upsert: oc.input(leadInput).output(CrmLeadSchema),
    setStage: oc
      .input(z.object({ id: z.string(), stage: CrmStageSchema }))
      .output(CrmLeadSchema),
    addNote: oc
      .input(
        z.object({
          id: z.string(),
          summary: z.string().min(1).max(4000),
          sourceUrl: z.string().max(2000).nullable().optional(),
        }),
      )
      .output(z.object({ ok: z.literal(true) })),
    importCsv: oc
      .input(
        z.object({
          text: z.string().min(1).max(2_000_000),
          filename: z.string().max(200).optional(),
          sourceUrl: z.string().max(2000).nullable().optional(),
        }),
      )
      .output(CrmImportResultSchema),
    importSheet: oc
      .input(z.object({ sourceUrl: z.string().url().max(2000) }))
      .output(CrmImportResultSchema),
    mcpToken: oc.output(z.object({ token: z.string(), mcpPath: z.string() })),
    connect: oc
      .input(z.object({ accessToken: z.string().min(20).max(8192) }))
      .output(z.object({ source: z.string().url(), credential: z.string() })),
  },
};
