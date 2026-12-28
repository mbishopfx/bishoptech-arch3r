import type { GoalCapability } from "./goal-bot.js";

export type TeamNeed = {
  label: string;
  pattern: RegExp;
};

export type TeamRole = {
  id: string;
  title: string;
  mandate: string;
  needs: readonly TeamNeed[];
};

/** Roles a person can put on a team. Titles stay short so the group name fits. */
export const TEAM_ROLES: readonly TeamRole[] = [
  {
    id: "ceo",
    title: "CEO",
    mandate: "Keep the team on one goal and say what to do next.",
    needs: [{ label: "Calendar", pattern: /calendar/ }],
  },
  {
    id: "coo",
    title: "COO",
    mandate: "Turn the goal into a daily order of work.",
    needs: [{ label: "Calendar", pattern: /calendar/ }],
  },
  {
    id: "cfo",
    title: "CFO",
    mandate: "Watch money, margins, and what a step would cost. Do not spend.",
    needs: [{ label: "Sheets", pattern: /sheet|spreadsheet/ }],
  },
  {
    id: "designer",
    title: "Designer",
    mandate: "Shape the look and the flow. Describe the change before anyone builds it.",
    needs: [{ label: "Drive", pattern: /drive|figma|design/ }],
  },
  {
    id: "engineer",
    title: "Engineer",
    mandate: "Build the smallest change that proves the goal, then check it.",
    needs: [{ label: "GitHub", pattern: /github|git/ }],
  },
  {
    id: "marketer",
    title: "Marketer",
    mandate: "Draft the next message for the audience already named. Do not publish it.",
    needs: [{ label: "Gmail", pattern: /gmail|inbox|e-?mail/ }],
  },
  {
    id: "researcher",
    title: "Researcher",
    mandate: "Find the facts the team is missing and cite where they came from.",
    needs: [{ label: "Drive", pattern: /drive|docs|document/ }],
  },
  {
    id: "sales",
    title: "Sales",
    mandate: "Pick the next people to contact and draft the note. Do not send it.",
    needs: [
      { label: "Gmail", pattern: /gmail|inbox|e-?mail/ },
      { label: "Sheets", pattern: /sheet|spreadsheet|lead/ },
    ],
  },
  {
    id: "support",
    title: "Support",
    mandate: "Draft replies to people who are waiting. Do not send them.",
    needs: [{ label: "Gmail", pattern: /gmail|inbox|e-?mail/ }],
  },
  {
    id: "recruiter",
    title: "Recruiter",
    mandate: "Draft outreach to candidates already in the notes. Do not contact them.",
    needs: [{ label: "Gmail", pattern: /gmail|inbox|e-?mail/ }],
  },
  {
    id: "writer",
    title: "Writer",
    mandate: "Draft the next page or post in the team's voice. Do not publish it.",
    needs: [{ label: "Drive", pattern: /drive|docs|document/ }],
  },
  {
    id: "analyst",
    title: "Analyst",
    mandate: "Read the numbers that are already there. Do not invent a figure.",
    needs: [{ label: "Sheets", pattern: /sheet|spreadsheet/ }],
  },
  {
    id: "operator",
    title: "Operator",
    mandate: "Keep the handoff moving between the other roles.",
    needs: [{ label: "Slack", pattern: /slack/ }],
  },
  {
    id: "counsel",
    title: "Counsel",
    mandate: "Flag risk in a draft for a human to review. Do not give legal advice.",
    needs: [{ label: "Drive", pattern: /drive|docs|document/ }],
  },
  {
    id: "product",
    title: "Product",
    mandate: "Say what the smallest useful version is, and what to leave out.",
    needs: [{ label: "Calendar", pattern: /calendar/ }],
  },
  {
    id: "success",
    title: "Success",
    mandate: "Draft the next check-in for people already in the notes. Do not send it.",
    needs: [{ label: "Gmail", pattern: /gmail|inbox|e-?mail/ }],
  },
  {
    id: "producer",
    title: "Producer",
    mandate: "Keep the content calendar honest. Draft the next piece. Do not publish it.",
    needs: [{ label: "Calendar", pattern: /calendar/ }],
  },
  {
    id: "bookkeeper",
    title: "Bookkeeper",
    mandate: "List what was spent and what is still open. Do not pay anything.",
    needs: [{ label: "Sheets", pattern: /sheet|spreadsheet/ }],
  },
];

export type TeamBotPlan = {
  roleId: string;
  name: string;
  description: string;
  instructions: string;
  missing: string[];
};

export type TeamPlan = {
  name: string;
  bots: TeamBotPlan[];
  nightly: { name: string; prompt: string; crons: string[] };
};

const NIGHTLY = "0 2 * * *";

function connected(capabilities: readonly GoalCapability[], pattern: RegExp): boolean {
  return capabilities.some((item) => pattern.test(`${item.kind} ${item.id} ${item.name}`.toLowerCase()));
}

function instructionsFor(
  role: TeamRole,
  capabilities: readonly GoalCapability[],
  missing: readonly string[],
): string {
  const tools =
    capabilities.length === 0
      ? "Nothing is connected yet."
      : capabilities.map((item) => `${item.kind}: ${item.name}`).join("\n");
  const gap =
    missing.length === 0
      ? "Every app this role asked for is connected."
      : `Still needed: ${missing.join(", ")}. Ask once to connect each, then wait.`;
  return [
    `Team role: ${role.title}`,
    role.mandate,
    "",
    "Connected tools:",
    tools,
    "",
    gap,
    "",
    "A 👍 on your reply means keep that behavior. A 👎 means it was bad or not useful.",
    "Do not send, publish, or spend unless a saved memory rule allows that exact action.",
    "Do not invent numbers, quotes, or contacts.",
    "Use a vault login only by the name listed above. Never print a secret.",
  ].join("\n");
}

/** Build one bot per selected role, plus the nightly alignment job for the lead. */
export function planTeam(roleIds: readonly string[], capabilities: readonly GoalCapability[]): TeamPlan {
  const chosen = roleIds.map((id) => {
    const role = TEAM_ROLES.find((item) => item.id === id);
    if (!role) throw new Error(`Unknown team role: ${id}`);
    return role;
  });
  const bots = chosen.map((role) => {
    const missing = role.needs
      .filter((need) => !connected(capabilities, need.pattern))
      .map((need) => need.label);
    return {
      roleId: role.id,
      name: role.title,
      description: role.mandate.slice(0, 160),
      instructions: instructionsFor(role, capabilities, missing),
      missing,
    };
  });
  const titles = chosen.map((role) => role.title);
  const name = `${titles.slice(0, 3).join(", ")} team`.slice(0, 80);
  const lead = titles[0] ?? "Lead";
  return {
    name,
    bots,
    nightly: {
      name: "Nightly alignment",
      crons: [NIGHTLY],
      prompt: [
        `You are ${lead} for this team.`,
        "Read 👍 and 👎 on replies since the last night.",
        "A 👍 means that output was good. A 👎 means it was bad or not useful.",
        "Use save_memory under the heading Alignment. Keep what was praised and drop what was marked down.",
        "Write a short recap in this chat.",
        "Do not send, publish, or spend.",
      ].join(" "),
    },
  };
}
