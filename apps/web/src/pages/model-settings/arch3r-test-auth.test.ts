import { expect, it, vi } from "vitest";
import { createTestAuth } from "./arch3r-test-auth";
import { createTestClient } from "./arch3r-test-client";

it("signs in, refreshes in memory, and calls the hosted test endpoint", async () => {
  const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("grant_type=password"))
      return Response.json({ access_token: "first", refresh_token: "refresh", expires_in: 3600, token_type: "bearer", user: { id: "test-user", aud: "authenticated" } });
    if (url.endsWith("grant_type=refresh_token")) {
      expect(JSON.parse(String(init?.body))).toEqual({ refresh_token: "refresh" });
      return Response.json({ access_token: "second", refresh_token: "next", expires_in: 3600, token_type: "bearer", user: { id: "test-user", aud: "authenticated" } });
    }
    if (url.includes("/auth/v1/logout")) return new Response(null, { status: 204 });
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer second");
    return Response.json({
      model: "meta/muse-spark-1.3",
      choices: [{ message: { role: "assistant", content: "result" }, finish_reason: "stop" }],
    });
  });
  const projectUrl = "https://fqlevtibcjkflvcczcce.supabase.co";
  const auth = createTestAuth(projectUrl, "sb_publishable_test", fetcher);
  const client = createTestClient({
    enabled: true,
    projectUrl,
    publishableKey: "sb_publishable_test",
    auth,
    fetcher,
  });
  await client.signIn("user@example.com", "password");
  const refreshed = await auth.refreshSession();
  expect(refreshed.error).toBeNull();
  expect(await client.complete([{ role: "user", content: "hello" }])).toBe("result");
  await client.signOut();
  await expect(client.complete([{ role: "user", content: "again" }])).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(4);
});

it("rejects an untrusted project before creating an auth client", () => {
  const fetcher = vi.fn();
  expect(() => createTestAuth("https://attacker.supabase.co", "sb_publishable_test", fetcher)).toThrow();
  expect(fetcher).not.toHaveBeenCalled();
});
