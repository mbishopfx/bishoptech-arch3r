Deno.serve(() =>
  new Response(
    `<!doctype html><meta charset="utf-8"><title>ARCH3R</title><body style="font-family:sans-serif;padding:2rem"><h1>Payment received</h1><p>Return to ARCH3R and sign in. If Models still asks you to pay, tap I already paid.</p></body>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  ),
);
