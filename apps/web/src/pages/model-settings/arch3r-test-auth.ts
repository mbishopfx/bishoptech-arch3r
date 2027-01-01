import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { validateTestConfig } from "./arch3r-test-client";

export function createTestAuth(
  projectUrl: string,
  key: string,
  fetcher: typeof fetch = fetch,
): SupabaseClient["auth"] {
  validateTestConfig(projectUrl, key);
  return createClient(projectUrl, key, {
    auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
    global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => fetcher(input, { ...init, redirect: "error", cache: "no-store" }) },
  }).auth;
}
