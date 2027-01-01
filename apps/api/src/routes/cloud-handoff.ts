import { Hono } from "hono";

const CLOUD_ORIGIN = "https://bot.arch3rai.com";

function loopback(origin: string) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

/** Copy one desktop bot onto this cloud account and hand the current activity to it. */
export function cloudHandoffRoutes() {
  const app = new Hono();
  app.post("/api/cloud/handoff", async (c) => {
    const origin = c.req.header("origin") ?? "";
    if (origin && origin !== CLOUD_ORIGIN && !loopback(origin)) {
      return c.json({ error: "Handoff is only from an ARCH3R app." }, 403);
    }
    const body = (await c.req.json().catch(() => null)) as {
      email?: string;
      password?: string;
      name?: string;
      description?: string;
      instructions?: string;
      spawnKey?: string;
      activity?: string;
    } | null;
    const email = body?.email?.trim().toLowerCase() ?? "";
    const password = body?.password ?? "";
    const name = body?.name?.trim() ?? "";
    const spawnKey = body?.spawnKey?.trim() ?? "";
    if (!email || !password || !name || !spawnKey) {
      return c.json({ error: "Email, password, bot name, and spawn key are required." }, 400);
    }
    const port = process.env.PORT || process.env.API_PORT || "3100";
    const signIn = await fetch(`http://127.0.0.1:${port}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: CLOUD_ORIGIN },
      body: JSON.stringify({ email, password }),
    });
    if (!signIn.ok) return c.json({ error: "Cloud sign-in failed." }, 401);
    const cookie = signIn.headers.getSetCookie?.().join("; ") || signIn.headers.get("set-cookie") || "";
    if (!cookie) return c.json({ error: "Cloud sign-in did not start a session." }, 401);
    const created = await fetch(`http://127.0.0.1:${port}/rpc/bots/create`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie, origin: CLOUD_ORIGIN },
      body: JSON.stringify({
        json: {
          name,
          description: body?.description ?? "",
          instructions: body?.instructions ?? "",
          spawnKey,
          notifyOnFinish: false,
        },
      }),
    });
    const createdBody = (await created.json().catch(() => null)) as { json?: { id?: string } } | null;
    const botId = createdBody?.json?.id;
    if (!created.ok || !botId) return c.json({ error: "The cloud bot could not be saved." }, 502);
    const activity = (body?.activity ?? "").trim();
    if (activity) {
      await fetch(`http://127.0.0.1:${port}/rpc/threads/send`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie, origin: CLOUD_ORIGIN },
        body: JSON.stringify({
          json: {
            botId,
            text: activity.slice(0, 8000),
            clientNonce: `handoff-${spawnKey}`.slice(0, 80),
          },
        }),
      });
    }
    if (origin) {
      c.header("access-control-allow-origin", origin);
      c.header("access-control-allow-credentials", "true");
    }
    return c.json({ ok: true, botId });
  });
  app.options("/api/cloud/handoff", (c) => {
    const origin = c.req.header("origin") ?? "";
    if (origin && origin !== CLOUD_ORIGIN && !loopback(origin)) return c.body(null, 403);
    if (origin) {
      c.header("access-control-allow-origin", origin);
      c.header("access-control-allow-credentials", "true");
      c.header("access-control-allow-headers", "content-type");
      c.header("access-control-allow-methods", "POST, OPTIONS");
    }
    return c.body(null, 204);
  });
  return app;
}
