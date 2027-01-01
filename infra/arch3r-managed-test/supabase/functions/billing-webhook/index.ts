import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
const client = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function validSignature(payload: string, header: string, secret: string) {
  const items = Object.fromEntries(header.split(",").map((part) => {
    const i = part.indexOf("=");
    return [part.slice(0, i).trim(), part.slice(i + 1).trim()];
  }));
  const t = items.t;
  const v1 = items.v1;
  if (!t || !v1) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`)));
  if (digest.length !== v1.length) return false;
  let mismatch = 0;
  for (let i = 0; i < digest.length; i++) mismatch |= digest.charCodeAt(i) ^ v1.charCodeAt(i);
  return mismatch === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!client) return new Response(null, { status: 503 });
  const payload = await request.text();
  const header = request.headers.get("stripe-signature") ?? "";
  if (webhookSecret) {
    if (!(await validSignature(payload, header, webhookSecret))) return new Response(null, { status: 400 });
  }
  let event: { type?: string; livemode?: boolean; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(payload);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (event.type !== "checkout.session.completed") return new Response(null, { status: 200 });
  if (!webhookSecret && event.livemode === true) return new Response(null, { status: 400 });
  const session = event.data?.object ?? {};
  if (session.payment_status && session.payment_status !== "paid") return new Response(null, { status: 200 });
  const sessionId = typeof session.id === "string" ? session.id : "";
  const ref = typeof session.client_reference_id === "string" ? session.client_reference_id : "";
  const email = typeof session.customer_details === "object" && session.customer_details && "email" in session.customer_details
    ? String((session.customer_details as { email?: string }).email ?? "")
    : typeof session.customer_email === "string" ? session.customer_email : "";
  const { error } = await client.rpc("managed_test_grant_access", {
    p_subject: /^[0-9a-f-]{36}$/i.test(ref) ? ref : null,
    p_email: email || null,
    p_session: sessionId || null,
  });
  if (error) return new Response(null, { status: 500 });
  return new Response(null, { status: 200 });
});
