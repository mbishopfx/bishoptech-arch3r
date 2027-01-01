import type { Api, AssistantMessage, Context, Model } from "@earendil-works/pi-ai";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai/utils/event-stream";

import {
  ARCH3R_TEST_COMPLETION_URL,
  ARCH3R_TEST_MAX_TOKENS,
  ARCH3R_TEST_MODEL_ID,
} from "../../../providers/model/arch3r/arch3r-test-config.js";

const MODEL = ARCH3R_TEST_MODEL_ID;
const ENDPOINT = ARCH3R_TEST_COMPLETION_URL;
type TextMessage = { role: "system" | "user" | "assistant"; content: string };

function messagesFor(context: Context): TextMessage[] {
  if (context.tools?.length) throw new Error("Tools are not supported");
  const messages: TextMessage[] = [];
  if (context.systemPrompt) messages.push({ role: "system", content: context.systemPrompt });
  for (const message of context.messages) {
    if (message.role !== "system" && message.role !== "user" && message.role !== "assistant")
      throw new Error("Tool results are not supported");
    if (
      message.role === "system" &&
      (message.toolsAdded?.length ||
        message.toolsRemoved?.length ||
        (message.sections && Object.keys(message.sections).length))
    )
      throw new Error("System tools and sections are not supported");
    const content =
      typeof message.content === "string"
        ? message.content
        : message.content
            .map((part) => {
              if (part.type !== "text")
                throw new Error("Only text content is supported; tools and images are unavailable");
              return part.text;
            })
            .join("");
    messages.push({ role: message.role, content });
  }
  if (
    !messages.length ||
    messages.length > 64 ||
    messages.reduce((n, m) => n + m.content.length, 0) > 65536
  )
    throw new Error("Text input exceeds managed test limits");
  return messages;
}

export function streamArch3rTest(
  model: Model<Api>,
  context: Context,
  options: {
    accessToken: string;
    publishableKey: string;
    fetcher: typeof fetch;
    signal?: AbortSignal;
    maxTokens?: number;
  },
) {
  const stream = createAssistantMessageEventStream();
  const output: AssistantMessage = {
    role: "assistant",
    content: [],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: "stop",
    timestamp: Date.now(),
  };
  void (async () => {
    try {
      if (!options.accessToken || /\s/.test(options.accessToken))
        throw new Error("User access token is required");
      if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(options.publishableKey))
        throw new Error("Test publishable key is required");
      if (model.id !== MODEL) throw new Error("Unsupported test model");
      const messages = messagesFor(context);
      const maxTokens = options.maxTokens ?? Math.min(model.maxTokens, ARCH3R_TEST_MAX_TOKENS);
      if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > ARCH3R_TEST_MAX_TOKENS)
        throw new Error("Invalid output limit");
      const body = JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens });
      if (new TextEncoder().encode(body).length > 100_000)
        throw new Error("Text input exceeds managed test request size");
      options.signal?.throwIfAborted();
      const response = await options
        .fetcher(ENDPOINT, {
          method: "POST",
          headers: {
            authorization: `Bearer ${options.accessToken}`,
            apikey: options.publishableKey,
            "content-type": "application/json",
            "x-request-id": crypto.randomUUID(),
          },
          body,
          signal: options.signal,
          cache: "no-store",
          redirect: "error",
        })
        .catch((error: unknown) => {
          if (options.signal?.aborted || (error instanceof Error && error.name === "AbortError"))
            throw error;
          throw new Error("Managed completion network failure");
        });
      if (!response.ok) throw new Error(`Managed completion failed (HTTP ${response.status})`);
      const result: unknown = await response.json();
      options.signal?.throwIfAborted();
      const value = result as {
        id?: unknown;
        model?: unknown;
        choices?: { message?: { role?: unknown; content?: unknown }; finish_reason?: unknown }[];
      } | null;
      const choice = value?.choices?.[0];
      if (
        value?.model !== MODEL ||
        typeof value.id !== "string" ||
        !value.id ||
        !Array.isArray(value.choices) ||
        value.choices.length !== 1 ||
        choice?.message?.role !== "assistant" ||
        typeof choice.message.content !== "string" ||
        (choice.finish_reason !== "stop" && choice.finish_reason !== "length")
      )
        throw new Error("Invalid managed completion response");
      output.responseId = value.id;
      output.stopReason = choice.finish_reason;
      stream.push({ type: "start", partial: output });
      const block = { type: "text" as const, text: "" };
      output.content.push(block);
      stream.push({ type: "text_start", contentIndex: 0, partial: output });
      block.text = choice.message.content;
      stream.push({ type: "text_delta", contentIndex: 0, delta: block.text, partial: output });
      stream.push({ type: "text_end", contentIndex: 0, content: block.text, partial: output });
      stream.push({ type: "done", reason: output.stopReason, message: output });
    } catch (error) {
      output.stopReason =
        options.signal?.aborted || (error instanceof Error && error.name === "AbortError")
          ? "aborted"
          : "error";
      output.errorMessage =
        output.stopReason === "aborted"
          ? "Request aborted"
          : error instanceof Error
            ? error.message
            : "Managed completion failed";
      stream.push({ type: "error", reason: output.stopReason, error: output });
    } finally {
      stream.end();
    }
  })();
  return stream;
}
