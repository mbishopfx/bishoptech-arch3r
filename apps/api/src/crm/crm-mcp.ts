import type { CrmStage } from "@rakazo/contracts";
import { CRM_STAGES } from "@rakazo/contracts";
import type { PrismaClient } from "@rakazo/db";
import type { Hono } from "hono";
import {
  addCrmActivity,
  getCrmLead,
  importCrmRows,
  listCrmLeads,
  rowsFromCsv,
  setCrmStage,
  spaceForCrmToken,
  upsertCrmLead,
} from "./crm-store.js";
import {
  addSuppression,
  contactTimeline,
  createCampaignDraft,
  deliverabilityReport,
  reportOutreachEvent,
} from "./outreach-store.js";

const TOOLS = [
  {
    name: "crm_list_leads",
    description: "List CRM leads. Filter by a search string, pipeline stage, or tag.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        stage: { type: "string", enum: [...CRM_STAGES] },
        tag: { type: "string" },
      },
    },
  },
  {
    name: "crm_get_lead",
    description: "Read one lead and its activity. Use the sourceUrl when you cite where it came from.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "crm_upsert_lead",
    description:
      "Create or update a lead. Match is by email, or by name plus company. Always include sourceUrl when you have the page, sheet, or file the lead came from.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        company: { type: "string" },
        title: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        website: { type: "string" },
        sourceUrl: { type: "string" },
        stage: { type: "string", enum: [...CRM_STAGES] },
        tags: { type: "array", items: { type: "string" } },
        summary: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "crm_set_stage",
    description: "Move a lead to a pipeline stage and log the change.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        stage: { type: "string", enum: [...CRM_STAGES] },
      },
      required: ["id", "stage"],
    },
  },
  {
    name: "crm_add_note",
    description: "Log outreach, a call, or a note on a lead. Include sourceUrl when the note refers to a page.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        summary: { type: "string" },
        sourceUrl: { type: "string" },
      },
      required: ["id", "summary"],
    },
  },
  {
    name: "crm_import_csv",
    description: "Seed leads from CSV text. The first row must be a header.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
        filename: { type: "string" },
        sourceUrl: { type: "string" },
      },
      required: ["text"],
    },
  },
  {
    name: "crm_search_contacts",
    description: "Search contacts for outbound. Same filters as the lead list.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        stage: { type: "string", enum: [...CRM_STAGES] },
        tag: { type: "string" },
      },
    },
  },
  {
    name: "crm_get_contact_timeline",
    description: "Read a contact's notes and outreach events.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "crm_add_suppression",
    description: "Stop outreach to an email or domain. Opt-outs and complaints use this.",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string" },
        domain: { type: "string" },
        reason: { type: "string" },
      },
      required: ["reason"],
    },
  },
  {
    name: "crm_report_event",
    description:
      "Report a send, open, reply, bounce, or opt-out back into the CRM. Sending from the main domain is rejected.",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["sent", "delivered", "opened", "clicked", "replied", "bounced_hard", "bounced_soft", "unsubscribed", "complaint"],
        },
        leadId: { type: "string" },
        email: { type: "string" },
        mailbox: { type: "string" },
        subject: { type: "string" },
        providerMessageId: { type: "string" },
        summary: { type: "string" },
        agentId: { type: "string" },
      },
      required: ["type"],
    },
  },
  {
    name: "crm_create_campaign_draft",
    description: "Save a campaign draft. It does not send. Activation stays for a person to approve.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        offer: { type: "string" },
        icp: { type: "string" },
        agentId: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "crm_get_deliverability_report",
    description: "Read the three sending domains and how many contacts are suppressed.",
    inputSchema: { type: "object", properties: {} },
  },
];

type Call = { name?: string; arguments?: Record<string, unknown> };

function textResult(value: unknown) {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

export async function callCrmTool(
  prisma: PrismaClient,
  spaceId: string,
  userId: string,
  call: Call,
) {
  const args = call.arguments ?? {};
  const text = (key: string) => (typeof args[key] === "string" ? args[key] : undefined);
  switch (call.name) {
    case "crm_list_leads":
      return textResult(
        await listCrmLeads(prisma, spaceId, {
          query: text("query"),
          stage: CRM_STAGES.find((stage) => stage === text("stage")),
          tag: text("tag"),
        }),
      );
    case "crm_get_lead": {
      const found = await getCrmLead(prisma, spaceId, text("id") ?? "");
      return textResult(found ?? { error: "Lead not found" });
    }
    case "crm_upsert_lead":
      return textResult(
        await upsertCrmLead(prisma, spaceId, {
          name: text("name") ?? "",
          company: text("company"),
          title: text("title"),
          email: text("email"),
          phone: text("phone"),
          website: text("website"),
          sourceUrl: text("sourceUrl"),
          sourceLabel: "MCP",
          stage: CRM_STAGES.find((stage) => stage === text("stage")) as CrmStage | undefined,
          tags: Array.isArray(args.tags) ? args.tags.filter((tag) => typeof tag === "string") : [],
          summary: text("summary"),
          actorUserId: userId,
        }),
      );
    case "crm_set_stage": {
      const stage = CRM_STAGES.find((item) => item === text("stage"));
      if (!stage) return textResult({ error: "Unknown stage" });
      return textResult(await setCrmStage(prisma, spaceId, text("id") ?? "", stage, userId));
    }
    case "crm_add_note":
      await addCrmActivity(prisma, spaceId, {
        leadId: text("id") ?? "",
        kind: "note",
        summary: text("summary") ?? "",
        sourceUrl: text("sourceUrl"),
        actorUserId: userId,
      });
      return textResult({ ok: true });
    case "crm_import_csv":
      return textResult(
        await importCrmRows(prisma, spaceId, rowsFromCsv(text("text") ?? ""), {
          label: text("filename") || "MCP CSV",
          url: text("sourceUrl") ?? null,
          userId,
        }),
      );
    case "crm_search_contacts":
      return textResult(
        await listCrmLeads(prisma, spaceId, {
          query: text("query"),
          stage: CRM_STAGES.find((stage) => stage === text("stage")),
          tag: text("tag"),
        }),
      );
    case "crm_get_contact_timeline":
      return textResult(await contactTimeline(prisma, spaceId, text("id") ?? ""));
    case "crm_add_suppression":
      return textResult(
        await addSuppression(prisma, spaceId, {
          email: text("email"),
          domain: text("domain"),
          reason: text("reason") ?? "manual",
          source: "mcp",
          actorUserId: userId,
        }),
      );
    case "crm_report_event":
      return textResult(
        await reportOutreachEvent(prisma, spaceId, {
          type: text("type") ?? "",
          leadId: text("leadId"),
          email: text("email"),
          mailbox: text("mailbox"),
          subject: text("subject"),
          providerMessageId: text("providerMessageId"),
          summary: text("summary"),
          agentId: text("agentId"),
        }),
      );
    case "crm_create_campaign_draft":
      return textResult(
        await createCampaignDraft(prisma, spaceId, {
          name: text("name") ?? "",
          offer: text("offer"),
          icp: text("icp"),
          agentId: text("agentId"),
          userId,
        }),
      );
    case "crm_get_deliverability_report":
      return textResult(await deliverabilityReport(prisma, spaceId));
    default:
      return textResult({ error: "Unknown tool" });
  }
}

export async function handleCrmMcp(prisma: PrismaClient, token: string, body: unknown) {
  const actor = await spaceForCrmToken(prisma, token);
  if (!actor) return { error: { code: -32001, message: "Unauthorized" } };
  const message = body as { id?: unknown; method?: string; params?: { name?: string; arguments?: Record<string, unknown> } };
  if (message.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id: message.id ?? null,
      result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "arch3r-crm", version: "1" } },
    };
  }
  if (message.method === "tools/list") {
    return { jsonrpc: "2.0", id: message.id ?? null, result: { tools: TOOLS } };
  }
  if (message.method === "tools/call") {
    const result = await callCrmTool(prisma, actor.spaceId, actor.userId, message.params ?? {});
    return { jsonrpc: "2.0", id: message.id ?? null, result };
  }
  return { jsonrpc: "2.0", id: message.id ?? null, result: {} };
}

export function mountCrmMcp(app: Hono, prisma: PrismaClient) {
  app.post("/mcp/crm", async (c) => {
    const header = c.req.header("authorization") ?? "";
    const token = header.replace(/^Bearer\s+/i, "").trim();
    const body = await c.req.json().catch(() => ({}));
    const result = await handleCrmMcp(prisma, token, body);
    const unauthorized =
      typeof result === "object" &&
      result !== null &&
      "error" in result &&
      (result as { error?: { code?: number } }).error?.code === -32001;
    return c.json(result, unauthorized ? 401 : 200);
  });
}

export { TOOLS as CRM_MCP_TOOLS };
