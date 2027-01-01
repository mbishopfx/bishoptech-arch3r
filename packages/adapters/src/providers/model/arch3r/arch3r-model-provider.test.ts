import { describe, expect, it, vi } from "vitest";
import { listPiCatalog } from "../../../runtime/pi/models/pi-models.js";
import { piBuiltinModels } from "../../../runtime/pi/models/pi-builtin-models.js";
import {
  ARCH3R_MODEL_PROVIDER_ID,
  ARCH3R_TEST_COMPLETION_URL,
  ARCH3R_TEST_MODEL_ID,
} from "./arch3r-model-provider.js";

describe("ARCH3R catalog provider", () => {
  it("registers ARCH3R in the bundled catalog with the hosted test model", () => {
    const catalog = listPiCatalog().filter((entry) => entry.provider === ARCH3R_MODEL_PROVIDER_ID);
    const ids = catalog.map((entry) => entry.id);
    expect(ids).toEqual(expect.arrayContaining([ARCH3R_TEST_MODEL_ID, "anthropic/claude-sonnet-5.6", "openai/gpt-4o-mini"]));
    expect(catalog.length).toBeGreaterThan(50);
    expect(new Set(ids.map((id) => id.split("/")[0])).size).toBeGreaterThan(10);
    expect(catalog[0]?.providerName).toBe("ARCH3R");
    expect(catalog[0]?.auth).toBe("api-key");
    expect(catalog[0]?.catalogProbe).toBe(true);
    expect(piBuiltinModels().getModel(ARCH3R_MODEL_PROVIDER_ID, ARCH3R_TEST_MODEL_ID)?.id).toBe(
      ARCH3R_TEST_MODEL_ID,
    );
  });

  it("rewrites completion requests to the hosted proxy", async () => {
    const fetcher = vi.fn(async () => new Response("data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } }));
    const models = piBuiltinModels();
    const model = models.getModel(ARCH3R_MODEL_PROVIDER_ID, ARCH3R_TEST_MODEL_ID)!;
    const stream = models.streamSimple(
      model,
      { messages: [{ role: "user", content: "hello", timestamp: 0 }] },
      { apiKey: "user.jwt.token", fetch: fetcher },
    );
    await stream.result().catch(() => undefined);
    expect(fetcher).toHaveBeenCalled();
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ARCH3R_TEST_COMPLETION_URL);
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer user.jwt.token");
    expect(new Headers(init.headers).get("apikey")).toBeTruthy();
  });

  it("keeps authorization when the runtime passes a Request", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      expect(headers.get("authorization")).toBe("Bearer user.jwt.token");
      expect(headers.get("apikey")).toBeTruthy();
      return new Response("data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
    });
    const models = piBuiltinModels();
    const model = models.getModel(ARCH3R_MODEL_PROVIDER_ID, ARCH3R_TEST_MODEL_ID)!;
    const inner = vi.fn<typeof fetch>(async () => {
      return fetcher(
        new Request("https://fqlevtibcjkflvcczcce.supabase.co/functions/v1/chat/completions", {
          method: "POST",
          headers: { authorization: "Bearer user.jwt.token" },
        }),
      );
    });
    const stream = models.streamSimple(
      model,
      { messages: [{ role: "user", content: "hello", timestamp: 0 }] },
      { apiKey: "user.jwt.token", fetch: inner },
    );
    await stream.result().catch(() => undefined);
    expect(inner).toHaveBeenCalled();
  });
});
