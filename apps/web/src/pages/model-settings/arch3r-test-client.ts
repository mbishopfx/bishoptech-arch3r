export const TEST_PROJECT_URL = "https://fqlevtibcjkflvcczcce.supabase.co";
export const ARCH3R_PUBLISHABLE_KEY = "sb_publishable_zp-XFxoRL6RjdGwVhv8stw_PNhFiqnC";
export const ARCH3R_PAYMENT_LINK = "https://buy.stripe.com/test_eVqbJ20Bna0s9gZ9SXgbm00";
export const ARCH3R_EMAIL_REDIRECT = "https://arch3r-onboard.vercel.app";
export const ARCH3R_SIGNUP_URL = `${TEST_PROJECT_URL}/functions/v1/billing-signup`;

export function validateTestConfig(projectUrl: string, publishableKey: string) {
  if (projectUrl !== TEST_PROJECT_URL || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new Error("Invalid test project configuration");
  }
}

type Auth = {
  signInWithPassword(credentials: {
    email: string;
    password: string;
  }): Promise<{ data: { session: unknown }; error: unknown }>;
  signUp(credentials: {
    email: string;
    password: string;
    options?: { emailRedirectTo?: string };
  }): Promise<{ data: { session: unknown; user: unknown }; error: unknown }>;
  getSession(): Promise<{
    data: { session: { access_token: string; user?: { id: string; email?: string } } | null };
    error: unknown;
  }>;
  signOut(): Promise<unknown>;
};

/** The auth object is the Supabase SDK's in-memory auth client. */
export function createTestClient(options: {
  enabled: boolean;
  projectUrl: string;
  publishableKey: string;
  auth: Auth;
  fetcher?: typeof fetch;
}) {
  if (!options.enabled) throw new Error("ARCH3R test mode is disabled");
  validateTestConfig(options.projectUrl, options.publishableKey);
  const fetcher = options.fetcher ?? fetch;
  return {
    async signIn(email: string, password: string) {
      const result = await options.auth.signInWithPassword({
        email: email.trim(),
        password: password.trim(),
      });
      if (result.error || !result.data.session)
        throw new Error("Sign in failed. Verify your email and credentials.");
    },
    async requestSignup(email: string) {
      const address = email.trim();
      if (!address) throw new Error("Enter your email to sign up.");
      const response = await fetcher(ARCH3R_SIGNUP_URL, {
        method: "POST",
        headers: {
          apikey: options.publishableKey,
          "content-type": "application/json",
        },
        body: JSON.stringify({ email: address }),
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) throw new Error("Could not send the signup email.");
    },
    async accessToken() {
      const session = await options.auth.getSession();
      if (session.error || !session.data.session?.access_token)
        throw new Error("Sign in to ARCH3R again.");
      return session.data.session.access_token;
    },
    async account() {
      const token = await this.accessToken();
      const response = await fetcher(`${TEST_PROJECT_URL}/functions/v1/billing-account`, {
        headers: {
          authorization: `Bearer ${token}`,
          apikey: options.publishableKey,
        },
        cache: "no-store",
        redirect: "error",
      });
      if (response.status === 403)
        return { entitled: false, confirmed: false, checkout_url: null as string | null };
      if (!response.ok) throw new Error("Could not load ARCH3R billing status.");
      return (await response.json()) as {
        entitled: boolean;
        confirmed: boolean;
        checkout_url: string | null;
      };
    },
    async signOut() {
      await options.auth.signOut();
    },
  };
}

