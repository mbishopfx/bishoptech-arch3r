import { createClient } from "npm:@supabase/supabase-js@2.49.8";
import { completionPriceAllowed } from "./model-cap.ts";
import { handle } from "./handler.ts";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const upstreamKey = Deno.env.get("OPENROUTER_API_KEY") ?? "";
const configured = !!(url && serviceKey && upstreamKey);
const client = configured
  ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const cache = new Map<string, { ok: boolean; at: number }>();

async function modelAllowed(model: string) {
  const hit = cache.get(model);
  if (hit && Date.now() - hit.at < 3_600_000) return hit.ok;
  const response = await fetch(`https://openrouter.ai/api/v1/models/${encodeURIComponent(model)}/endpoints`, {
    headers: {
      authorization: `Bearer ${upstreamKey}`,
      "HTTP-Referer": "https://www.arch3rai.com",
      "X-Title": "ARCH3R",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return model === "meta/muse-spark-1.3";
  const body = (await response.json()) as { data?: { endpoints?: Array<{ pricing?: { completion?: unknown } }> } };
  const prices = body.data?.endpoints?.map((endpoint) => endpoint.pricing?.completion) ?? [];
  const ok = prices.length > 0 && prices.every((price) => completionPriceAllowed(price));
  cache.set(model, { ok, at: Date.now() });
  return ok;
}

Deno.serve((request) =>
  handle(request, {
    configured,
    async verify(token) {
      const { data, error } = await client!.auth.getUser(token);
      const user = data.user;
      if (error || !user?.email) return null;
      return { id: user.id, email: user.email, confirmed: !!user.email_confirmed_at };
    },
    async entitled(subject) {
      const { data, error } = await client!.rpc("managed_test_entitled", { p_subject: subject });
      if (error) throw Error("entitlement failed");
      return data === true;
    },
    async admit(subject, requestId) {
      const { data, error } = await client!.rpc("managed_test_admit", {
        p_subject: subject,
        p_request_id: requestId,
      });
      if (error || typeof data !== "string") throw Error("admission failed");
      return data;
    },
    async settle(reservation, generation, micros) {
      const { error } = await client!.rpc("managed_test_settle", {
        p_run: reservation,
        p_generation: generation,
        p_micros: micros,
      });
      if (error) throw Error("settlement failed");
    },
    modelAllowed,
    upstream(body, stream) {
      return fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: `Bearer ${upstreamKey}`,
          "content-type": "application/json",
          "HTTP-Referer": "https://arch3raimarketingandmedia.com",
          "X-Title": "ARCH3R",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(stream ? 300000 : 120000),
      });
    },
  }),
);
