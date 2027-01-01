import { Trans, useLingui } from "@lingui/react/macro";
import type { CrmLead, CrmStage } from "@rakazo/contracts";
import { CRM_STAGES } from "@rakazo/contracts";
import { Button, cn } from "@rakazo/ui-web";
import { useState } from "react";

const STAGE_LABEL: Record<CrmStage, string> = {
  new: "New",
  qualified: "Qualified",
  outreach: "Outreach",
  replied: "Replied",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

type View = "command" | "playground" | "pipeline" | "leads" | "outbound" | "inbox";

type Play = {
  lead: CrmLead;
  score: number;
  why: string;
  play: string;
  prompt: string;
};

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
  const [view, setView] = useState<View>("command");
  const [goal, setGoal] = useState("");
  const [goals, setGoals] = useState<string[]>([]);
  const plays = rankPlays(leads);
  const replied = leads.filter((lead) => lead.stage === "replied").length;
  const meetings = leads.filter((lead) => lead.stage === "meeting").length;
  const nav: Array<[View, string]> = [
    ["command", "Command"],
    ["playground", "Playground"],
    ["pipeline", "Pipeline"],
    ["leads", "Leads"],
    ["outbound", "Outbound"],
    ["inbox", "Inbox"],
  ];

  return (
    <div className="flex min-h-0 flex-1">
      <nav className="flex w-40 shrink-0 flex-col gap-1 border-e border-border p-3">
        <p className="px-2 pb-2 text-body-sm text-muted-foreground">
          <Trans>CRM</Trans>
        </p>
        {nav.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={cn(
              "rounded-lg px-2 py-1.5 text-start text-body-sm",
              view === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
            {id === "inbox" && replied > 0 ? ` ${replied}` : ""}
          </button>
        ))}
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-5 py-4">
        {view === "command" ? (
          <CommandView
            leads={leads}
            plays={plays}
            replied={replied}
            meetings={meetings}
            pending={pending}
            selectedId={selectedId}
            onSelect={onSelect}
            onAsk={onAsk}
            goal={goal}
            setGoal={setGoal}
          />
        ) : null}
        {view === "playground" ? (
          <Playground
            goals={goals}
            plays={plays}
            pending={pending}
            onAdd={(text) => setGoals([text, ...goals])}
            onAsk={onAsk}
          />
        ) : null}
        {view === "pipeline" ? (
          <Pipeline leads={leads} selectedId={selectedId} onSelect={onSelect} onStage={onStage} />
        ) : null}
        {view === "leads" ? (
          <LeadTable leads={leads} selectedId={selectedId} onSelect={onSelect} />
        ) : null}
        {view === "outbound" ? <Outbound leads={leads} /> : null}
        {view === "inbox" ? (
          <Inbox leads={leads.filter((lead) => lead.stage === "replied")} pending={pending} onSelect={onSelect} onAsk={onAsk} />
        ) : null}
        {view === "command" && plays.length === 0 ? null : null}
      </div>
    </div>
  );
}

function CommandView({
  leads,
  plays,
  replied,
  meetings,
  pending,
  selectedId,
  onSelect,
  onAsk,
  goal,
  setGoal,
}: {
  leads: CrmLead[];
  plays: Play[];
  replied: number;
  meetings: number;
  pending: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAsk: (text: string) => void;
  goal: string;
  setGoal: (value: string) => void;
}) {
  const { t } = useLingui();
  const groups = groupPlays(plays);
  const tiles = [
    { label: "Replies", value: replied },
    { label: "Meetings", value: meetings },
    { label: "First notes", value: leads.filter((lead) => (lead.stage === "new" && lead.email) || lead.stage === "qualified").length },
    { label: "Need email", value: leads.filter((lead) => lead.stage === "new" && !lead.email).length },
    { label: "Checking", value: leads.filter((lead) => lead.stage === "outreach").length },
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="grid grid-cols-5 gap-2">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-border px-3 py-2">
            <p className="text-body-lg font-medium tabular-nums">{tile.value}</p>
            <p className="text-body-sm text-muted-foreground">{tile.label}</p>
          </div>
        ))}
      </div>
      {groups.length === 0 ? (
        <p className="text-body text-muted-foreground">
          <Trans>No plays yet. Import leads or move someone out of won and lost.</Trans>
        </p>
      ) : (
        <div
          className="grid min-h-0 flex-1 gap-3"
          style={{ gridTemplateColumns: `repeat(${Math.min(groups.length, 3)}, minmax(0, 1fr))` }}
        >
          {groups.map((group) => (
            <section key={group.play} className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border">
              <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-body font-medium">
                    {group.play}
                    <span className="ms-2 text-muted-foreground">{group.plays.length}</span>
                  </p>
                  <p className="truncate text-body-sm text-muted-foreground">{group.why}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => onAsk(group.plays[0]?.prompt ?? "")}
                >
                  <Trans>Hand group</Trans>
                </Button>
              </header>
              <div className={cn("min-h-0 flex-1 overflow-auto", groups.length === 1 && "grid grid-cols-3 content-start")}>
                {group.plays.map((play) => (
                  <button
                    key={play.lead.id}
                    type="button"
                    onClick={() => onSelect(play.lead.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 border-b border-border/70 px-3 py-2 text-start",
                      selectedId === play.lead.id && "bg-foreground/10",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body">{play.lead.name}</span>
                      {play.lead.company ? (
                        <span className="block truncate text-body-sm text-muted-foreground">{play.lead.company}</span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground">{play.score}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const text = goal.trim();
          if (!text) return;
          const names = plays.slice(0, 5).map((play) => play.lead.name).join(", ");
          onAsk(
            `${text} Use the CRM. Start with: ${names || "the current pipeline"}. Report sends, replies, and opt-outs with the CRM tools. Do not send from arch3raimarketingandmedia.com. Do not invent contact details.`,
          );
          setGoal("");
        }}
      >
        <input
          id="crm-goal"
          value={goal}
          onChange={(event) => setGoal(event.target.value)}
          placeholder={t`Goal for the agents`}
          className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-transparent px-3 text-body outline-none focus:border-foreground/30"
        />
        <Button type="submit" disabled={pending || !goal.trim()}>
          {pending ? <Trans>Starting…</Trans> : <Trans>Start</Trans>}
        </Button>
      </form>
    </div>
  );
}

function Playground({
  goals,
  plays,
  pending,
  onAdd,
  onAsk,
}: {
  goals: string[];
  plays: Play[];
  pending: boolean;
  onAdd: (goal: string) => void;
  onAsk: (text: string) => void;
}) {
  const { t } = useLingui();
  const [draft, setDraft] = useState("");
  return (
    <div className="grid gap-4">
      <h1 className="text-body-lg font-medium">
        <Trans>Playground</Trans>
      </h1>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const text = draft.trim();
          if (!text) return;
          onAdd(text);
          setDraft("");
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t`Add a goal`}
          className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-transparent px-3 text-body outline-none"
        />
        <Button type="submit" disabled={!draft.trim()}>
          <Trans>Add</Trans>
        </Button>
      </form>
      {goals.length === 0 ? (
        <p className="text-body text-muted-foreground">
          <Trans>No goals yet. Add one, then hand it to the agents with the leads already ranked.</Trans>
        </p>
      ) : (
        goals.map((goal) => (
          <article key={goal} className="grid gap-2 rounded-2xl border border-border p-4">
            <p className="text-body font-medium">{goal}</p>
            <p className="text-body-sm text-muted-foreground">
              <Trans>Agents idle until you hand them this goal.</Trans>
              {plays[0] ? ` First lead: ${plays[0].lead.name}.` : ""}
            </p>
            <div>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() =>
                  onAsk(
                    `${goal} Work the CRM plays in order. First: ${plays[0]?.lead.name ?? "the pipeline"}. Draft, do not send, and record the result in the CRM.`,
                  )
                }
              >
                <Trans>Hand to ARCH3R</Trans>
              </Button>
            </div>
          </article>
        ))
      )}
    </div>
  );
}

function Pipeline({
  leads,
  selectedId,
  onSelect,
  onStage,
}: {
  leads: CrmLead[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onStage: (id: string, stage: CrmStage) => void;
}) {
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {CRM_STAGES.map((stage, index) => {
        const next = CRM_STAGES[index + 1];
        return (
          <section key={stage} className="w-56 shrink-0">
            <h2 className="mb-2 text-body-sm text-muted-foreground">
              {STAGE_LABEL[stage]} {leads.filter((lead) => lead.stage === stage).length}
            </h2>
            <div className="grid gap-2">
              {leads
                .filter((lead) => lead.stage === stage)
                .map((lead) => (
                  <article
                    key={lead.id}
                    className={cn(
                      "rounded-xl border p-3",
                      selectedId === lead.id ? "border-foreground" : "border-border",
                    )}
                  >
                    <button type="button" className="text-start" onClick={() => onSelect(lead.id)}>
                      <p className="text-body font-medium">{lead.name}</p>
                      <p className="text-body-sm text-muted-foreground">{lead.company}</p>
                    </button>
                    {next ? (
                      <button
                        type="button"
                        className="mt-2 text-body-sm text-muted-foreground hover:text-foreground"
                        onClick={() => onStage(lead.id, next)}
                      >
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
  );
}

function LeadTable({
  leads,
  selectedId,
  onSelect,
}: {
  leads: CrmLead[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="grid gap-2">
      <h1 className="text-body-lg font-medium">
        <Trans>Leads</Trans>
      </h1>
      {leads.map((lead) => {
        const play = scoreLead(lead);
        return (
          <button
            key={lead.id}
            type="button"
            onClick={() => onSelect(lead.id)}
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-start",
              selectedId === lead.id ? "border-foreground" : "border-border",
            )}
          >
            <span>
              <span className="block text-body font-medium">{lead.name}</span>
              <span className="text-body-sm text-muted-foreground">
                {[lead.company, play?.why].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="text-body-sm text-muted-foreground">
              {play ? play.score : "—"} · {STAGE_LABEL[lead.stage]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Outbound({ leads }: { leads: CrmLead[] }) {
  const sent = leads.filter((lead) => lead.stage === "outreach" || lead.stage === "replied" || lead.stage === "meeting").length;
  return (
    <div className="grid gap-4">
      <h1 className="text-body-lg font-medium">
        <Trans>Outbound</Trans>
      </h1>
      <p className="text-body text-muted-foreground">
        <Trans>
          Mail only goes from arch3rtech.com, arch3rtechnologies.com, and arch3rtechnology.com. The main domain stays blocked.
        </Trans>
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        <Stat label="In outreach" value={String(sent)} />
        <Stat label="Replied" value={String(leads.filter((lead) => lead.stage === "replied").length)} />
        <Stat label="Meetings" value={String(leads.filter((lead) => lead.stage === "meeting").length)} />
      </div>
      <p className="text-body-sm text-muted-foreground">
        <Trans>Sends, opens, and bounces show here after an agent reports them. None are recorded yet if this list only has stages.</Trans>
      </p>
    </div>
  );
}

function Inbox({
  leads,
  pending,
  onSelect,
  onAsk,
}: {
  leads: CrmLead[];
  pending: boolean;
  onSelect: (id: string) => void;
  onAsk: (text: string) => void;
}) {
  return (
    <div className="grid gap-3">
      <h1 className="text-body-lg font-medium">
        <Trans>Inbox</Trans>
      </h1>
      {leads.length === 0 ? (
        <p className="text-body text-muted-foreground">
          <Trans>No replies yet. When a lead is marked Replied, it waits here.</Trans>
        </p>
      ) : (
        leads.map((lead) => (
          <article key={lead.id} className="grid gap-2 rounded-2xl border border-border p-4">
            <button type="button" className="text-start" onClick={() => onSelect(lead.id)}>
              <p className="text-body font-medium">{lead.name}</p>
              <p className="text-body-sm text-muted-foreground">{lead.company}</p>
            </button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() =>
                onAsk(
                  `Lead ${lead.id}, ${lead.name}. They replied. Draft the next email. Do not send it. If they opted out, suppress them.`,
                )
              }
            >
              <Trans>Draft the reply</Trans>
            </Button>
          </article>
        ))
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <p className="text-body-sm text-muted-foreground">{label}</p>
      <p className="text-body-lg font-medium">{value}</p>
    </div>
  );
}

function groupPlays(plays: Play[]) {
  const order = ["Answer the reply", "Prep the meeting", "Draft the first note", "Find a way to reach them", "Check for a reply"];
  const buckets = new Map<string, Play[]>();
  for (const play of plays) {
    const list = buckets.get(play.play) ?? [];
    list.push(play);
    buckets.set(play.play, list);
  }
  const why: Record<string, string> = {
    "Answer the reply": "They already wrote back.",
    "Prep the meeting": "A meeting is the current stage.",
    "Draft the first note": "Email is on file. Not contacted yet.",
    "Find a way to reach them": "No email on file.",
    "Check for a reply": "Already in outreach.",
  };
  return [...buckets.entries()]
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([play, items]) => ({ play, plays: items, why: why[play] ?? "" }));
}

function rankPlays(leads: CrmLead[]) {
  return leads
    .map(scoreLead)
    .filter((play): play is Play => play !== null)
    .sort((a, b) => b.score - a.score);
}

function scoreLead(lead: CrmLead): Play | null {
  if (lead.stage === "won" || lead.stage === "lost") return null;
  const company = lead.company ? `${lead.company}` : "No company yet";
  const reach = lead.email ? "email on file" : "no email yet";
  if (lead.stage === "replied") {
    return {
      lead,
      score: 90,
      why: `${company}. Stage is Replied, and ${reach}.`,
      play: "Answer the reply",
      prompt: `Lead ${lead.id}. They replied. Draft the next message. Do not send it.`,
    };
  }
  if (lead.stage === "meeting") {
    return {
      lead,
      score: 80,
      why: `${company}. A meeting is the current stage.`,
      play: "Prep the meeting",
      prompt: `Lead ${lead.id}. Prepare the meeting briefing from the CRM record. Do not invent facts.`,
    };
  }
  if (lead.stage === "qualified" || (lead.stage === "new" && lead.email)) {
    return {
      lead,
      score: lead.stage === "qualified" ? 70 : 60,
      why: `${company}. ${reach}. Not contacted yet.`,
      play: "Draft the first note",
      prompt: `Lead ${lead.id}. Draft a first email from a lookalike domain. Do not send it.`,
    };
  }
  if (lead.stage === "new") {
    return {
      lead,
      score: 40,
      why: `${company}. ${reach}.`,
      play: "Find a way to reach them",
      prompt: `Lead ${lead.id}. Find a current email and save it. Do not invent one.`,
    };
  }
  return {
    lead,
    score: 50,
    why: `${company}. Already in outreach. ${reach}.`,
    play: "Check for a reply",
    prompt: `Lead ${lead.id}. Check whether they answered. Update the stage. Suppress them if they opted out.`,
  };
}
