import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@rakazo/db";
import { LOOKALIKE_DOMAINS, assertCanSend, domainOf, type DomainStatus } from "./outreach-guardrails.js";

const EVENT_TYPES = [
  "sent",
  "delivered",
  "opened",
  "clicked",
  "replied",
  "bounced_hard",
  "bounced_soft",
  "unsubscribed",
  "complaint",
] as const;

export type OutreachEventType = (typeof EVENT_TYPES)[number];

function clean(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function ensureSendingDomains(prisma: PrismaClient, spaceId: string) {
  for (const domain of LOOKALIKE_DOMAINS) {
    await prisma.$executeRaw`
      INSERT INTO crm_sending_domains (id, "spaceId", domain, status, "warmupStartedAt")
      VALUES (${randomUUID()}, ${spaceId}, ${domain}, 'warming', now())
      ON CONFLICT ("spaceId", lower(domain)) DO NOTHING`;
  }
}

export async function isSuppressed(prisma: PrismaClient, spaceId: string, email: string) {
  const domain = domainOf(email);
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM crm_suppressions
    WHERE "spaceId" = ${spaceId}
      AND (
        (${email}::text IS NOT NULL AND lower(email) = lower(${email}))
        OR (${domain}::text IS NOT NULL AND lower(domain) = lower(${domain}))
      )
    LIMIT 1`;
  return rows.length > 0;
}

export async function addSuppression(
  prisma: PrismaClient,
  spaceId: string,
  input: { email?: string; domain?: string; reason: string; source?: string; actorUserId?: string },
) {
  const email = clean(input.email)?.toLowerCase() ?? null;
  const domain = clean(input.domain)?.toLowerCase() ?? (email ? domainOf(email) : null);
  if (!email && !domain) throw new Error("A suppression needs an email or a domain.");
  const id = randomUUID();
  await prisma.$executeRaw`
    INSERT INTO crm_suppressions (id, "spaceId", email, domain, reason, source)
    VALUES (${id}, ${spaceId}, ${email}, ${domain}, ${input.reason}, ${clean(input.source)})`;
  if (email) {
    await prisma.$executeRaw`
      UPDATE crm_enrollments SET status = 'stopped', "updatedAt" = now()
      WHERE "spaceId" = ${spaceId}
        AND status IN ('queued', 'active')
        AND "leadId" IN (SELECT id FROM crm_leads WHERE "spaceId" = ${spaceId} AND lower(email) = ${email})`;
    await prisma.$executeRaw`
      UPDATE crm_leads SET stage = 'lost', summary = 'Do not contact', "updatedAt" = now()
      WHERE "spaceId" = ${spaceId} AND lower(email) = ${email} AND "archivedAt" IS NULL`;
  }
  await prisma.$executeRaw`
    INSERT INTO crm_agent_runs (id, "spaceId", agent, tool, input, output)
    VALUES (${randomUUID()}, ${spaceId}, ${clean(input.source) ?? "agent"}, 'add_suppression',
      ${JSON.stringify({ email, domain, reason: input.reason })}::jsonb, ${JSON.stringify({ id })}::jsonb)`;
  return { id, email, domain, stopped: true };
}

export async function reportOutreachEvent(
  prisma: PrismaClient,
  spaceId: string,
  input: {
    type: string;
    leadId?: string;
    email?: string;
    mailbox?: string;
    subject?: string;
    providerMessageId?: string;
    summary?: string;
    agentId?: string;
  },
) {
  const type = EVENT_TYPES.find((item) => item === input.type);
  if (!type) throw new Error("Unknown outreach event.");
  const leadId = clean(input.leadId);
  const email = clean(input.email)?.toLowerCase() ?? null;
  if (type === "sent" && email && (await isSuppressed(prisma, spaceId, email))) {
    return { ok: false, reason: "That contact is on the do-not-contact list." };
  }
  if (type === "sent" && input.mailbox) {
    const domain = domainOf(input.mailbox);
    const domains = await prisma.$queryRaw<Array<{ status: string; spfOk: boolean; dkimOk: boolean; dmarcOk: boolean; warmupStartedAt: Date | null }>>`
      SELECT status, "spfOk", "dkimOk", "dmarcOk", "warmupStartedAt"
      FROM crm_sending_domains
      WHERE "spaceId" = ${spaceId} AND lower(domain) = ${domain}
      LIMIT 1`;
    const row = domains[0];
    const decision = assertCanSend({
      fromAddress: input.mailbox,
      domainStatus: (row?.status as DomainStatus | undefined) ?? "warming",
      dnsOk: Boolean(row?.spfOk && row?.dkimOk && row?.dmarcOk),
      sentToday: 0,
      warmupStartedAt: row?.warmupStartedAt,
      suppressed: email ? await isSuppressed(prisma, spaceId, email) : false,
    });
    if (!decision.ok) return decision;
  }
  const messageId = randomUUID();
  await prisma.$executeRaw`
    INSERT INTO crm_messages (
      id, "spaceId", "leadId", direction, mailbox, "toAddress", subject, "providerMessageId", "agentId", "sentAt"
    ) VALUES (
      ${messageId}, ${spaceId}, ${leadId}, ${type === "replied" ? "inbound" : "outbound"},
      ${clean(input.mailbox)}, ${email}, ${clean(input.subject)}, ${clean(input.providerMessageId)},
      ${clean(input.agentId)}, ${type === "sent" ? new Date() : null}
    )`;
  await prisma.$executeRaw`
    INSERT INTO crm_email_events (id, "spaceId", "messageId", "leadId", type, payload)
    VALUES (${randomUUID()}, ${spaceId}, ${messageId}, ${leadId}, ${type}, ${JSON.stringify(input)}::jsonb)`;
  if (leadId) {
    const stage = type === "replied" ? "replied" : type === "sent" ? "outreach" : null;
    if (stage) {
      await prisma.$executeRaw`
        UPDATE crm_leads SET stage = ${stage}, "updatedAt" = now()
        WHERE id = ${leadId} AND "spaceId" = ${spaceId}`;
    }
    await prisma.$executeRaw`
      INSERT INTO crm_activities (id, "spaceId", "leadId", kind, summary, "actorBotId")
      VALUES (${randomUUID()}, ${spaceId}, ${leadId}, ${type}, ${clean(input.summary) ?? type}, ${clean(input.agentId)})`;
  }
  if (type === "unsubscribed" && email) {
    await addSuppression(prisma, spaceId, { email, reason: "opt_out", source: input.agentId ?? "reply" });
  }
  return { ok: true, messageId };
}

export async function createCampaignDraft(
  prisma: PrismaClient,
  spaceId: string,
  input: { name: string; offer?: string; icp?: string; agentId?: string; userId?: string },
) {
  const id = randomUUID();
  await prisma.$executeRaw`
    INSERT INTO crm_campaigns (id, "spaceId", name, offer, icp, status, "createdByUserId", "createdByAgent")
    VALUES (${id}, ${spaceId}, ${input.name}, ${clean(input.offer)}, ${clean(input.icp)}, 'draft',
      ${input.userId ?? null}, ${clean(input.agentId)})`;
  return { id, status: "draft" as const };
}

export async function deliverabilityReport(prisma: PrismaClient, spaceId: string) {
  await ensureSendingDomains(prisma, spaceId);
  const domains = await prisma.$queryRaw<Array<{ domain: string; status: string; spfOk: boolean; dkimOk: boolean; dmarcOk: boolean }>>`
    SELECT domain, status, "spfOk", "dkimOk", "dmarcOk"
    FROM crm_sending_domains WHERE "spaceId" = ${spaceId} ORDER BY domain`;
  const suppressions = await prisma.$queryRaw<Array<{ count: number }>>`
    SELECT COUNT(*)::int AS count FROM crm_suppressions WHERE "spaceId" = ${spaceId}`;
  return { domains, suppressions: suppressions[0]?.count ?? 0 };
}

export async function contactTimeline(prisma: PrismaClient, spaceId: string, leadId: string) {
  const activity = await prisma.$queryRaw<Array<{ kind: string; summary: string; createdAt: Date }>>`
    SELECT kind, summary, "createdAt" FROM crm_activities
    WHERE "spaceId" = ${spaceId} AND "leadId" = ${leadId}
    ORDER BY "createdAt" DESC LIMIT 50`;
  const events = await prisma.$queryRaw<Array<{ type: string; occurredAt: Date }>>`
    SELECT type, "occurredAt" FROM crm_email_events
    WHERE "spaceId" = ${spaceId} AND "leadId" = ${leadId}
    ORDER BY "occurredAt" DESC LIMIT 50`;
  return {
    activity: activity.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    events: events.map((row) => ({ ...row, occurredAt: row.occurredAt.toISOString() })),
  };
}
