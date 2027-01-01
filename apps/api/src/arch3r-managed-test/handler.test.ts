import { describe, expect, it, vi } from "vitest";
import { handle } from "../../../../infra/arch3r-managed-test/supabase/functions/managed-completion/handler.ts";

const body = {
  model: "qwen/qwen3.5-flash-02-23",
  messages: [{ role: "user", content: "hello" }],
  max_tokens: 32,
};
function request(data: unknown = body, token = "user-token") {
  return new Request("https://example.invalid", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "x-request-id": "35b93636-9488-4d93-a683-1b420ea97ca2",
    },
    body: JSON.stringify(data),
  });
}
function setup() {
  const deps = {
    verify: vi.fn(async () => ({ id: "subject", email: "allowed@example.test", confirmed: true })),
    entitled: vi.fn(async () => true),
    configured: true,
    admit: vi.fn(async () => "reservation"),
    settle: vi.fn(async () => {}),
    modelAllowed: vi.fn(async () => true),
    upstream: vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            id: "gen",
            model: body.model,
            choices: [{ message: { role: "assistant", content: "hello" }, finish_reason: "stop" }],
            usage: { cost: 0.001 },
          }),
          { status: 200 },
        ),
    ),
  };
  return deps;
}
describe("hosted test handler", () => {
  it("verifies identity and settles trusted usage before returning output", async () => {
    const d = setup();
    const res = await handle(request(), d);
    expect(res.status).toBe(200);
    expect(d.verify).toHaveBeenCalledWith("user-token");
    expect(d.settle).toHaveBeenCalledWith("reservation", "gen", 1000);
    expect(await res.json()).toMatchObject({ choices: [{ message: { content: "hello" } }] });
  });
  it("rejects unconfirmed identities before admission and allows tools for confirmed users", async () => {
    const d = setup();
    d.verify.mockResolvedValueOnce({
      id: "subject",
      email: "allowed@example.test",
      confirmed: false,
    });
    expect((await handle(request(), d)).status).toBe(403);
    expect(d.admit).not.toHaveBeenCalled();
    expect((await handle(request({ ...body, tools: [{ type: "function", function: { name: "x" } }] }), d)).status).toBe(200);
    expect(d.admit).toHaveBeenCalled();
  });
  it("does not dispatch if admission fails", async () => {
    const d = setup();
    d.admit.mockRejectedValueOnce(new Error());
    expect((await handle(request(), d)).status).toBe(429);
    expect(d.upstream).not.toHaveBeenCalled();
  });
  it("keeps uncertain outcomes reserved and never returns output before settlement", async () => {
    const d = setup();
    d.upstream.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "gen", choices: [] }), { status: 200 }),
    );
    expect((await handle(request(), d)).status).toBe(502);
    expect(d.settle).not.toHaveBeenCalled();
    d.settle.mockRejectedValueOnce(new Error());
    expect((await handle(request(), d)).status).toBe(503);
  });
  it("rejects bearer keys that do not resolve to a verified user", async () => {
    const d = setup();
    d.verify.mockResolvedValueOnce(null as never);
    expect((await handle(request(body, "api-key"), d)).status).toBe(403);
    expect(d.admit).not.toHaveBeenCalled();
  });
  it("holds reservations on network errors, upstream errors and unknown cost", async () => {
    const d = setup();
    d.upstream.mockRejectedValueOnce(new Error());
    expect((await handle(request(), d)).status).toBe(502);
    d.upstream.mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect((await handle(request(), d)).status).toBe(502);
    d.upstream.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "gen", usage: { cost: null }, choices: [] })),
    );
    expect((await handle(request(), d)).status).toBe(502);
    expect(d.settle).not.toHaveBeenCalled();
  });
  it("rejects oversized bodies without admitting a run", async () => {
    const d = setup();
    expect(
      (await handle(request({ ...body, messages: [{ role: "user", content: "x".repeat(1_000_001) }] }), d)).status,
    ).toBe(413);
    expect(d.admit).not.toHaveBeenCalled();
  });
  it("rejects a model at or above $6.50 per million output tokens before admission", async () => {
    const d = setup();
    d.modelAllowed.mockResolvedValueOnce(false);
    const response = await handle(request({ ...body, model: "anthropic/claude-opus-5" }), d);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "model_not_allowed" });
    expect(d.admit).not.toHaveBeenCalled();
    expect(d.upstream).not.toHaveBeenCalled();
  });
});

describe("browser transport", () => {
  it("answers CORS preflight without authenticating or admitting a request", async () => {
    const d = setup();
    const response = await handle(
      new Request("https://example.invalid", {
        method: "OPTIONS",
        headers: {
          origin: "https://app.example.test",
          "access-control-request-method": "POST",
          "access-control-request-headers": "authorization, content-type",
        },
      }),
      d,
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-headers")).toContain("authorization");
    expect(d.verify).not.toHaveBeenCalled();
    expect(d.admit).not.toHaveBeenCalled();
  });

  it("exposes errors and successful responses to browser clients", async () => {
    const d = setup();
    expect((await handle(request(), d)).headers.get("access-control-allow-origin")).toBe("*");
    expect(
      (await handle(request({ ...body, stream: true }), d)).headers.get(
        "access-control-allow-origin",
      ),
    ).toBe("*");
  });

  it("returns a response even when the upstream model id differs", async () => {
    const d = setup();
    d.upstream.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: "gen",
          model: "unexpected",
          usage: { cost: 0.001 },
          choices: [{ message: { role: "assistant", content: "hello" }, finish_reason: "stop" }],
        }),
      ),
    );
    expect((await handle(request(), d)).status).toBe(200);
    expect(d.settle).toHaveBeenCalled();
  });
});

describe("upstream response limits", () => {
  it("rejects an oversized upstream body and keeps the reservation unsettled", async () => {
    const d = setup();
    d.upstream.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: "gen",
          model: body.model,
          usage: { cost: 0.001 },
          choices: [
            { message: { role: "assistant", content: "x".repeat(2_000_001) }, finish_reason: "stop" },
          ],
        }),
      ),
    );
    expect((await handle(request(), d)).status).toBe(502);
    expect(d.settle).not.toHaveBeenCalled();
  });
});

describe("deployment safeguards", () => {
  it("fails closed before admission when server configuration is missing", async () => {
    const d = { ...setup(), configured: false };
    expect((await handle(request(), d)).status).toBe(503);
    expect(d.admit).not.toHaveBeenCalled();
  });
  it("allows any paid model and does not cap output at 512 tokens", async () => {
    const d = { ...setup(), configured: true };
    const missing = new Request("https://example.invalid", {
      method: "POST",
      headers: { authorization: "Bearer user-token" },
      body: JSON.stringify(body),
    });
    expect((await handle(missing, d)).status).toBe(400);
    const r = new Request("https://example.invalid", {
      method: "POST",
      headers: {
        authorization: "Bearer user-token",
        "x-request-id": "35b93636-9488-4d93-a683-1b420ea97ca2",
      },
      body: JSON.stringify({ ...body, max_tokens: 513 }),
    });
    expect((await handle(r, d)).status).toBe(200);
    expect(d.admit).toHaveBeenCalled();
  });
});

describe("idempotent dispatch", () => {
  it("dispatches once for concurrent and later retries of the same request", async () => {
    const d = setup();
    const seen = new Set<string>();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = d.upstream.getMockImplementation()!;
    d.admit = vi.fn(async (_subject: string, id: string) => {
      if (seen.has(id)) throw new Error("duplicate");
      seen.add(id);
      return "reservation";
    }) as typeof d.admit;
    d.upstream = vi.fn(async () => {
      await gate;
      return original();
    });
    const first = handle(request(), d);
    await vi.waitFor(() => expect(d.upstream).toHaveBeenCalledTimes(1));
    expect((await handle(request(), d)).status).toBe(429);
    release();
    expect((await first).status).toBe(200);
    expect((await handle(request(), d)).status).toBe(429);
    expect(d.upstream).toHaveBeenCalledTimes(1);
  });
  it("forwards the requested model without a price ceiling", async () => {
    const d = setup();
    await handle(request(), d);
    expect(d.upstream).toHaveBeenCalledWith(
      expect.objectContaining({
        model: body.model,
        max_tokens: 32,
        usage: { include: true },
      }),
      false,
    );
  });
});
