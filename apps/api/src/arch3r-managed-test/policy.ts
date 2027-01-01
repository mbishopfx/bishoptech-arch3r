/** Policy for a future trusted test service. This does not verify tokens or reserve credit. */
const TEST_EMAIL = "bishop@arch3raimarketingandmedia.com";
const TRIAL_MS = 14 * 24 * 60 * 60 * 1000;
const MODEL = "meta/muse-spark-1.3";

type VerifiedIdentity = { subject: string; email: string; emailVerified: boolean };
type Trial = { subject: string; startedAt: Date; availableMicros: bigint };

// Identity must come from server-side token verification, never client-supplied claims.
// Read and reserve the balance atomically in the trusted ledger before dispatch.
export function authorizeTestTrial(
  identity: VerifiedIdentity | null,
  trial: Trial | null,
  now: Date,
): boolean {
  const start = trial?.startedAt.getTime();
  const time = now.getTime();
  return Boolean(
    identity?.subject &&
      identity.emailVerified === true &&
      identity.email === TEST_EMAIL &&
      trial?.subject === identity.subject &&
      typeof trial.availableMicros === "bigint" &&
      trial.availableMicros > 0n &&
      start !== undefined &&
      Number.isFinite(start) &&
      Number.isFinite(time) &&
      time >= start &&
      time < start + TRIAL_MS,
  );
}

type Message = { role: "system" | "user" | "assistant"; content: string };
type Completion = { model: typeof MODEL; messages: Message[]; max_tokens: number };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function keysOnly(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

/** Strictly excludes tools, plugins, streaming, multimodal input and provider overrides. */
export function parseTestCompletion(value: unknown): Completion {
  if (
    !record(value) ||
    !keysOnly(value, ["model", "messages", "max_tokens"]) ||
    value.model !== MODEL ||
    !Number.isInteger(value.max_tokens) ||
    typeof value.max_tokens !== "number" ||
    value.max_tokens < 1 ||
    value.max_tokens > 4096 ||
    !Array.isArray(value.messages) ||
    value.messages.length < 1 ||
    value.messages.length > 64
  )
    throw new Error("Invalid test completion");
  let length = 0;
  const messages: Message[] = value.messages.map((message: unknown) => {
    if (
      !record(message) ||
      !keysOnly(message, ["role", "content"]) ||
      (message.role !== "system" && message.role !== "user" && message.role !== "assistant") ||
      typeof message.content !== "string"
    )
      throw new Error("Invalid test completion");
    length += message.content.length;
    if (length > 65_536) throw new Error("Invalid test completion");
    return { role: message.role, content: message.content };
  });
  return { model: MODEL, messages, max_tokens: value.max_tokens };
}
