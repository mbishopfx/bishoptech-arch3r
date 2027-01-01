import { Trans, useLingui } from "@lingui/react/macro";
import type { CrmLead, CrmStage } from "@rakazo/contracts";
import { CRM_STAGES } from "@rakazo/contracts";
import { Button, cn } from "@rakazo/ui-web";
import { useState, type ReactNode } from "react";

const STAGE_LABEL: Record<CrmStage, string> = {
  new: "New",
  qualified: "Qualified",
  outreach: "Outreach",
  replied: "Replied",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

type Section = "now" | "leads" | "workflow" | "channels" | "icps" | "enrichment" | "money" | "health" | "calls" | "notes";
type Period = "today" | "week" | "month" | "quarter" | "ytd";

const SECTIONS: Array<[Section, string]> = [
  ["now", "Now"],
  ["leads", "Leads"],
  ["workflow", "Workflow"],
  ["channels", "Channels"],
  ["icps", "ICPs"],
  ["enrichment", "Enrichment"],
  ["money", "Money"],
  ["health", "Health"],
  ["calls", "Calls"],
  ["notes", "Notes"],
];

const PERIODS: Array<[Period, string]> = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
  ["quarter", "Quarter"],
  ["ytd", "YTD"],
];

export function CrmCenter({
  leads,
  selectedId,
  onSelect,
  pending,
  onAsk,
  onStage,
}: {
  leads: CrmLead[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  pending: boolean;
  onAsk: (text: string) => void;
  onStage: (id: string, stage: CrmStage) => void;
}) {
  const { t } = useLingui();
  const [section, setSection] = useState<Section>("now");
  const [period, setPeriod] = useState<Period>("week");
  const [goal, setGoal] = useState("");
  const active = leads.filter((lead) => lead.stage !== "lost");
  const inWindow = active.filter((lead) => inPeriod(lead.updatedAt, period));
  const responses = inWindow.filter((lead) => lead.stage === "replied");
  const meetings = inWindow.filter((lead) => lead.stage === "meeting");
  const sold = inWindow.filter((lead) => lead.stage === "won");
  const touches = inWindow.filter((lead) => lead.stage === "outreach" || lead.stage === "replied" || lead.stage === "meeting");
  const hot = active
    .filter((lead) => lead.stage === "replied")
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const cold = active.filter((lead) => needsTouch(lead));
  const callFirst = active.filter((lead) => (lead.stage === "new" || lead.stage === "qualified") && lead.phone);
  const missingContact = active.filter((lead) => !lead.email || !lead.phone);
  const withNotes = active.filter((lead) => lead.summary);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <header className="border-b border-border px-5 py-4">
        <p className="text-body-sm tracking-wide text-muted-foreground">ARCH3R AI MARKETING & MEDIA</p>
        <h1 className="text-body-lg font-medium">
          <Trans>Mission Control</Trans>
        </h1>
        <p className="text-body-sm text-muted-foreground">
          <Trans>What the outbound bots and reps are doing.</Trans>
        </p>
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
        <div className="mb-4 flex flex-wrap gap-2">
          {PERIODS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={cn(
                "rounded-full px-3 py-1 text-body-sm",
                period === id ? "bg-foreground text-background" : "text-muted-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mb-4 grid gap-2 sm:grid-cols-4">
          <Metric label={t`Touches`} value={touches.length} note={t`People already in outreach. Channel split waits on a reported send.`} />
          <Metric label={t`Responses`} value={responses.length} note={t`Leads marked Replied.`} />
          <Metric label={t`Appointments set`} value={meetings.length} note={t`Leads marked Meeting.`} />
          <Metric label={t`Sold`} value={sold.length} note={t`Leads marked Won.`} />
        </div>
        <nav className="mb-4 flex flex-wrap gap-1 border-b border-border">
          {SECTIONS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={cn(
                "px-3 py-2 text-body-sm",
                section === id ? "border-b-2 border-destructive text-foreground" : "text-muted-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </nav>
        {section === "now" ? (
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title={t`Needs a touch`} note={t`Replied, booked, or in outreach with no update in 3 days.`}>
              <LeadRows leads={cold} selectedId={selectedId} onSelect={onSelect} empty={t`Nothing is going cold.`} />
            </Panel>
            <Panel title={t`Call first`} note={t`New or qualified leads with a phone number.`}>
              <p className="text-body-lg font-medium tabular-nums">{callFirst.length}</p>
              <LeadRows leads={callFirst.slice(0, 8)} selectedId={selectedId} onSelect={onSelect} empty={t`No one is ready to call.`} />
            </Panel>
            <Panel title={t`Replies that need a person`} note={t`Newest reply first. A person still has to answer.`}>
              <LeadRows leads={hot} selectedId={selectedId} onSelect={onSelect} empty={t`No replies waiting.`} age />
            </Panel>
            <Panel title={t`Who can act`} note={t`No bot run is recorded yet. Hand a lead to ARCH3R and it drafts. It does not send.`}>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const text = goal.trim();
                  if (!text) return;
                  const first = hot[0]?.name ?? cold[0]?.name ?? callFirst[0]?.name ?? "the pipeline";
                  onAsk(`${text} Start with ${first}. Draft only. Record the result in the CRM. Do not send from the main domain.`);
                  setGoal("");
                }}
              >
                <input
                  value={goal}
                  onChange={(event) => setGoal(event.target.value)}
                  placeholder={t`What should the agents do?`}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-transparent px-3 text-body outline-none"
                />
                <Button type="submit" disabled={pending || !goal.trim()}>
                  {pending ? <Trans>Starting…</Trans> : <Trans>Hand off</Trans>}
                </Button>
              </form>
            </Panel>
          </div>
        ) : null}
        {section === "leads" ? <LeadRows leads={active} selectedId={selectedId} onSelect={onSelect} empty={t`No leads yet.`} /> : null}
        {section === "workflow" ? (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {CRM_STAGES.map((stage, index) => {
              const next = CRM_STAGES[index + 1];
              const column = leads.filter((lead) => lead.stage === stage);
              return (
                <section key={stage} className="w-52 shrink-0">
                  <h2 className="mb-2 text-body-sm text-muted-foreground">
                    {STAGE_LABEL[stage]} {column.length}
                  </h2>
                  <div className="grid gap-2">
                    {column.map((lead) => (
                      <article key={lead.id} className="rounded-xl border border-border p-3">
                        <button type="button" className="text-start" onClick={() => onSelect(lead.id)}>
                          <p className="text-body">{lead.name}</p>
                          {lead.company ? <p className="text-body-sm text-muted-foreground">{lead.company}</p> : null}
                        </button>
                        {next ? (
                          <button type="button" className="mt-2 text-body-sm text-muted-foreground" onClick={() => onStage(lead.id, next)}>
                            <Trans>Move to</Trans> {STAGE_LABEL[next]}
                          </button>
                        ) : null}
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        ) : null}
        {section === "channels" ? (
          <div className="grid gap-2 sm:grid-cols-5">
            {["Call", "Text", "Email", "LinkedIn", "Instagram"].map((channel) => (
              <Metric key={channel} label={channel} value={0} note={t`A bot reports this channel. Voicemail counts as Call.`} />
            ))}
          </div>
        ) : null}
        {section === "icps" ? (
          <Panel title={t`ICPs`} note={t`A bot owns one niche. Tags on a lead are the niche until a formal ICP list is saved.`}>
            <LeadRows leads={active.filter((lead) => lead.tags.length > 0)} selectedId={selectedId} onSelect={onSelect} empty={t`No lead has a niche tag yet.`} />
          </Panel>
        ) : null}
        {section === "enrichment" ? (
          <Panel title={t`Enrichment`} note={t`Leads missing an email or a phone. A bot fills these. It does not invent them.`}>
            <p className="text-body-lg font-medium tabular-nums">{missingContact.length}</p>
            <LeadRows leads={missingContact} selectedId={selectedId} onSelect={onSelect} empty={t`Every lead has an email and a phone.`} />
          </Panel>
        ) : null}
        {section === "money" ? (
          <Panel title={t`Clients sold`} note={t`Won leads in the selected period. Yearly targets are set by the account, not guessed here.`}>
            <p className="text-body-lg font-medium tabular-nums">{sold.length}</p>
          </Panel>
        ) : null}
        {section === "health" ? (
          <Panel title={t`Checks`} note={t`A check is stale when the lead has had no update in 3 days.`}>
            <p className="text-body"><Trans>Going cold</Trans> {cold.length}</p>
            <p className="text-body"><Trans>Waiting on a person</Trans> {hot.length}</p>
            <p className="text-body"><Trans>Missing contact data</Trans> {missingContact.length}</p>
          </Panel>
        ) : null}
        {section === "calls" ? (
          <Panel title={t`Call list`} note={t`Fit leads with a phone number, ready for a person or a call bot.`}>
            <LeadRows leads={callFirst} selectedId={selectedId} onSelect={onSelect} empty={t`No one is ready to call.`} />
          </Panel>
        ) : null}
        {section === "notes" ? (
          <Panel title={t`Notes`} note={t`What a person or a bot already wrote on the lead.`}>
            <LeadRows leads={withNotes} selectedId={selectedId} onSelect={onSelect} empty={t`No notes yet.`} />
          </Panel>
        ) : null}
      </div>
    </div>
  );
}

function Metric({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-2xl border border-border px-4 py-3">
      <p className="text-body-sm text-muted-foreground">{label}</p>
      <p className="text-body-lg font-medium tabular-nums">{value}</p>
      <p className="text-body-sm text-muted-foreground">{note}</p>
    </div>
  );
}

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border p-4">
      <h2 className="text-body font-medium">{title}</h2>
      <p className="mb-3 text-body-sm text-muted-foreground">{note}</p>
      <div className="grid gap-2">{children}</div>
    </section>
  );
}

function LeadRows({
  leads,
  selectedId,
  onSelect,
  empty,
  age,
}: {
  leads: CrmLead[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  empty: string;
  age?: boolean;
}) {
  if (leads.length === 0) return <p className="text-body-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-1">
      {leads.map((lead) => (
        <button
          key={lead.id}
          type="button"
          onClick={() => onSelect(lead.id)}
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-start",
            selectedId === lead.id && "bg-foreground/10",
          )}
        >
          <span className="min-w-0">
            <span className="block truncate text-body">{lead.company ? lead.company : lead.name}</span>
            <span className="block truncate text-body-sm text-muted-foreground">
              {STAGE_LABEL[lead.stage]}
              {lead.company ? ` · ${lead.name}` : ""}
            </span>
          </span>
          {age ? <span className="shrink-0 text-body-sm text-muted-foreground">{ageLabel(lead.updatedAt)}</span> : null}
        </button>
      ))}
    </div>
  );
}

function inPeriod(iso: string, period: Period, now = new Date()) {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return false;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === "today") return time >= start.getTime();
  if (period === "week") return time >= start.getTime() - 6 * 86_400_000;
  if (period === "month") return time >= start.getTime() - 29 * 86_400_000;
  if (period === "quarter") return time >= start.getTime() - 89 * 86_400_000;
  return new Date(time).getFullYear() === start.getFullYear();
}

function needsTouch(lead: CrmLead, now = Date.now()) {
  if (lead.stage !== "replied" && lead.stage !== "meeting" && lead.stage !== "outreach") return false;
  const time = Date.parse(lead.updatedAt);
  return !Number.isNaN(time) && now - time > 3 * 86_400_000;
}

function ageLabel(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (Number.isNaN(minutes)) return "";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}
