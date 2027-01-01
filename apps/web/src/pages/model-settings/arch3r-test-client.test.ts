import { describe, expect, it, vi } from "vitest";
import { createTestClient } from "./arch3r-test-client";

describe("ARCH3R account client", () => {
  it("requires explicit mode and signs up against the hosted project", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 200 }));
    const auth = {
      signInWithPassword: vi.fn(async () => ({ data: { session: {} }, error: null })),
      signUp: vi.fn(async () => ({ data: { session: null, user: {} }, error: null })),
      getSession: vi.fn(async () => ({
        data: { session: { access_token: "token" } },
        error: null,
      })),
      signOut: vi.fn(async () => ({})),
    };
    expect(() =>
      createTestClient({
        enabled: false,
        projectUrl: "https://fqlevtibcjkflvcczcce.supabase.co",
        publishableKey: "sb_publishable_test",
        auth,
        fetcher,
      }),
    ).toThrow();
    const client = createTestClient({
      enabled: true,
      projectUrl: "https://fqlevtibcjkflvcczcce.supabase.co",
      publishableKey: "sb_publishable_test",
      auth,
      fetcher,
    });
    expect(await client.requestSignup("user@example.com"));
    expect(fetcher).toHaveBeenCalledWith(
      "https://fqlevtibcjkflvcczcce.supabase.co/functions/v1/billing-signup",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "user@example.com" }),
      }),
    );
  });
  it("rejects another project and secret keys before credentials can be sent", () => {
    const auth = { signInWithPassword: vi.fn(), signUp: vi.fn(), getSession: vi.fn(), signOut: vi.fn() } as never;
    const fetcher = vi.fn();
    for (const [projectUrl, publishableKey] of [
      ["https://attacker.supabase.co", "sb_publishable_test"],
      ["https://fqlevtibcjkflvcczcce.supabase.co", "sb_secret_test"],
      ["https://fqlevtibcjkflvcczcce.supabase.co", "service_role"],
    ] as const) {
      expect(() => createTestClient({ enabled: true, projectUrl, publishableKey, auth, fetcher })).toThrow();
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not dispatch when authentication fails", async () => {
    const fetcher = vi.fn();
    const auth = {
      signInWithPassword: vi.fn(async () => ({
        data: { session: null },
        error: new Error("failed"),
      })),
      signUp: vi.fn(),
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      signOut: vi.fn(async () => ({})),
    };
    const client = createTestClient({
      enabled: true,
      projectUrl: "https://fqlevtibcjkflvcczcce.supabase.co",
      publishableKey: "sb_publishable_test",
      auth,
      fetcher,
    });
    await expect(client.signIn("user@example.com", "bad")).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
