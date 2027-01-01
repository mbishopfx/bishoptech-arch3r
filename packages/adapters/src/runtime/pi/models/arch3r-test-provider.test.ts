import type { AssistantMessageEvent, Context, Model } from "@earendil-works/pi-ai";
import { describe, expect, it, vi } from "vitest";
import { streamArch3rTest } from "./arch3r-test-provider.js";

const model: Model<"openai-completions"> = {
  id: "qwen/qwen3.5-flash-02-23",
  name: "Test",
  api: "openai-completions",
  provider: "test",
  baseUrl: "",
  reasoning: false,
  input: ["text"],
  contextWindow: 65536,
  maxTokens: 512,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};
const context: Context = {
  systemPrompt: "Be helpful",
  messages: [{ role: "user", content: "hello", timestamp: 0 }],
};
const response = (finish_reason = "stop") =>
  Response.json({
    id: "generation",
    object: "chat.completion",
    model: model.id,
    choices: [{ index: 0, message: { role: "assistant", content: "Hello!" }, finish_reason }],
  });
async function consume(stream: ReturnType<typeof streamArch3rTest>) {
  const events: AssistantMessageEvent[] = [];
  for await (const event of stream) events.push(event);
  return { events, result: await stream.result() };
}

describe("ARCH3R test stream", () => {
  it("dispatches once and translates the managed response into Pi events", async () => {
    const fetcher = vi.fn(async () => response("length"));
    const stream = streamArch3rTest(model, context, {
      accessToken: "user.jwt.token",
      publishableKey: "sb_publishable_test",
      fetcher,
    });
    const { events, result } = await consume(stream);
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/functions\/v1\/managed-completion$/);
    expect(init.headers).toMatchObject({
      authorization: "Bearer user.jwt.token",
      apikey: "sb_publishable_test",
      "content-type": "application/json",
    });
    expect(init.headers["x-request-id"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(JSON.parse(init.body as string)).toEqual({
      model: model.id,
      messages: [
        { role: "system", content: "Be helpful" },
        { role: "user", content: "hello" },
      ],
      max_tokens: 512,
    });
    expect(events.map((e) => e.type)).toEqual([
      "start",
      "text_start",
      "text_delta",
      "text_end",
      "done",
    ]);
    expect(events.find((e) => e.type === "text_delta")).toMatchObject({
      delta: "Hello!",
      contentIndex: 0,
    });
    expect(result).toMatchObject({
      content: [{ type: "text", text: "Hello!" }],
      stopReason: "length",
      responseId: "generation",
      usage: { input: 0, output: 0, totalTokens: 0 },
    });
    expect(await stream.result()).toBe(result);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("rejects an invalid publishable key before dispatch", async () => {
    const fetcher = vi.fn(async () => response());
    const { result } = await consume(
      streamArch3rTest(model, context, { accessToken: "token", publishableKey: "", fetcher }),
    );
    expect(result.stopReason).toBe("error");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    { ...context, tools: [{ name: "x" }] },
    {
      messages: [
        {
          role: "user",
          content: [{ type: "image", data: "x", mimeType: "image/png" }],
          timestamp: 0,
        },
      ],
    },
    { messages: [{ role: "toolResult", content: [], timestamp: 0 }] },
    {
      messages: [
        {
          role: "assistant",
          content: [{ type: "toolCall", id: "a", name: "x", arguments: {} }],
          timestamp: 0,
        },
      ],
    },
    { messages: [{ role: "user", content: "x".repeat(65537), timestamp: 0 }] },
    { messages: Array.from({ length: 65 }, () => ({ role: "user", content: "x", timestamp: 0 })) },
  ])("rejects unsupported or unbounded context before dispatch", async (invalid) => {
    const fetcher = vi.fn(async () => response());
    const { result } = await consume(
      streamArch3rTest(model, invalid as Context, {
        accessToken: "token",
        publishableKey: "sb_publishable_test",
        fetcher,
      }),
    );
    expect(result.stopReason).toBe("error");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each(["http", "network", "invalid"])("reports %s failure without retry", async (failure) => {
    const fetcher = vi.fn(async () => {
      if (failure === "network") throw new Error("network failed");
      if (failure === "http") return new Response(null, { status: 503 });
      return Response.json({ choices: [] });
    });
    const { events, result } = await consume(
      streamArch3rTest(model, context, {
        accessToken: "token",
        publishableKey: "sb_publishable_test",
        fetcher,
      }),
    );
    expect(events.at(-1)?.type).toBe("error");
    expect(result.stopReason).toBe("error");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("propagates abort to transport and stream", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.signal).toBe(controller.signal);
      controller.abort();
      throw new DOMException("Aborted", "AbortError");
    });
    const { result } = await consume(
      streamArch3rTest(model, context, {
        accessToken: "token",
        publishableKey: "sb_publishable_test",
        fetcher,
        signal: controller.signal,
      }),
    );
    expect(result.stopReason).toBe("aborted");
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
