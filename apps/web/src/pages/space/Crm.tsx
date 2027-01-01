import { Trans, useLingui } from "@lingui/react/macro";
import type { CrmLead, CrmStage } from "@rakazo/contracts";
import { CRM_STAGES } from "@rakazo/contracts";
import { Button, cn } from "@rakazo/ui-web";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSave, useSpaceQueries } from "../../lib/query/query";
import { arch3rAccessToken } from "../model-settings/arch3r-sign-in";
import { CrmCenter } from "./crm-center";

const STAGE_LABEL: Record<CrmStage, string> = {
  new: "New",
  qualified: "Qualified",
  outreach: "Outreach",
  replied: "Replied",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

type Connector = {
  id: string;
  name: string;
  slug: string;
  endpoint: string | null;
  oauthStatus: "none" | "connected" | "reconnect";
  enabled: boolean;
};

type BotRow = { id: string; name: string };

function isSheetSource(server: Connector) {
  const text = `${server.name} ${server.slug} ${server.endpoint ?? ""}`.toLowerCase();
  return text.includes("sheet") || text.includes("drive") || text.includes("googleapis");
}

function leadLine(lead: Pick<CrmLead, "name" | "company" | "sourceUrl" | "id">) {
  const who = lead.company ? `${lead.name} at ${lead.company}` : lead.name;
  const source = lead.sourceUrl ? ` Source: ${lead.sourceUrl}.` : "";
  return { who, source, id: lead.id };
}

export function CrmPage() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const queries = useSpaceQueries();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const linkCrm = useSave({
    sensitive: true,
    failed: t`That ARCH3R email or password was not accepted`,
    save: async (input: { email: string; password: string }, rpc) => {
      const accessToken = await arch3rAccessToken(input.email, input.password);
      const link = await rpc.crm.connect({ accessToken });
      await rpc.capabilities.install({
        kind: "mcp",
        name: "ARCH3R CRM",
        source: link.source,
        credential: link.credential,
        config: { preset: "custom", auth: { type: "bearer" } },
      });
    },
    onSaved: () => {
      setAccountPassword("");
      void queryClient.invalidateQueries({ queryKey: queries.crm.status.key() });
    },
  });
  const status = useQuery(queries.crm.status.queryOptions());
  const servers = useQuery(queries.mcp.servers.list.queryOptions());
  const bots = useQuery(queries.bots.list.queryOptions());
  const leads = useQuery(
    queries.crm.list.queryOptions({
      input: { query: search || undefined },
    }),
  );
  const detailOptions = queries.crm.get.queryOptions({ input: { id: selected ?? "none" } });
  const detail = useQuery({ ...detailOptions, enabled: Boolean(selected) });
  const sources = useMemo(
    () => ((servers.data ?? []) as Connector[]).filter(isSheetSource),
    [servers.data],
  );
  const connected = sources.filter((server) => server.enabled && server.oauthStatus === "connected");
  const bot = ((bots.data ?? []) as BotRow[])[0];
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queries.crm.status.key() });
    void queryClient.invalidateQueries({ queryKey: queries.crm.list.key() });
    if (selected) void queryClient.invalidateQueries({ queryKey: queries.crm.get.key() });
  };
  const ask = useSave({
    failed: t`Could not start that chat`,
    save: async (text: string, rpc) => {
      if (!bot) throw new Error("Add a bot first");
      await rpc.threads.send({ botId: bot.id, text });
      return bot.id;
    },
    onSaved: (botId) => navigate(`/app/${encodeURIComponent(botId)}`),
  });
  const setLeadStage = useSave({
    failed: t`Could not update the CRM`,
    save: (input: { id: string; stage: CrmStage }, rpc) => rpc.crm.setStage(input),
    onSaved: refresh,
  });
  const counts = status.data;
  const onboarding = counts !== undefined && counts.leadCount === 0 && counts.importCount === 0;

  if (onboarding) {
    return (
      <CrmOnboarding
        connected={connected}
        crmConnected={Boolean(counts?.connected)}
        accountEmail={accountEmail}
        accountPassword={accountPassword}
        setAccountEmail={setAccountEmail}
        setAccountPassword={setAccountPassword}
        linking={linkCrm.pending}
        linkError={linkCrm.error}
        onLink={() => {
          void linkCrm.run({ email: accountEmail.trim(), password: accountPassword });
        }}
        hasInstalled={sources.length > 0}
        picked={picked}
        setPicked={setPicked}
        pending={ask.pending || servers.isPending}
        onConnect={() => navigate("?integrations")}
        onSeed={() => {
          const names = connected
            .filter((server) => picked.includes(server.id))
            .map((server) => server.name);
          void ask.run(
            `Using the signed-in Google account${names.length === 1 ? "" : "s"} ${names.join(", ")}, find spreadsheets that are contact or lead lists. For each person, save a CRM lead with crm_upsert_lead. Keep the sheet link as sourceUrl, choose a stage, and tag the list name. Then tell me how many you added. Do not invent emails or companies.`,
          );
        }}
      />
    );
  }

  const rows = leads.data ?? [];
  return (
    <div className="flex h-full min-h-0">
      <CrmCenter
        leads={rows}
        selectedId={selected}
        onSelect={setSelected}
        pending={ask.pending || setLeadStage.pending}
        onAsk={(text) => void ask.run(text)}
        onStage={(id, nextStage) => void setLeadStage.run({ id, stage: nextStage })}
      />
      {detail.data ? (
        <LeadProfile
          lead={detail.data.lead}
          activities={detail.data.activities}
          pending={ask.pending || setLeadStage.pending}
          onStage={(nextStage) => void setLeadStage.run({ id: detail.data!.lead.id, stage: nextStage })}
          onAsk={(text) => void ask.run(text)}
        />
      ) : null}
    </div>
  );
}

function StageChip({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-body-sm",
        active ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground",
      )}
    >
      {label} {count}
    </button>
  );
}

function nextActions(leads: CrmLead[]) {
  return leads
    .map((lead) => nextAction(lead))
    .filter((item): item is NonNullable<ReturnType<typeof nextAction>> => item !== null)
    .sort((a, b) => a.rank - b.rank);
}

function nextAction(lead: CrmLead) {
  const { who, source } = leadLine(lead);
  const base = `Lead id ${lead.id}. ${who}.${source}`;
  if (lead.stage === "replied") {
    return {
      lead,
      rank: 0,
      action: "They replied. Answer or book the meeting.",
      prompt: `${base} Read the CRM timeline, then draft the reply. Do not send it. If they opted out, call crm_add_suppression.`,
    };
  }
  if (lead.stage === "meeting") {
    return {
      lead,
      rank: 1,
      action: "Prep the meeting.",
      prompt: `${base} Prepare a short briefing and the one outcome we want from the meeting. Do not invent facts.`,
    };
  }
  if (lead.stage === "qualified") {
    return {
      lead,
      rank: 2,
      action: "Write the angle, then the first note.",
      prompt: `${base} Write a first-touch email from an arch3rtech.com, arch3rtechnologies.com, or arch3rtechnology.com inbox. Do not send it. Never use the main domain.`,
    };
  }
  if (lead.stage === "new") {
    return {
      lead,
      rank: lead.email ? 3 : 4,
      action: lead.email ? "Ready for a first note." : "Find a way to reach them.",
      prompt: lead.email
        ? `${base} Draft a first email. Do not send it.`
        : `${base} Find a current email and save it with crm_upsert_lead. Do not invent one.`,
    };
  }
  if (lead.stage === "outreach") {
    return {
      lead,
      rank: 5,
      action: "Check whether they answered.",
      prompt: `${base} Check the timeline. If there is a reply, move the stage. If they opted out, suppress them.`,
    };
  }
  return null;
}

function CrmOnboarding({
  connected,
  crmConnected,
  accountEmail,
  accountPassword,
  setAccountEmail,
  setAccountPassword,
  linking,
  linkError,
  onLink,
  hasInstalled,
  picked,
  setPicked,
  pending,
  onConnect,
  onSeed,
}: {
  connected: Connector[];
  crmConnected: boolean;
  accountEmail: string;
  accountPassword: string;
  setAccountEmail: (value: string) => void;
  setAccountPassword: (value: string) => void;
  linking: boolean;
  linkError: Error | null;
  onLink: () => void;
  hasInstalled: boolean;
  picked: string[];
  setPicked: (ids: string[]) => void;
  pending: boolean;
  onConnect: () => void;
  onSeed: () => void;
}) {
  const all = connected.length > 0 && picked.length === connected.length;
  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-xl flex-col gap-6 overflow-y-auto px-6 py-8">
      <div className="grid gap-2">
        <p className="text-body-sm text-muted-foreground">
          <Trans>CRM</Trans>
        </p>
        <h1 className="text-[28px] font-medium leading-tight tracking-tight">
          <Trans>Bring in the leads you already have</Trans>
        </h1>
        <p className="text-body text-muted-foreground">
          <Trans>
            ARCH3R checks Google Drive and Sheets that are signed in, then reads the accounts you
            pick with your ARCH3R model.
          </Trans>
        </p>
      </div>
      {!crmConnected ? (
        <form
          className="grid gap-3 rounded-2xl border border-border p-5"
          onSubmit={(event) => {
            event.preventDefault();
            onLink();
          }}
        >
          <h2 className="text-body font-medium">
            <Trans>Sign in to ARCH3R CRM</Trans>
          </h2>
          <p className="text-body text-muted-foreground">
            <Trans>Use the same email and password you use to sign in to ARCH3R.</Trans>
          </p>
          <input
            type="email"
            autoComplete="username"
            required
            value={accountEmail}
            onChange={(event) => setAccountEmail(event.target.value)}
            placeholder="Email"
            className="rounded-xl border border-border bg-transparent px-3 py-2 text-body"
          />
          <input
            type="password"
            autoComplete="current-password"
            required
            value={accountPassword}
            onChange={(event) => setAccountPassword(event.target.value)}
            placeholder="Password"
            className="rounded-xl border border-border bg-transparent px-3 py-2 text-body"
          />
          {linkError ? <p className="text-body text-destructive">{linkError.message}</p> : null}
          <Button type="submit" disabled={linking}>
            {linking ? <Trans>Connecting…</Trans> : <Trans>Connect ARCH3R CRM</Trans>}
          </Button>
        </form>
      ) : null}
      {connected.length === 0 ? (
        <article className="rounded-2xl border border-border p-5">
          <h2 className="text-body font-medium">
            <Trans>No sheets connected yet</Trans>
          </h2>
          <p className="mt-1 text-body text-muted-foreground">
            {hasInstalled ? (
              <Trans>A Google connector is installed, but it is not signed in.</Trans>
            ) : (
              <Trans>Connect Drive or Sheets. ARCH3R uses that sign-in to find your lists.</Trans>
            )}
          </p>
          <Button type="button" className="mt-4" onClick={onConnect}>
            <Trans>Connect Google</Trans>
          </Button>
        </article>
      ) : (
        <section className="grid gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-body font-medium">
              <Trans>Accounts with sheets</Trans>
            </h2>
            <button
              type="button"
              className="text-body-sm text-muted-foreground hover:text-foreground"
              onClick={() => setPicked(all ? [] : connected.map((server) => server.id))}
            >
              {all ? <Trans>Clear</Trans> : <Trans>Select all</Trans>}
            </button>
          </div>
          {connected.map((server) => {
            const on = picked.includes(server.id);
            return (
              <button
                key={server.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setPicked(on ? picked.filter((id) => id !== server.id) : [...picked, server.id])
                }
                className={cn(
                  "flex items-center justify-between rounded-2xl border px-4 py-3 text-start",
                  on ? "border-foreground" : "border-border hover:border-foreground/30",
                )}
              >
                <span>
                  <span className="block text-body font-medium">{server.name}</span>
                  <span className="text-body-sm text-muted-foreground">
                    <Trans>Signed in · sheets in this account</Trans>
                  </span>
                </span>
                <span
                  className={cn(
                    "size-4 rounded-full border",
                    on ? "border-foreground bg-foreground" : "border-border",
                  )}
                />
              </button>
            );
          })}
          <Button
            type="button"
            className="mt-3"
            disabled={pending || picked.length === 0 || !crmConnected}
            onClick={onSeed}
          >
            {pending ? <Trans>Starting…</Trans> : <Trans>Seed with ARCH3R</Trans>}
          </Button>
          <button type="button" className="text-body-sm text-muted-foreground" onClick={onConnect}>
            <Trans>Connect another account</Trans>
          </button>
        </section>
      )}
    </div>
  );
}

function LeadProfile({
  lead,
  activities,
  pending,
  onStage,
  onAsk,
}: {
  lead: CrmLead;
  activities: Array<{ id: string; summary: string }>;
  pending: boolean;
  onStage: (stage: CrmStage) => void;
  onAsk: (text: string) => void;
}) {
  const { who, source } = leadLine(lead);
  const actions = [
    [
      "Find recent info",
      `Find recent public information about ${who}.${source} Summarize only what you can source. Do not invent facts.`,
    ],
    [
      "Find contact data",
      `Find a current email, phone, role, and company site for ${who}.${source} Save anything new on CRM lead ${lead.id} with crm_upsert_lead and keep the source link.`,
    ],
    [
      "Draft outreach",
      `Draft a short first message to ${who}.${source} Keep it specific. Do not send it.`,
    ],
  ] as const;
  return (
    <aside className="flex w-96 shrink-0 flex-col gap-5 overflow-auto border-s border-border p-5">
      <div>
        <h2 className="text-body-lg font-medium">{lead.name}</h2>
        <p className="text-body text-muted-foreground">{[lead.title, lead.company].filter(Boolean).join(" · ")}</p>
      </div>
      {lead.sourceUrl ? (
        <a className="truncate text-body underline-offset-2 hover:underline" href={lead.sourceUrl}>
          {lead.sourceLabel ?? lead.sourceUrl}
        </a>
      ) : null}
      <label className="grid gap-1 text-body-sm text-muted-foreground">
        <Trans>Stage</Trans>
        <select
          className="h-8 rounded-lg border border-border bg-background px-2 text-body text-foreground"
          value={lead.stage}
          disabled={pending}
          onChange={(event) => onStage(event.target.value as CrmStage)}
        >
          {CRM_STAGES.map((item) => (
            <option key={item} value={item}>
              {STAGE_LABEL[item]}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-2">
        {actions.map(([label, prompt]) => (
          <Button key={label} type="button" variant="outline" disabled={pending} onClick={() => onAsk(prompt)}>
            {label}
          </Button>
        ))}
      </div>
      <ul className="grid gap-2 text-body-sm text-muted-foreground">
        {activities.map((activity) => (
          <li key={activity.id}>{activity.summary}</li>
        ))}
      </ul>
    </aside>
  );
}
