import { rpc } from "../query/rpc";

export const CLOUD_APP_ORIGIN = "https://bot.arch3rai.com";

type HandoffBot = {
  id: string;
  name: string;
  description?: string | null;
  instructions?: string | null;
};

function activityFrom(snapshot: unknown) {
  const messages = (snapshot as { messages?: Array<{ text?: string; content?: string }> } | null)?.messages;
  if (!Array.isArray(messages)) return "Continue this bot on the cloud.";
  const lines = messages
    .map((message) => message.text || message.content || "")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-8);
  if (lines.length === 0) return "Continue this bot on the cloud.";
  return `Handoff from the desktop app.\n\n${lines.join("\n\n")}`.slice(0, 8000);
}

/** Create the cloud copy when it is missing, then send the current thread. */
export async function handoffBotToCloud(bot: HandoffBot) {
  if (window.location.origin === CLOUD_APP_ORIGIN) {
    return "This bot is already on the cloud.";
  }
  const email = window.prompt("Cloud account email", window.localStorage.getItem("arch3r.cloud.email") ?? "") ?? "";
  if (!email.trim()) return "Handoff cancelled.";
  const password = window.prompt("Cloud account password") ?? "";
  if (!password) return "Handoff cancelled.";
  window.localStorage.setItem("arch3r.cloud.email", email.trim());
  let activity = "Continue this bot on the cloud.";
  try {
    activity = activityFrom(await rpc.threads.get({ botId: bot.id }));
  } catch {
    activity = "Continue this bot on the cloud.";
  }
  const response = await fetch(`${CLOUD_APP_ORIGIN}/api/cloud/handoff`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: email.trim(),
      password,
      name: bot.name,
      description: bot.description ?? "",
      instructions: bot.instructions ?? "",
      spawnKey: `desktop-${bot.id}`.slice(0, 120),
      activity,
    }),
  });
  if (!response.ok) {
    const failed = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(failed?.error || "Could not hand this bot to the cloud.");
  }
  return "Handed to the cloud. The same bot is there, and this thread was sent to it.";
}
