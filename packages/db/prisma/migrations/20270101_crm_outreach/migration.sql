CREATE TABLE IF NOT EXISTS crm_companies (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  name text NOT NULL,
  domain text,
  industry text,
  size text,
  location text,
  source text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_companies_space_domain
  ON crm_companies ("spaceId", lower(domain)) WHERE domain IS NOT NULL;

ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS "companyId" text;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS "emailStatus" text NOT NULL DEFAULT 'unverified';
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS "linkedinUrl" text;

CREATE TABLE IF NOT EXISTS crm_sending_domains (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  domain text NOT NULL,
  "spfOk" boolean NOT NULL DEFAULT false,
  "dkimOk" boolean NOT NULL DEFAULT false,
  "dmarcOk" boolean NOT NULL DEFAULT false,
  "dmarcPolicy" text,
  status text NOT NULL DEFAULT 'warming',
  "warmupStartedAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_sending_domains_space
  ON crm_sending_domains ("spaceId", lower(domain));

CREATE TABLE IF NOT EXISTS crm_mailboxes (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  "domainId" text NOT NULL,
  address text NOT NULL,
  "displayName" text,
  "providerMailboxId" text,
  "dailyCap" integer NOT NULL DEFAULT 30,
  "sentToday" integer NOT NULL DEFAULT 0,
  "warmupStatus" text NOT NULL DEFAULT 'warming',
  "healthScore" integer,
  status text NOT NULL DEFAULT 'active',
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_mailboxes_space_address
  ON crm_mailboxes ("spaceId", lower(address));

CREATE TABLE IF NOT EXISTS crm_suppressions (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  email text,
  domain text,
  reason text NOT NULL,
  source text,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS crm_suppressions_space_email
  ON crm_suppressions ("spaceId", lower(email));

CREATE TABLE IF NOT EXISTS crm_campaigns (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  name text NOT NULL,
  offer text,
  icp text,
  "providerCampaignId" text,
  status text NOT NULL DEFAULT 'draft',
  "createdByUserId" text,
  "createdByAgent" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_sequence_steps (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  "campaignId" text NOT NULL,
  "stepNo" integer NOT NULL,
  "delayDays" integer NOT NULL DEFAULT 0,
  subject text NOT NULL,
  "bodyTemplate" text NOT NULL,
  variant text
);

CREATE TABLE IF NOT EXISTS crm_enrollments (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  "leadId" text NOT NULL,
  "campaignId" text NOT NULL,
  "mailboxId" text,
  "currentStep" integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'queued',
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_messages (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  "leadId" text,
  "enrollmentId" text,
  direction text NOT NULL,
  mailbox text,
  "toAddress" text,
  subject text,
  body text,
  "providerMessageId" text,
  "threadId" text,
  "agentId" text,
  "approvedBy" text,
  "sentAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_email_events (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  "messageId" text,
  "leadId" text,
  type text NOT NULL,
  payload jsonb,
  "occurredAt" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_email_events_provider
  ON crm_email_events ("spaceId", "messageId", type, "occurredAt");

CREATE TABLE IF NOT EXISTS crm_replies (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  "messageId" text NOT NULL,
  "leadId" text,
  classification text,
  sentiment text,
  summary text,
  "nextAction" text,
  "handledBy" text,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_tasks (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  "leadId" text,
  summary text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_agent_runs (
  id text PRIMARY KEY,
  "spaceId" text NOT NULL,
  agent text NOT NULL,
  tool text NOT NULL,
  input jsonb,
  output jsonb,
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
