import { createTestAuth } from "./arch3r-test-auth";
import { createTestClient, ARCH3R_PUBLISHABLE_KEY, TEST_PROJECT_URL } from "./arch3r-test-client";

/** The same ARCH3R sign-in the provider panel uses. Returns that session's access token. */
export async function arch3rAccessToken(email: string, password: string) {
  const key = import.meta.env.VITE_ARCH3R_TEST_PUBLISHABLE_KEY || ARCH3R_PUBLISHABLE_KEY;
  const auth = createTestAuth(TEST_PROJECT_URL, key);
  const client = createTestClient({
    enabled: true,
    projectUrl: TEST_PROJECT_URL,
    publishableKey: key,
    auth,
  });
  await client.signIn(email, password);
  return client.accessToken();
}
