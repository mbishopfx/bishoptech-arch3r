import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-request-id",
  "cache-control": "no-store",
};
const PAYMENT_LINK = "https://buy.stripe.com/7sY9AUesd0pSeBje9dgbm01";
const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const client = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "GET") return new Response(null, { status: 405, headers: cors });
  if (!client) return new Response(null, { status: 503, headers: cors });
  const match = /^Bearer ([^\s]+)$/.exec(request.headers.get("authorization") ?? "");
  if (!match) return new Response(null, { status: 401, headers: cors });
  const { data, error } = await client.auth.getUser(match[1]);
  const user = data.user;
  if (error || !user?.email) return new Response(null, { status: 403, headers: cors });
  if (!user.email_confirmed_at)
    return Response.json({ entitled: false, confirmed: false, checkout_url: null }, { headers: cors });
  const { data: paid, error: paidError } = await client.rpc("managed_test_entitled", { p_subject: user.id });
  if (paidError) return new Response(null, { status: 503, headers: cors });
  const checkout = new URL(PAYMENT_LINK);
  checkout.searchParams.set("client_reference_id", user.id);
  checkout.searchParams.set("prefilled_email", user.email);
  return Response.json(
    { entitled: paid === true, confirmed: true, checkout_url: checkout.toString() },
    { headers: cors },
  );
});
