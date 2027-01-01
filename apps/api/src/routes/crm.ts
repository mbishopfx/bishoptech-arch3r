import { sheetExportUrl } from "@rakazo/contracts";
import { ClientError } from "@rakazo/core";
import {
  addCrmActivity,
  arch3rCrmLink,
  crmStatus,
  getCrmLead,
  importCrmRows,
  issueCrmToken,
  listCrmLeads,
  rowsFromCsv,
  setCrmStage,
  upsertCrmLead,
} from "../crm/crm-store.js";
import { requireSpaceMembership } from "../content/space-membership.js";
import type { RouterContext } from "./context.js";

async function textFromSheet(sourceUrl: string) {
  const url = sheetExportUrl(sourceUrl);
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    throw new ClientError(
      "BAD_REQUEST",
      "That sheet could not be read. Publish it as a CSV, or upload the file instead.",
    );
  }
  const text = await response.text();
  if (text.length > 2_000_000) {
    throw new ClientError("BAD_REQUEST", "That sheet is too large to import at once.");
  }
  return text;
}

export function crmRoutes(ctx: RouterContext) {
  const { deps, crmEnabled } = ctx;
  return {
    crm: {
      status: crmEnabled.crm.status.handler(async ({ context }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        return crmStatus(deps.prisma, context.actor.spaceId, context.actor.userId);
      }),
      list: crmEnabled.crm.list.handler(async ({ context, input }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        return listCrmLeads(deps.prisma, context.actor.spaceId, input);
      }),
      get: crmEnabled.crm.get.handler(async ({ context, input }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        const found = await getCrmLead(deps.prisma, context.actor.spaceId, input.id);
        if (!found) throw new ClientError("NOT_FOUND", "That lead is not in the CRM");
        return found;
      }),
      upsert: crmEnabled.crm.upsert.handler(async ({ context, input }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        return upsertCrmLead(deps.prisma, context.actor.spaceId, {
          ...input,
          actorUserId: context.actor.userId,
        });
      }),
      setStage: crmEnabled.crm.setStage.handler(async ({ context, input }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        const lead = await setCrmStage(
          deps.prisma,
          context.actor.spaceId,
          input.id,
          input.stage,
          context.actor.userId,
        );
        if (!lead) throw new ClientError("NOT_FOUND", "That lead is not in the CRM");
        return lead;
      }),
      addNote: crmEnabled.crm.addNote.handler(async ({ context, input }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        const found = await getCrmLead(deps.prisma, context.actor.spaceId, input.id);
        if (!found) throw new ClientError("NOT_FOUND", "That lead is not in the CRM");
        await addCrmActivity(deps.prisma, context.actor.spaceId, {
          leadId: input.id,
          kind: "note",
          summary: input.summary,
          sourceUrl: input.sourceUrl,
          actorUserId: context.actor.userId,
        });
        return { ok: true as const };
      }),
      importCsv: crmEnabled.crm.importCsv.handler(async ({ context, input }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        return importCrmRows(deps.prisma, context.actor.spaceId, rowsFromCsv(input.text), {
          label: input.filename?.trim() || "CSV import",
          url: input.sourceUrl ?? null,
          userId: context.actor.userId,
        });
      }),
      importSheet: crmEnabled.crm.importSheet.handler(async ({ context, input }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        const text = await textFromSheet(input.sourceUrl);
        return importCrmRows(deps.prisma, context.actor.spaceId, rowsFromCsv(text), {
          label: "Google Sheet",
          url: input.sourceUrl,
          userId: context.actor.userId,
        });
      }),
      mcpToken: crmEnabled.crm.mcpToken.handler(async ({ context }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        return issueCrmToken(deps.prisma, context.actor.spaceId, context.actor.userId);
      }),
      connect: crmEnabled.crm.connect.handler(async ({ context, input }) => {
        await requireSpaceMembership(deps.prisma, context.actor);
        try {
          return await arch3rCrmLink(
            deps.prisma,
            context.actor.spaceId,
            context.actor.userId,
            input.accessToken,
          );
        } catch (error) {
          throw new ClientError(
            "BAD_REQUEST",
            error instanceof Error ? error.message : "ARCH3R CRM could not be connected.",
          );
        }
      }),
    },
  };
}
