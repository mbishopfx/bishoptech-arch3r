import { Trans } from "@lingui/react/macro";
import { Button, Input } from "@rakazo/ui-web";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSpaceQueries } from "../../lib/query/query";
import { useSpaceRpc } from "../../lib/query/space-rpc";
import { createTestAuth } from "./arch3r-test-auth";
import { createTestClient, ARCH3R_PUBLISHABLE_KEY, TEST_PROJECT_URL } from "./arch3r-test-client";

export function Arch3rTestPanel({ onConnected }: { onConnected?: () => void } = {}) {
  const rpc = useSpaceRpc();
  const queries = useSpaceQueries();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [signupOpen, setSignupOpen] = useState(false);
  const [signupEmail, setSignupEmail] = useState("");
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [client, setClient] = useState<ReturnType<typeof createTestClient> | null>(null);

  function makeClient() {
    const key = import.meta.env.VITE_ARCH3R_TEST_PUBLISHABLE_KEY || ARCH3R_PUBLISHABLE_KEY;
    return createTestClient({
      enabled: true,
      projectUrl: TEST_PROJECT_URL,
      publishableKey: key,
      auth: createTestAuth(TEST_PROJECT_URL, key),
    });
  }

  async function connectProvider(next: ReturnType<typeof createTestClient>) {
    await rpc.models.connect({
      provider: "arch3r",
      apiKey: await next.accessToken(),
      modelId: "meta/muse-spark-1.3",
      label: "ARCH3R",
      makeDefault: false,
      scope: "account",
      credentialId: null,
    });
    await queryClient.invalidateQueries({ queryKey: queries.models.credentials.queryKey() });
    await queryClient.invalidateQueries({ queryKey: queries.models.list.queryKey() });
    await queryClient.refetchQueries({ queryKey: queries.models.list.queryKey() });
  }

  async function afterAuth(next: ReturnType<typeof createTestClient>) {
    const account = await next.account();
    if (!account.confirmed) {
      setClient(null);
      setStatus("Check your email and confirm the account, then sign in.");
      return;
    }
    if (!account.entitled) {
      setClient(next);
      setCheckoutUrl(account.checkout_url ?? "");
      setStatus("Complete the $25 payment to unlock every OpenRouter model.");
      return;
    }
    try {
      await connectProvider(next);
    } catch (err) {
      setClient(next);
      setCheckoutUrl("");
      setError(err instanceof Error ? err.message : "Could not save the ARCH3R connection.");
      setStatus("Signed in, but Models still shows Connect. Try Sign in again.");
      return;
    }
    setClient(next);
    setCheckoutUrl("");
    setStatus("ARCH3R is connected. Choose ARCH3R in Models and pick any OpenRouter model, including fallbacks.");
  }

  async function signIn() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const next = makeClient();
      await next.signIn(email, password);
      setPassword("");
      await afterAuth(next);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Sign in failed. Check the test configuration and verified account.",
      );
    } finally {
      setPassword("");
      setBusy(false);
    }
  }

  async function signUp() {
    setSignupOpen(true);
    setError("");
    setStatus("");
  }

  async function sendSignupEmail() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const next = makeClient();
      await next.requestSignup(signupEmail);
      setStatus("Check your email. Open the ARCH3R link, set your password, then complete the $25 payment.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mb-8" open>
      <summary>
        <Trans>ARCH3R</Trans>
      </summary>
      <div className="grid gap-3 mt-3">
        <p>
          <Trans>
            Sign in if you already have an ARCH3R password. Sign up only needs your email — we send a link to set your
            password, then the $25 payment.
          </Trans>
        </p>
        {!client ? (
          <>
            <Input
              aria-label="Email"
              autoComplete="username"
              placeholder="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              aria-label="Password"
              autoComplete="new-password"
              placeholder="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="flex gap-2">
              <Button disabled={busy || !email || !password} onClick={signIn}>
                <Trans>Sign in</Trans>
              </Button>
              <Button disabled={busy} onClick={() => void signUp()}>
                <Trans>Sign up</Trans>
              </Button>
              <a className="text-body-sm underline" href="https://www.arch3rai.com/start">
                <Trans>Plans from $199</Trans>
              </a>
            </div>
            {signupOpen && (
              <>
                <Input
                  aria-label="Signup email"
                  autoComplete="email"
                  placeholder="Work email"
                  type="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                />
                <Button disabled={busy || !signupEmail} onClick={() => void sendSignupEmail()}>
                  <Trans>Send signup email</Trans>
                </Button>
              </>
            )}
          </>
        ) : checkoutUrl ? (
          <>
            <Button
              disabled={busy}
              onClick={() => {
                window.open(checkoutUrl, "_blank", "noopener,noreferrer");
              }}
            >
              <Trans>Pay $25</Trans>
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                void (async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await afterAuth(client);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Payment status check failed.");
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
            >
              <Trans>I already paid</Trans>
            </Button>
          </>
        ) : (
          <div className="flex gap-2">
            {onConnected ? (
              <Button disabled={busy} onClick={onConnected}>
                <Trans>Continue</Trans>
              </Button>
            ) : null}
            <Button
              disabled={busy}
              onClick={() => {
                void client.signOut();
                setClient(null);
                setStatus("");
                setCheckoutUrl("");
              }}
            >
              <Trans>Sign out</Trans>
            </Button>
          </div>
        )}
        {status && <p>{status}</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}

export function Arch3rTestPanelGate({ enabled, scope }: { enabled: boolean; scope: string }) {
  return enabled && scope !== "space" ? <Arch3rTestPanel /> : null;
}
