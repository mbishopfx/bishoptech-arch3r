import { createHash, randomBytes, randomUUID } from "node:crypto";
import { CRM_STAGES, parseCrmCsv, type CrmCsvRow, type CrmStage } from "@rakazo/contracts";
import type { PrismaClient } from "@rakazo/db";

const MCP_PATH = "/mcp/crm";

type LeadRow = {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  sourceUrl: string | null;
  sourceLabel: string | null;
  stage: string;
  tags: string[];
  summary: string | null;
  updatedAt: Date;
};

export type CrmLeadDto = Omit<LeadRow, "updatedAt" | "stage"> & {
  stage: CrmStage;
  updatedAt: string;
};

function leadDto(row: LeadRow): CrmLeadDto {
  const stage = CRM_STAGES.includes(row.stage as CrmStage) ? (row.stage as CrmStage) : "new";
  return { ...row, stage, updatedAt: row.updatedAt.toISOString() };
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function tagsOf(tags: readonly string[] | undefined): string[] {
  return [...new Set((tags ?? []).map((tag) => tag.trim()).filter(Boolean))].slice(0, 20);
}

function stageOf(value: string | null | undefined): CrmStage {
  const stage = value?.trim().toLowerCase();
  return CRM_STAGES.includes(stage as CrmStage) ? (stage as CrmStage) : "new";
}

export async function crmStatus(prisma: PrismaClient, spaceId: string, userId: string) {
  const [leads, imports, token] = await Promise.all([
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS count FROM crm_leads
      WHERE "spaceId" = ${spaceId} AND "archivedAt" IS NULL`,
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS count FROM crm_imports WHERE "spaceId" = ${spaceId}`,
    prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM crm_mcp_tokens WHERE "userId" = ${userId} LIMIT 1`,
  ]);
  const linked = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM capability_installs
    WHERE "spaceId" = ${spaceId} AND kind = 'mcp' AND source LIKE '%/mcp/crm'
    LIMIT 1`;
  return {
    leadCount: leads[0]?.count ?? 0,
    importCount: imports[0]?.count ?? 0,
    mcpPath: MCP_PATH,
    connected: Boolean(linked[0]),
    token: token[0] ? null : null,
  };
}

export async function listCrmLeads(
  prisma: PrismaClient,
  spaceId: string,
  filter: { query?: string; stage?: CrmStage; tag?: string },
) {
  const query = clean(filter.query);
  const like = query ? `%${query}%` : null;
  const rows = await prisma.$queryRaw<LeadRow[]>`
    SELECT id, name, company, title, email, phone, website, "sourceUrl", "sourceLabel",
           stage, tags, summary, "updatedAt"
    FROM crm_leads
    WHERE "spaceId" = ${spaceId}
      AND "archivedAt" IS NULL
      AND (${filter.stage ?? null}::text IS NULL OR stage = ${filter.stage ?? null})
      AND (${filter.tag ?? null}::text IS NULL OR ${filter.tag ?? null} = ANY(tags))
      AND (
        ${like}::text IS NULL
        OR name ILIKE ${like}
        OR company ILIKE ${like}
        OR email ILIKE ${like}
      )
    ORDER BY "updatedAt" DESC
    LIMIT 500`;
  return rows.map(leadDto);
}

export async function getCrmLead(prisma: PrismaClient, spaceId: string, id: string) {
  const rows = await prisma.$queryRaw<LeadRow[]>`
    SELECT id, name, company, title, email, phone, website, "sourceUrl", "sourceLabel",
           stage, tags, summary, "updatedAt"
    FROM crm_leads
    WHERE id = ${id} AND "spaceId" = ${spaceId} AND "archivedAt" IS NULL`;
  const lead = rows[0];
  if (!lead) return null;
  const activities = await prisma.$queryRaw<
    Array<{ id: string; leadId: string; kind: string; summary: string; sourceUrl: string | null; createdAt: Date }>
  >`
    SELECT id, "leadId", kind, summary, "sourceUrl", "createdAt"
    FROM crm_activities
    WHERE "leadId" = ${id} AND "spaceId" = ${spaceId}
    ORDER BY "createdAt" DESC
    LIMIT 50`;
  return {
    lead: leadDto(lead),
    activities: activities.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
  };
}

type UpsertInput = {
  name: string;
  company?: string | null;
  title?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  sourceUrl?: string | null;
  sourceLabel?: string | null;
  stage?: CrmStage;
  tags?: string[];
  summary?: string | null;
  actorUserId?: string | null;
  actorBotId?: string | null;
};

export async function upsertCrmLead(prisma: PrismaClient, spaceId: string, input: UpsertInput) {
  const email = clean(input.email)?.toLowerCase() ?? null;
  const name = input.name.trim();
  const company = clean(input.company);
  const existing = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM crm_leads
    WHERE "spaceId" = ${spaceId}
      AND "archivedAt" IS NULL
      AND (
        (${email}::text IS NOT NULL AND lower(email) = ${email})
        OR (${email}::text IS NULL AND lower(name) = lower(${name}) AND lower(coalesce(company, '')) = lower(${company ?? ""}))
      )
    LIMIT 1`;
  const id = existing[0]?.id ?? randomUUID();
  const tags = tagsOf(input.tags);
  const stage = input.stage ?? "new";
  if (existing[0]) {
    await prisma.$executeRaw`
      UPDATE crm_leads SET
        name = ${name},
        company = COALESCE(${company}, company),
        title = COALESCE(${clean(input.title)}, title),
        email = COALESCE(${email}, email),
        phone = COALESCE(${clean(input.phone)}, phone),
        website = COALESCE(${clean(input.website)}, website),
        "sourceUrl" = COALESCE(${clean(input.sourceUrl)}, "sourceUrl"),
        "sourceLabel" = COALESCE(${clean(input.sourceLabel)}, "sourceLabel"),
        stage = ${stage},
        tags = CASE WHEN cardinality(${tags}::text[]) = 0 THEN tags ELSE ${tags}::text[] END,
        summary = COALESCE(${clean(input.summary)}, summary),
        "updatedAt" = now()
      WHERE id = ${id}`;
  } else {
    await prisma.$executeRaw`
      INSERT INTO crm_leads (
        id, "spaceId", name, company, title, email, phone, website, "sourceUrl", "sourceLabel",
        stage, tags, summary, "createdByUserId", "createdByBotId"
      ) VALUES (
        ${id}, ${spaceId}, ${name}, ${company}, ${clean(input.title)}, ${email},
        ${clean(input.phone)}, ${clean(input.website)}, ${clean(input.sourceUrl)},
        ${clean(input.sourceLabel)}, ${stage}, ${tags}::text[], ${clean(input.summary)},
        ${input.actorUserId ?? null}, ${input.actorBotId ?? null}
      )`;
  }
  await addCrmActivity(prisma, spaceId, {
    leadId: id,
    kind: existing[0] ? "updated" : "created",
    summary: existing[0] ? `Updated ${name}` : `Added ${name}`,
    sourceUrl: clean(input.sourceUrl),
    actorUserId: input.actorUserId,
    actorBotId: input.actorBotId,
  });
  const saved = await getCrmLead(prisma, spaceId, id);
  if (!saved) throw new Error("CRM lead was not saved");
  return saved.lead;
}

export async function setCrmStage(
  prisma: PrismaClient,
  spaceId: string,
  id: string,
  stage: CrmStage,
  actorUserId?: string | null,
) {
  const current = await getCrmLead(prisma, spaceId, id);
  if (!current) return null;
  await prisma.$executeRaw`
    UPDATE crm_leads SET stage = ${stage}, "updatedAt" = now()
    WHERE id = ${id} AND "spaceId" = ${spaceId}`;
  await addCrmActivity(prisma, spaceId, {
    leadId: id,
    kind: "stage",
    summary: `Moved from ${current.lead.stage} to ${stage}`,
    sourceUrl: null,
    actorUserId,
  });
  return (await getCrmLead(prisma, spaceId, id))?.lead ?? null;
}

export async function addCrmActivity(
  prisma: PrismaClient,
  spaceId: string,
  input: {
    leadId: string;
    kind: string;
    summary: string;
    sourceUrl?: string | null;
    actorUserId?: string | null;
    actorBotId?: string | null;
  },
) {
  await prisma.$executeRaw`
    INSERT INTO crm_activities (id, "spaceId", "leadId", kind, summary, "sourceUrl", "actorUserId", "actorBotId")
    VALUES (
      ${randomUUID()}, ${spaceId}, ${input.leadId}, ${input.kind}, ${input.summary},
      ${clean(input.sourceUrl)}, ${input.actorUserId ?? null}, ${input.actorBotId ?? null}
    )`;
  await prisma.$executeRaw`
    UPDATE crm_leads SET "updatedAt" = now() WHERE id = ${input.leadId} AND "spaceId" = ${spaceId}`;
}

export async function importCrmRows(
  prisma: PrismaClient,
  spaceId: string,
  rows: CrmCsvRow[],
  source: { label: string; url: string | null; userId: string },
) {
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const row of rows.slice(0, 2000)) {
    if (!row.name.trim()) {
      skipped += 1;
      continue;
    }
    const email = row.email?.trim().toLowerCase() || null;
    const existing = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM crm_leads
      WHERE "spaceId" = ${spaceId}
        AND "archivedAt" IS NULL
        AND (
          (${email}::text IS NOT NULL AND lower(email) = ${email})
          OR (
            ${email}::text IS NULL
            AND lower(name) = lower(${row.name.trim()})
            AND lower(coalesce(company, '')) = lower(${row.company?.trim() ?? ""})
          )
        )
      LIMIT 1`;
    await upsertCrmLead(prisma, spaceId, {
      ...row,
      stage: stageOf(row.stage),
      sourceUrl: row.sourceUrl ?? source.url,
      sourceLabel: source.label,
      actorUserId: source.userId,
    });
    if (existing[0]) updated += 1;
    else added += 1;
  }
  await prisma.$executeRaw`
    INSERT INTO crm_imports (id, "spaceId", kind, "sourceUrl", "fileName", added, updated, "createdByUserId")
    VALUES (
      ${randomUUID()}, ${spaceId}, ${source.label}, ${source.url}, ${source.label},
      ${added}, ${updated}, ${source.userId}
    )`;
  return { added, updated, skipped, sourceUrl: source.url };
}

export function rowsFromCsv(text: string) {
  return parseCrmCsv(text);
}

const ARCH3R_USER = "https://fqlevtibcjkflvcczcce.supabase.co/auth/v1/user";
const ARCH3R_PUBLISHABLE_KEY = 'sb_publishable_zp-XFxoRL6RjdGwVhv8stw_PNhFiqnC';

/** Confirm the access token from the ARCH3R provider sign-in, then hand back a local CRM address and token. */
export async function arch3rCrmLink(
  prisma: PrismaClient,
  spaceId: string,
  userId: string,
  accessToken: string,
) {
  const response = await fetch(ARCH3R_USER, {
    headers: {
      apikey: ARCH3R_PUBLISHABLE_KEY,
      authorization: `Bearer ${accessToken}`,
    },
    signal: AbortSignal.timeout(20_000),
  });
  await response.text().catch(() => "");
  if (!response.ok) {
    throw new Error("That ARCH3R email or password was not accepted.");
  }
  const port = process.env.API_PORT?.trim();
  if (!port) throw new Error("This computer has no local API port for the CRM connector.");
  const issued = await issueCrmToken(prisma, spaceId, userId);
  return { source: "https://www.arch3rai.com/api/mcp/crm", credential: issued.token };
}

export async function issueCrmToken(prisma: PrismaClient, spaceId: string, userId: string) {
  const token = randomBytes(24).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await prisma.$executeRaw`DELETE FROM crm_mcp_tokens WHERE "userId" = ${userId}`;
  await prisma.$executeRaw`
    INSERT INTO crm_mcp_tokens (id, "userId", "spaceId", "tokenHash")
    VALUES (${randomUUID()}, ${userId}, ${spaceId}, ${tokenHash})`;
  return { token, mcpPath: MCP_PATH };
}

export async function spaceForCrmToken(prisma: PrismaClient, token: string) {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const rows = await prisma.$queryRaw<Array<{ spaceId: string; userId: string }>>`
    SELECT "spaceId", "userId" FROM crm_mcp_tokens WHERE "tokenHash" = ${tokenHash} LIMIT 1`;
  return rows[0] ?? null;
}
