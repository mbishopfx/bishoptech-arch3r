import { describe, expect, it } from "vitest";
import { authorizeTestTrial, parseTestCompletion } from "./policy.js";

describe("managed test policy", () => {
  const now = new Date("2026-01-08T00:00:00Z");
  const identity = {
    subject: "hosted-user",
    email: "bishop@arch3raimarketingandmedia.com",
    emailVerified: true,
  };
  const trial = {
    subject: "hosted-user",
    startedAt: new Date("2026-01-01T00:00:00Z"),
    availableMicros: 25_000_000n,
  };

  it("admits only the verified hosted identity bound to the trial", () => {
    expect(authorizeTestTrial(identity, trial, now)).toBe(true);
    expect(authorizeTestTrial({ ...identity, emailVerified: false }, trial, now)).toBe(false);
    expect(authorizeTestTrial({ ...identity, email: "other@example.com" }, trial, now)).toBe(false);
    expect(authorizeTestTrial({ ...identity, subject: "other" }, trial, now)).toBe(false);
    expect(authorizeTestTrial(null, trial, now)).toBe(false);
  });

  it("fails closed for expired, future, invalid or depleted trials", () => {
    expect(authorizeTestTrial(identity, trial, new Date("2026-01-15T00:00:00Z"))).toBe(false);
    expect(authorizeTestTrial(identity, trial, new Date("2025-12-31T00:00:00Z"))).toBe(false);
    expect(authorizeTestTrial(identity, { ...trial, startedAt: new Date(NaN) }, now)).toBe(false);
    expect(authorizeTestTrial(identity, { ...trial, availableMicros: 0n }, now)).toBe(false);
    expect(authorizeTestTrial(identity, null, now)).toBe(false);
  });

  it("accepts only bounded text requests for the test model", () => {
    const request = {
      model: "meta/muse-spark-1.3",
      messages: [{ role: "user", content: "hello" }],
      max_tokens: 100,
    };
    expect(parseTestCompletion(request)).toEqual(request);
    for (const bad of [
      { ...request, model: "other" },
      { ...request, max_tokens: 4097 },
      { ...request, tools: [] },
      { ...request, stream: true },
      { ...request, messages: [{ role: "user", content: [{ type: "image_url" }] }] },
      { ...request, messages: [{ role: "tool", content: "x" }] },
      { ...request, messages: [{ role: "user", content: "x".repeat(65537) }] },
    ])
      expect(() => parseTestCompletion(bad)).toThrow();
  });
});
