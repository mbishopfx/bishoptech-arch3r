CREATE TABLE IF NOT EXISTS crm_leads (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  name text NOT NULL,
  company text,
  title text,
  email text,
  phone text,
  website text,
  "sourceUrl" text,
  "sourceLabel" text,
  stage text NOT NULL DEFAULT 'new',
  tags text[] NOT NULL DEFAULT '{}',
  summary text,
  "createdByUserId" text,
  "createdByBotId" text,
  "archivedAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS crm_leads_space_updated ON crm_leads ("spaceId", "updatedAt" DESC);

CREATE TABLE IF NOT EXISTS crm_activities (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  "leadId" text NOT NULL,
  kind text NOT NULL,
  summary text NOT NULL,
  "sourceUrl" text,
  "actorUserId" text,
  "actorBotId" text,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS crm_activities_lead ON crm_activities ("leadId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS crm_imports (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  kind text NOT NULL,
  "sourceUrl" text,
  "fileName" text,
  added integer NOT NULL DEFAULT 0,
  updated integer NOT NULL DEFAULT 0,
  "createdByUserId" text,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_mcp_tokens (
  id text PRIMARY KEY,
  "userId" text NOT NULL,
  "spaceId" text NOT NULL,
  "tokenHash" text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_mcp_tokens_user ON crm_mcp_tokens ("userId");
CREATE UNIQUE INDEX IF NOT EXISTS crm_mcp_tokens_hash ON crm_mcp_tokens ("tokenHash");
