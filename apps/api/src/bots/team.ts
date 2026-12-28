import { ORPCError } from "@orpc/server";
import type { Actor, Bot, Group } from "@rakazo/contracts";
import { CreateRoutineInput } from "@rakazo/contracts";
import { planTeam, TEAM_ROLES } from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import { createThreadMessage } from "@rakazo/db";
import { routineNextRunAt, routineRowData } from "../routines/routines.js";
import { savedTimeZone } from "./agent-import.js";
import { goalCapabilities } from "./goal-bot.js";

type TeamDb = PrismaClient;

type BotCreator = {
  createBot: (
    actor: Actor,
    input: {
      name: string;
      description: string;
      instructions: string;
      notifyOnFinish: boolean;
    },
  ) => Promise<Bot>;
};

type GroupApi = {
  createGroup: (actor: Actor, input: { name: string; botIds: string[] }) => Promise<Group>;
  getGroup: (actor: Actor, groupId: string) => Promise<Group>;
  updateGroup: (
    actor: Actor,
    input: { groupId: string; botIds: string[] },
  ) => Promise<{ group: Group }>;
  archiveGroup: (actor: Actor, groupId: string) => Promise<unknown>;
};

function knownRoles(roleIds: readonly string[]) {
  const unknown = roleIds.filter((id) => !TEAM_ROLES.some((role) => role.id === id));
  if (unknown.length > 0) {
    throw new ORPCError("BAD_REQUEST", { message: "Pick roles from the list." });
  }
  if (new Set(roleIds).size !== roleIds.length) {
    throw new ORPCError("BAD_REQUEST", { message: "Pick each role once." });
  }
}

export async function createTeam(
  prisma: TeamDb,
  repos: BotCreator,
  groups: GroupApi,
  actor: Actor,
  roleIds: string[],
) {
  knownRoles(roleIds);
  const { capabilities, serverIds } = await goalCapabilities(prisma, actor);
  const plan = planTeam(roleIds, capabilities);
  const bots: Bot[] = [];
  for (const role of plan.bots) {
    const bot = await repos.createBot(actor, {
      name: role.name,
      description: role.description,
      instructions: role.instructions,
      notifyOnFinish: true,
    });
    bots.push(bot);
  }
  if (serverIds.length > 0) {
    await prisma.botMcpServer.createMany({
      data: bots.flatMap((bot) =>
        serverIds.map((serverId) => ({
          spaceId: actor.spaceId,
          botId: bot.id,
          serverId,
          userId: actor.userId,
          allowAllTools: true,
        })),
      ),
    });
  }
  const group = await groups.createGroup(actor, {
    name: plan.name,
    botIds: bots.map((bot) => bot.id),
  });
  const lead = bots[0];
  if (lead) {
    const timezone = await savedTimeZone(prisma, actor);
    const input = CreateRoutineInput.parse({
      botId: lead.id,
      name: plan.nightly.name,
      prompt: plan.nightly.prompt,
      crons: plan.nightly.crons,
      timezone,
      active: true,
      notify: true,
      inChat: true,
    });
    await prisma.routine.create({
      data: routineRowData(actor, input, routineNextRunAt(input)),
    });
  }
  const gaps = plan.bots
    .filter((role) => role.missing.length > 0)
    .map((role) => ({ role: role.name, missing: role.missing }));
  const lines = [
    "The team is in this chat.",
    gaps.length === 0
      ? "Every role has the apps it asked for."
      : gaps
          .map(
            (gap) =>
              `${gap.role} still needs ${gap.missing.join(", ")}. Connect that in Settings, then tell the team.`,
          )
          .join("\n"),
    "Mark a reply with 👍 when it is useful and 👎 when it is not.",
    "Each night the lead reads those marks and updates memory so the team stays aligned.",
    "Fire or Promote is in the group settings.",
  ];
  if (group.threadId) {
    await createThreadMessage(prisma, {
      threadId: group.threadId,
      role: "system",
      authorUserId: actor.userId,
      blocks: [{ kind: "text", text: lines.join("\n\n") }],
    });
  }
  return { group, gaps };
}

export async function changeTeamMember(
  prisma: TeamDb,
  groups: GroupApi,
  actor: Actor,
  input: { groupId: string; botId: string; action: "fire" | "promote" },
) {
  const group = await groups.getGroup(actor, input.groupId);
  if (!group.members.some((member) => member.botId === input.botId)) {
    throw new ORPCError("NOT_FOUND", { message: "That bot is not in this team." });
  }
  const bot = await prisma.bot.findFirst({
    where: { id: input.botId, spaceId: actor.spaceId, userId: actor.userId },
    select: { id: true, instructions: true },
  });
  if (!bot || !(bot.instructions ?? "").includes("Team role:")) {
    throw new ORPCError("BAD_REQUEST", { message: "That bot was not created as part of a team." });
  }
  if (input.action === "promote") {
    if (!bot.instructions.includes("Team lead: yes")) {
      await prisma.bot.update({
        where: { id: bot.id },
        data: {
          instructions: `${bot.instructions}\n\nTeam lead: yes\nBreak ties and keep the team on the goal.`,
        },
      });
    }
    return { archiveBotId: null as string | null, archivedGroup: false };
  }
  const remaining = group.members.map((member) => member.botId).filter((id) => id !== bot.id);
  const archivedGroup = remaining.length < 2;
  if (archivedGroup) await groups.archiveGroup(actor, group.id);
  else await groups.updateGroup(actor, { groupId: group.id, botIds: remaining });
  return { archiveBotId: bot.id, archivedGroup };
}
