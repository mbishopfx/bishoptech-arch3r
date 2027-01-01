import { describe, expect, it, vi } from "vitest";
import { admitManagedSignIn } from "./arch3r-managed-sign-in.js";

const adapter = {
  findUserByEmail: vi.fn(async () => null),
  createUser: vi.fn(async () => ({ id: "local-1" })),
  linkAccount: vi.fn(async () => ({})),
  updatePassword: vi.fn(async () => ({})),
};

describe("managed cloud sign-in", () => {
  it("does nothing unless this server is the cloud app", async () => {
    await admitManagedSignIn(
      { path: "/sign-in/email", email: "a@example.test", password: "secret", hash: async () => "h", adapter },
      {},
    );
    expect(adapter.createUser).not.toHaveBeenCalled();
  });

  it("rejects a Managed AI account with no subscription", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (String(url).includes("grant_type=password")) {
        return new Response(JSON.stringify({ access_token: "token", user: { id: "user-1" } }), { status: 200 });
      }
      return new Response("false", { status: 200 });
    });
    await expect(
      admitManagedSignIn(
        { path: "/sign-in/email", email: "a@example.test", password: "secret", hash: async () => "h", adapter },
        { url: "https://example.supabase.co", key: "anon" },
        fetcher as unknown as typeof fetch,
      ),
    ).rejects.toMatchObject({ body: { code: "PLAN_REQUIRED" } });
  });
});
