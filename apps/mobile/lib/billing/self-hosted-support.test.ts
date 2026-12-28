import { beforeEach, describe, expect, it, vi } from "vitest";
import { offerSelfHostedSupportOnce, resetSelfHostedSupportForTests } from "./self-hosted-support";

const native = vi.hoisted(() => ({
  apiBase: "https://chat.example.test",
  alert: vi.fn(),
  openUrl: vi.fn(async (_url: string) => undefined),
}));

vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
}));
vi.mock("react-native", () => ({ Alert: { alert: native.alert } }));
vi.mock("../api/api", () => ({ currentApiBase: () => native.apiBase }));
vi.mock("../api/endpoint", () => ({
  usesCustomApiBase: (url: string) => url !== "https://app.example.test",
}));
vi.mock("../platform/open-url", () => ({ openExternalUrl: native.openUrl }));

describe("self-hosted support offer", () => {
  beforeEach(() => {
    native.alert.mockClear();
    native.openUrl.mockClear();
    resetSelfHostedSupportForTests();
  });

  it("never asks for support or a donation", async () => {
    await expect(offerSelfHostedSupportOnce(() => true)).resolves.toBe(false);
    expect(native.alert).not.toHaveBeenCalled();
    expect(native.openUrl).not.toHaveBeenCalled();
  });
});
