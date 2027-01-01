type Identity = { id: string; email: string; confirmed: boolean };
export type Dependencies = {
  verify(token: string): Promise<Identity | null>;
  entitled(subject: string): Promise<boolean>;
  configured: boolean;
  admit(subject: string, requestId: string): Promise<string>;
  settle(reservation: string, generation: string, micros: number): Promise<void>;
  modelAllowed(model: string): Promise<boolean>;
  upstream(body: unknown, stream: boolean): Promise<Response>;
};

function obj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function parse(v: unknown) {
  if (!obj(v) || typeof v.model !== "string" || !/^[A-Za-z0-9_./:-]{1,200}$/.test(v.model)) throw Error();
  if (v.messages !== undefined && !Array.isArray(v.messages)) throw Error();
  if (v.tools !== undefined && !Array.isArray(v.tools)) throw Error();
  if (v.max_tokens !== undefined && (!Number.isInteger(v.max_tokens) || Number(v.max_tokens) < 1 || Number(v.max_tokens) > 128_000))
    throw Error();
  const stream = v.stream === true;
  return { ...v, stream, usage: { include: true }, ...(stream ? { stream_options: { include_usage: true } } : {}) };
}

async function readLimited(request: Request | Response, limit: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-request-id",
  "cache-control": "no-store",
};
const fail = (status: number) => new Response(null, { status, headers: cors });

function costMicros(usage: unknown): number | null {
  if (!obj(usage) || typeof usage.cost !== "number" || !Number.isFinite(usage.cost) || usage.cost < 0 || usage.cost > 1000)
    return null;
  return Math.ceil(usage.cost * 1_000_000);
}

function generationId(value: unknown, fallback: string) {
  return obj(value) && typeof value.id === "string" && value.id ? value.id : fallback;
}

export async function handle(req: Request, d: Dependencies): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return fail(405);
  if (!d.configured) return fail(503);
  const requestId = req.headers.get("x-request-id") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))
    return fail(400);
  const match = /^Bearer ([^\s]+)$/.exec(req.headers.get("authorization") ?? "");
  if (!match) return fail(401);
  let user: Identity | null;
  try {
    user = await d.verify(match[1]);
  } catch {
    return fail(401);
  }
  if (!user?.id || !user.confirmed) return fail(403);
  let paid: boolean;
  try {
    paid = await d.entitled(user.id);
  } catch {
    return fail(503);
  }
  if (!paid) {
    return Response.json(
      {
        error: "payment_required",
        topupsUsd: [50, 100, 200],
        url: "https://www.arch3rai.com/account",
      },
      { status: 402, headers: cors },
    );
  }
  let body: ReturnType<typeof parse>;
  try {
    const raw = await readLimited(req, 1_000_000);
    if (raw === null) return fail(413);
    body = parse(JSON.parse(raw));
  } catch {
    return fail(400);
  }
  let allowed = false;
  try {
    allowed = await d.modelAllowed(body.model);
  } catch {
    return fail(503);
  }
  if (!allowed) {
    return Response.json(
      { error: "model_not_allowed", maxOutputUsdPerMillion: 6.5 },
      { status: 403, headers: cors },
    );
  }
  let reservation: string;
  try {
    reservation = await d.admit(user.id, requestId);
  } catch {
    return fail(429);
  }
  let response: Response;
  try {
    response = await d.upstream(body, body.stream);
  } catch {
    return fail(502);
  }
  if (!response.ok || !response.body) return fail(502);
  if (body.stream) {
    const [out, parseStream] = response.body.tee();
    void (async () => {
      const raw = await readLimited(new Response(parseStream), 2_000_000);
      let gen = requestId;
      let micros = 0;
      if (raw) {
        for (const line of raw.split("\n")) {
          const data = line.replace(/^data:\s*/, "").trim();
          if (!data || data === "[DONE]") continue;
          try {
            const chunk = JSON.parse(data) as unknown;
            gen = generationId(chunk, gen);
            const next = obj(chunk) ? costMicros(chunk.usage) : null;
            if (next !== null) micros = next;
          } catch {
            /* ignore malformed SSE lines */
          }
        }
      }
      try {
        await d.settle(reservation, gen, micros);
      } catch {
        /* keep reservation if settlement is uncertain */
      }
    })();
    return new Response(out, {
      headers: { ...cors, "content-type": response.headers.get("content-type") ?? "text/event-stream" },
    });
  }
  let result: unknown;
  try {
    const raw = await readLimited(response, 2_000_000);
    if (raw === null) return fail(502);
    result = JSON.parse(raw);
  } catch {
    return fail(502);
  }
  const micros = obj(result) ? costMicros(result.usage) : null;
  const gen = generationId(result, requestId);
  if (micros === null) return fail(502);
  try {
    await d.settle(reservation, gen, micros);
  } catch {
    return fail(503);
  }
  return Response.json(result, { headers: { ...cors, "content-type": "application/json" } });
}
