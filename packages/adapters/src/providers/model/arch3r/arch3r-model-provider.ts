import type { Model, MutableModels, Provider, ProviderStreams } from "@earendil-works/pi-ai";
import { createProvider } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import {
  ARCH3R_MODEL_PROVIDER_ID,
  ARCH3R_TEST_COMPLETION_URL,
  ARCH3R_TEST_MAX_TOKENS,
  ARCH3R_TEST_MODEL_ID,
  ARCH3R_TEST_MODELS_URL,
  ARCH3R_TEST_OPENAI_BASE_URL,
  ARCH3R_TEST_PUBLISHABLE_KEY,
} from "./arch3r-test-config.js";
import catalog from "./arch3r-openrouter-models.json";

export {
  ARCH3R_MODEL_PROVIDER_ID,
  ARCH3R_TEST_COMPLETION_URL,
  ARCH3R_TEST_MAX_TOKENS,
  ARCH3R_TEST_MODEL_ID,
  ARCH3R_TEST_MODELS_URL,
  ARCH3R_TEST_OPENAI_BASE_URL,
  ARCH3R_TEST_PUBLISHABLE_KEY,
};

function arch3rFetch(base: typeof fetch): typeof fetch {
  return (input, init) => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
    headers.set("apikey", ARCH3R_TEST_PUBLISHABLE_KEY);
    if (!headers.get("x-request-id")) headers.set("x-request-id", crypto.randomUUID());
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const raw = input instanceof Request ? input.url : String(input);
    const url =
      method === "GET" || /\/models(\?|$)/.test(raw) ? ARCH3R_TEST_MODELS_URL : ARCH3R_TEST_COMPLETION_URL;
    return base(url, { ...init, headers, cache: "no-store", redirect: "error" });
  };
}

function arch3rModel(id: string, name: string): Model<"openai-completions"> {
  return {
    id,
    name,
    api: "openai-completions",
    provider: ARCH3R_MODEL_PROVIDER_ID,
    baseUrl: ARCH3R_TEST_OPENAI_BASE_URL,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 1_000_000,
    maxTokens: ARCH3R_TEST_MAX_TOKENS,
  };
}

function arch3rModels(): Model<"openai-completions">[] {
  const rows = Array.isArray(catalog) ? catalog : [];
  const models = rows.flatMap((row) =>
    typeof row?.id === "string" && row.id
      ? [arch3rModel(row.id, typeof row.name === "string" && row.name ? row.name : row.id)]
      : [],
  );
  return models;
}

function arch3rApi(): ProviderStreams {
  const inner = openAICompletionsApi();
  return {
    stream: (model, context, options) =>
      inner.stream(model, context, { ...options, fetch: arch3rFetch(options?.fetch ?? fetch) }),
    streamSimple: (model, context, options) =>
      inner.streamSimple(model, context, { ...options, fetch: arch3rFetch(options?.fetch ?? fetch) }),
  };
}

export function arch3rModelProvider(): Provider {
  return createProvider({
    id: ARCH3R_MODEL_PROVIDER_ID,
    name: "ARCH3R",
    baseUrl: ARCH3R_TEST_OPENAI_BASE_URL,
    auth: {
      apiKey: {
        name: "ARCH3R hosted session",
        resolve: async ({ credential, signal }) => {
          signal.throwIfAborted();
          if (!credential?.key) return undefined;
          return { auth: { apiKey: credential.key }, source: "stored credential" };
        },
      },
    },
    models: arch3rModels(),
    api: arch3rApi(),
  });
}

export function registerArch3rModelProvider(models: MutableModels): MutableModels {
  models.setProvider?.(arch3rModelProvider());
  return models;
}

