const PAGE = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ARCH3R signup</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; background: #0b0d10; color: #e8eaed; }
  main { max-width: 28rem; margin: 12vh auto; padding: 1.5rem; }
  h1 { font-size: 1.4rem; margin: 0 0 0.5rem; }
  p, label { color: #b8bec8; line-height: 1.45; }
  input { width: 100%; box-sizing: border-box; margin: 0.4rem 0 1rem; padding: 0.7rem 0.8rem; border-radius: 0.5rem; border: 1px solid #3a414b; background: #15191e; color: inherit; }
  button { width: 100%; padding: 0.75rem; border: 0; border-radius: 0.5rem; background: #5eead4; color: #042f2e; font-weight: 650; cursor: pointer; }
  button:disabled { opacity: 0.5; cursor: default; }
  .err { color: #fda4af; }
</style>
<main>
  <h1>Create your ARCH3R password</h1>
  <p id="status">Opening your signup link…</p>
  <form id="form" hidden>
    <label>New password
      <input id="password" type="password" autocomplete="new-password" minlength="8" required>
    </label>
    <button type="submit">Save password and continue to payment</button>
  </form>
</main>
<script type="module">
  import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
  const PROJECT = "https://fqlevtibcjkflvcczcce.supabase.co";
  const KEY = "sb_publishable_zp-XFxoRL6RjdGwVhv8stw_PNhFiqnC";
  const PAY = "https://buy.stripe.com/7sY9AUesd0pSeBje9dgbm01";
  const status = document.getElementById("status");
  const form = document.getElementById("form");
  const password = document.getElementById("password");
  const supabase = createClient(PROJECT, KEY, { auth: { detectSessionInUrl: true, persistSession: true } });
  function show(text, isError) {
    status.textContent = text;
    status.className = isError ? "err" : "";
  }
  async function sessionFromLink() {
    const query = new URLSearchParams(location.search);
    const code = query.get("code");
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
      return;
    }
    const token_hash = query.get("token_hash") || query.get("token");
    const type = query.get("type");
    if (token_hash && type) {
      const { error } = await supabase.auth.verifyOtp({ token_hash, type });
      if (error) throw error;
    }
  }
  try {
    await sessionFromLink();
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error || !session?.user) throw new Error("This signup link is invalid or expired. Return to ARCH3R and tap Sign up again.");
    show("Choose a password for " + (session.user.email || "your ARCH3R account") + ". You will go to the $25 payment next.");
    form.hidden = false;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const value = password.value;
      if (value.length < 8) { show("Use at least 8 characters.", true); return; }
      form.querySelector("button").disabled = true;
      const { error: updateError } = await supabase.auth.updateUser({ password: value });
      if (updateError) {
        form.querySelector("button").disabled = false;
        show(updateError.message, true);
        return;
      }
      const pay = new URL(PAY);
      pay.searchParams.set("client_reference_id", session.user.id);
      if (session.user.email) pay.searchParams.set("prefilled_email", session.user.email);
      location.assign(pay.toString());
    });
  } catch (error) {
    show(error instanceof Error ? error.message : "This signup link is invalid or expired.", true);
  }
</script>
`;

Deno.serve(() =>
  new Response(PAGE, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'self'; script-src 'unsafe-inline' https://esm.sh; connect-src 'self' https://fqlevtibcjkflvcczcce.supabase.co https://esm.sh; style-src 'unsafe-inline'; img-src 'self' data:",
    },
  }),
);
