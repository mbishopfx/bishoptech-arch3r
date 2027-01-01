import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-request-id",
  "cache-control": "no-store",
};
const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const publishable = Deno.env.get("ARCH3R_TEST_PUBLISHABLE_KEY") ?? "";
const redirectTo = "https://www.arch3rai.com/confirm";
const client = url && serviceKey
  ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

function emailOf(value: unknown) {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return new Response(null, { status: 405, headers: cors });
  if (!client) return new Response(null, { status: 503, headers: cors });
  const apikey = request.headers.get("apikey") ?? "";
  if (publishable && apikey && apikey !== publishable) return new Response(null, { status: 401, headers: cors });
  let email = "";
  try {
    email = emailOf((await request.json()).email);
  } catch {
    return new Response(null, { status: 400, headers: cors });
  }
  if (!email) return Response.json({ error: "Enter a valid email." }, { status: 400, headers: cors });
  const { data: existing } = await client.auth.admin.listUsers({ page: 1, perPage: 200 });
  const found = existing?.users?.some((user) => user.email?.toLowerCase() === email);
  if (found) {
    const recovered = await fetch(`${url}/auth/v1/recover`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({ email, redirect_to: redirectTo }),
    });
    if (!recovered.ok) return new Response(null, { status: 502, headers: cors });
    return Response.json({ ok: true, existing: true }, { headers: cors });
  }
  const invited = await client.auth.admin.inviteUserByEmail(email, { redirectTo });
  if (invited.error) return Response.json({ error: "Could not send signup email." }, { status: 502, headers: cors });
  return Response.json({ ok: true, existing: false }, { headers: cors });
});
