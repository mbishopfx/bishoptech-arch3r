import type { Actor, Bot } from "@rakazo/contracts";
import { CreateRoutineInput } from "@rakazo/contracts";
import type { GoalCapability } from "@rakazo/core";
import { planGoalBot } from "@rakazo/core";
import type { PrismaClient } from "@rakazo/db";
import { routineNextRunAt, routineRowData } from "../routines/routines.js";
import { savedTimeZone } from "./agent-import.js";

type GoalDb = Pick<PrismaClient, "connection" | "mcpServer" | "vaultCredential" | "routine" | "botMcpServer">;

/** Names of connected apps, connectors, and vault logins. No secret values. */
export async function goalCapabilities(
  prisma: GoalDb,
  actor: Pick<Actor, "userId" | "spaceId">,
): Promise<{ capabilities: GoalCapability[]; serverIds: string[] }> {
  const where = {
    userId: actor.userId,
    OR: [{ spaceId: actor.spaceId }, { spaceId: null }],
  };
  const [connections, servers, vault] = await Promise.all([
    prisma.connection.findMany({
      where: { ...where, status: "connected" },
      select: { connectorId: true, displayName: true, provider: true },
    }),
    prisma.mcpServer.findMany({
      where: { ...where, enabled: true },
      select: { id: true, name: true, slug: true },
    }),
    prisma.vaultCredential.findMany({
      where,
      select: { name: true, title: true },
    }),
  ]);
  const capabilities: GoalCapability[] = [
    ...connections.map((row) => ({
      kind: "app" as const,
      id: row.connectorId || row.provider,
      name: row.displayName || row.provider,
    })),
    ...servers.map((row) => ({
      kind: "connector" as const,
      id: row.slug || row.id,
      name: row.name,
    })),
    ...vault.map((row) => ({
      kind: "vault" as const,
      id: row.name,
      name: row.title || row.name,
    })),
  ];
  return { capabilities, serverIds: servers.map((row) => row.id) };
}

export async function createGoalBot(
  prisma: GoalDb,
  repos: {
    createBot: (
      actor: Actor,
      input: {
        name: string;
        description: string;
        instructions: string;
        notifyOnFinish: boolean;
      },
    ) => Promise<Bot>;
  },
  actor: Actor,
  goal: string,
) {
  const { capabilities, serverIds } = await goalCapabilities(prisma, actor);
  const plan = planGoalBot(goal, capabilities);
  const bot = await repos.createBot(actor, {
    name: plan.name,
    description: plan.description,
    instructions: plan.instructions,
    notifyOnFinish: true,
    });
  const timezone = await savedTimeZone(prisma as PrismaClient, actor);
  for (const routine of plan.routines) {
    const input = CreateRoutineInput.parse({
      botId: bot.id,
      name: routine.name,
      prompt: routine.prompt,
      crons: routine.crons,
      timezone,
      active: false,
      notify: true,
      inChat: true,
    });
    await prisma.routine.create({
      data: routineRowData(actor, input, routineNextRunAt(input)),
    });
  }
  if (serverIds.length > 0) {
    await prisma.botMcpServer.createMany({
      data: serverIds.map((serverId) => ({
        spaceId: actor.spaceId,
        botId: bot.id,
        serverId,
        userId: actor.userId,
        allowAllTools: true,
      })),
    });
  }
  return { bot, routineCount: plan.routines.length };
}
