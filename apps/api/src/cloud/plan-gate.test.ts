import { describe, expect, it } from "vitest";
import { emailGateAllows, planAllows } from "./plan-gate.js";

describe("cloud plan gate", () => {
  const now = new Date("2027-01-01T00:00:00Z");

  it("allows an in-period active or trialing subscription", () => {
    expect(planAllows({ status: "active", periodEnd: "2027-02-01T00:00:00Z" }, now)).toBe(true);
    expect(planAllows({ status: "trialing", periodEnd: "2027-01-08T00:00:00Z" }, now)).toBe(true);
  });

  it("fails closed when the plan lapsed, is missing a period, or the gate secret is empty", () => {
    expect(planAllows({ status: "active", periodEnd: "2026-12-01T00:00:00Z" }, now)).toBe(false);
    expect(planAllows({ status: "canceled", periodEnd: "2027-02-01T00:00:00Z" }, now)).toBe(false);
    expect(planAllows({ status: "active", periodEnd: null }, now)).toBe(false);
    expect(emailGateAllows("secret", "")).toBe(false);
    expect(emailGateAllows("secret", "secret")).toBe(true);
    expect(emailGateAllows(null, "secret")).toBe(false);
  });
});
