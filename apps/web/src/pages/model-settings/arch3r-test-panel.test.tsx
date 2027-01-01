// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
vi.mock("./arch3r-test-auth", () => ({ createTestAuth: vi.fn() }));
vi.mock("../../lib/query/space-rpc", () => ({
  useSpaceRpc: () => ({ models: { connect: vi.fn() } }),
}));
vi.mock("../../lib/query/query", () => ({
  useSpaceQueries: () => ({
    models: { credentials: { queryKey: () => ["credentials"] }, list: { queryKey: () => ["list"] } },
  }),
}));
import { ModelConnectInputSchema } from "@rakazo/contracts";
import { Arch3rTestPanelGate } from "./arch3r-test-panel";

it("saves the hosted session as an account-scoped ARCH3R connection", () => {
  expect(
    ModelConnectInputSchema.safeParse({
      provider: "arch3r",
      apiKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.sig",
      modelId: "meta/muse-spark-1.3",
      makeDefault: false,
      scope: "user",
    }).success,
  ).toBe(false);
  expect(
    ModelConnectInputSchema.safeParse({
      provider: "arch3r",
      apiKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.sig",
      modelId: "meta/muse-spark-1.3",
      label: "ARCH3R",
      makeDefault: false,
      scope: "account",
      credentialId: null,
    }).success,
  ).toBe(true);
});

it("shows the test panel only when enabled outside space settings, without configuration inputs", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const tree = (node: ReactNode) => (
    <QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>
  );
  await act(async () => root.render(tree(<Arch3rTestPanelGate enabled={false} scope="user" />)));
  expect(host.textContent).not.toContain("ARCH3R TEST");
  await act(async () => root.render(tree(<Arch3rTestPanelGate enabled scope="space" />)));
  expect(host.textContent).not.toContain("ARCH3R TEST");
  await act(async () => root.render(tree(<Arch3rTestPanelGate enabled scope="user" />)));
    expect(host.textContent).toContain("ARCH3R");
    expect(host.textContent).toContain("Sign up");
  expect(host.querySelector('[aria-label="Supabase project URL"]')).toBeNull();
  expect(host.querySelector('[aria-label="Publishable key"]')).toBeNull();
  await act(async () => root.unmount());
});
