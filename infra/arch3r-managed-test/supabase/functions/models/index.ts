import { createClient } from "npm:@supabase/supabase-js@2.49.8";
import { completionPriceAllowed } from "../managed-completion/model-cap.ts";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-request-id",
  "cache-control": "no-store",
};

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const upstreamKey = Deno.env.get("OPENROUTER_API_KEY") ?? "";
const client = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

function chatId(id: unknown): id is string {
  return typeof id === "string" && /^[A-Za-z0-9_./:-]{1,200}$/.test(id) && !/(embed|tts|whisper|moderation|rerank|dall-e|gpt-image|imagen|sora|veo|video|ocr)/i.test(id);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "GET") return new Response(null, { status: 405, headers: cors });
  if (!client || !upstreamKey) return new Response(null, { status: 503, headers: cors });
  const match = /^Bearer ([^\s]+)$/.exec(request.headers.get("authorization") ?? "");
  if (!match) return new Response(null, { status: 401, headers: cors });
  const { data, error } = await client.auth.getUser(match[1]);
  if (error || !data.user?.email_confirmed_at) return new Response(null, { status: 403, headers: cors });
  const { data: paid, error: paidError } = await client.rpc("managed_test_entitled", { p_subject: data.user.id });
  if (paidError) return new Response(null, { status: 503, headers: cors });
  if (paid !== true) return new Response(null, { status: 402, headers: cors });
  const upstream = await fetch("https://openrouter.ai/api/v1/models", {
    headers: { authorization: `Bearer ${upstreamKey}` },
    signal: AbortSignal.timeout(25000),
  });
  if (!upstream.ok) return new Response(null, { status: 502, headers: cors });
  const body = (await upstream.json()) as {
    data?: Array<{ id?: unknown; name?: unknown; pricing?: { completion?: unknown } }>;
  };
  const dataList = Array.isArray(body.data)
    ? body.data.flatMap((row) =>
        chatId(row.id) && completionPriceAllowed(row.pricing?.completion)
          ? [{ id: row.id, name: typeof row.name === "string" ? row.name : row.id }]
          : [],
      )
    : [];
  return Response.json({ object: "list", data: dataList }, { headers: cors });
});
