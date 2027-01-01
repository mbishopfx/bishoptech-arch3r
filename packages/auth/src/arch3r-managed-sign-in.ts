import { APIError } from "better-auth/api";

type Adapter = {
  findUserByEmail: (email: string) => Promise<{ user: { id: string } } | null>;
  createUser: (
    user: { email: string; name: string; emailVerified: boolean },
    source: { method: string; action: string },
  ) => Promise<{ id: string }>;
  linkAccount: (account: {
    userId: string;
    providerId: string;
    accountId: string;
    password: string;
  }) => Promise<unknown>;
  updatePassword: (userId: string, password: string) => Promise<unknown>;
};

/** Cloud sign-in uses the Managed AI Supabase account, then mirrors a local session. */
export async function admitManagedSignIn(
  input: {
    path: string;
    email: string;
    password: string;
    hash: (password: string) => Promise<string>;
    adapter: Adapter;
  },
  env: { url?: string; key?: string } = {
    url: process.env.ARCH3R_SUPABASE_URL,
    key: process.env.ARCH3R_SUPABASE_ANON_KEY,
  },
  fetcher: typeof fetch = fetch,
) {
  if (!env.url || !env.key) return;
  const email = input.email.trim().toLowerCase();
  if (input.path === "/request-password-reset") {
    if (!email) return;
    await fetcher(`${env.url}/auth/v1/recover`, {
      method: "POST",
      headers: { apikey: env.key, "content-type": "application/json" },
      body: JSON.stringify({
        email,
        redirect_to: "https://bot.arch3rai.com/reset-password",
      }),
    });
    return "reset-sent" as const;
  }
  if (input.path !== "/sign-in/email") return;
  const password = input.password;
  if (!email || !password) return;
  const tokenResponse = await fetcher(`${env.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.key, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!tokenResponse.ok) {
    throw new APIError("UNAUTHORIZED", {
      message: "Invalid email or password",
      code: "INVALID_EMAIL_OR_PASSWORD",
    });
  }
  const token = (await tokenResponse.json()) as { access_token?: string; user?: { id?: string } };
  const subject = token.user?.id;
  if (!token.access_token || !subject) {
    throw new APIError("UNAUTHORIZED", {
      message: "Invalid email or password",
      code: "INVALID_EMAIL_OR_PASSWORD",
    });
  }
  const entitled = await fetcher(`${env.url}/rest/v1/rpc/managed_test_entitled`, {
    method: "POST",
    headers: {
      apikey: env.key,
      authorization: `Bearer ${token.access_token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ p_subject: subject }),
  });
  if (!entitled.ok || (await entitled.json()) !== true) {
    throw new APIError("FORBIDDEN", {
      message: "An ARCH3R subscription is required",
      code: "PLAN_REQUIRED",
    });
  }
  const passwordHash = await input.hash(password);
  const existing = await input.adapter.findUserByEmail(email);
  if (!existing) {
    const created = await input.adapter.createUser(
      {
        email,
        name: email.split("@")[0] || "ARCH3R",
        emailVerified: true,
      },
      { method: "email", action: "create-user" },
    );
    await input.adapter.linkAccount({
      userId: created.id,
      providerId: "credential",
      accountId: created.id,
      password: passwordHash,
    });
    return;
  }
  await input.adapter.updatePassword(existing.user.id, passwordHash);
}
