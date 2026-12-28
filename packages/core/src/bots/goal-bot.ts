/** A connected app, connector, or vault login the goal bot may use. Names only. */
export type GoalCapability = {
  kind: "app" | "connector" | "vault";
  /** Stable id, such as a connector slug or vault name. */
  id: string;
  name: string;
};

export type GoalRoutinePlan = {
  name: string;
  prompt: string;
  crons: string[];
};

export type GoalBotPlan = {
  name: string;
  description: string;
  instructions: string;
  routines: GoalRoutinePlan[];
};

const WEEKDAY_MORNING = "0 9 * * 1-5";
const WEEKDAY_AFTERNOON = "0 14 * * 1-5";
const MONDAY = "0 10 * * 1";

const RULES = [
  "Do the next reversible step toward the goal.",
  "Draft, file, and prepare. Do not send, publish, or spend money unless a saved memory rule allows that exact action.",
  "Ask once, and only when a missing fact would reach the wrong person.",
  "Stop for a new price, a new audience, or a claim you have not checked.",
  "Do not invent numbers, quotes, or contacts.",
  "Use a vault login only by the name listed below. Never print a secret.",
].join("\n");

function textOf(capability: GoalCapability): string {
  return `${capability.kind} ${capability.id} ${capability.name}`.toLowerCase();
}

function matching(capabilities: readonly GoalCapability[], pattern: RegExp): GoalCapability[] {
  return capabilities.filter((capability) => pattern.test(textOf(capability)));
}

function titleFrom(goal: string): string {
  const words = goal
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  const titled = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  const name = titled.slice(0, 40).trim();
  return name.length > 0 ? name : "Goal bot";
}

function named(capabilities: readonly GoalCapability[]): string {
  if (capabilities.length === 0) return "nothing connected yet";
  return capabilities.map((capability) => capability.name).join(", ");
}

/**
 * Turn a short goal and the account's connected tools into a bot with at least three routines.
 * The routines prepare work. They do not send.
 */
export function planGoalBot(goal: string, capabilities: readonly GoalCapability[]): GoalBotPlan {
  const cleaned = goal.trim().replace(/\s+/g, " ");
  const mail = matching(capabilities, /gmail|inbox|e-?mail/);
  const sheets = matching(capabilities, /sheet|spreadsheet|lead/);
  const social = matching(capabilities, /instagram|linkedin|twitter|facebook|social|\bx\b/);
  const calendar = matching(capabilities, /calendar/);
  const drive = matching(capabilities, /drive|docs|document/);
  const candidates: GoalRoutinePlan[] = [];
  if (mail.length > 0) {
    candidates.push({
      name: "Draft outreach",
      prompt: `Using ${named(mail)}, draft the next outreach for this goal: ${cleaned}. Save the drafts. Do not send them.`,
      crons: [WEEKDAY_MORNING],
    });
  }
  if (sheets.length > 0) {
    candidates.push({
      name: "Pick the next leads",
      prompt: `Read ${named(sheets)} and list the next people to contact for this goal: ${cleaned}. Do not add rows you did not read.`,
      crons: [WEEKDAY_MORNING],
    });
  }
  if (social.length > 0) {
    candidates.push({
      name: "Draft the social step",
      prompt: `Use the saved logins named ${named(social)} only for those accounts. Draft the next post or reply for this goal: ${cleaned}. Do not publish it.`,
      crons: [WEEKDAY_AFTERNOON],
    });
  }
  if (calendar.length > 0) {
    candidates.push({
      name: "Check the calendar",
      prompt: `Look at ${named(calendar)} before proposing a time for this goal: ${cleaned}. Do not send an invite.`,
      crons: [WEEKDAY_MORNING],
    });
  }
  if (drive.length > 0) {
    candidates.push({
      name: "Update the working notes",
      prompt: `File today's progress for this goal in ${named(drive)}: ${cleaned}. Do not share the file with anyone new.`,
      crons: [WEEKDAY_AFTERNOON],
    });
  }
  candidates.push(
    {
      name: "Next step",
      prompt: `Look at what is connected and do the next reversible step for this goal: ${cleaned}. Report what you prepared.`,
      crons: [WEEKDAY_MORNING],
    },
    {
      name: "Prepare the follow-up",
      prompt: `Prepare the next follow-up for this goal: ${cleaned}. Leave it as a draft. Do not send it.`,
      crons: [WEEKDAY_AFTERNOON],
    },
    {
      name: "Weekly progress",
      prompt: `Write what moved, what is blocked, and what to edit for this goal: ${cleaned}.`,
      crons: [MONDAY],
    },
  );
  const routines: GoalRoutinePlan[] = [];
  const seen = new Set<string>();
  for (const routine of candidates) {
    if (seen.has(routine.name)) continue;
    seen.add(routine.name);
    routines.push(routine);
    if (routines.length === 3) break;
  }
  const connected =
    capabilities.length === 0
      ? "Nothing is connected yet. Say which app would help, once."
      : [
          "Connected tools:",
          ...capabilities.map((capability) => `- ${capability.kind}: ${capability.name}`),
        ].join("\n");
  return {
    name: titleFrom(cleaned),
    description: cleaned.slice(0, 160),
    instructions: [`Goal: ${cleaned}`, "", connected, "", RULES].join("\n"),
    routines,
  };
}
