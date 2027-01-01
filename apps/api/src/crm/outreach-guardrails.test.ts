import { describe, expect, it } from "vitest";
import { assertCanSend, shouldPauseDomain, warmupCap } from "./outreach-guardrails.js";

const ready = {
  fromAddress: "maya@arch3rtech.com",
  domainStatus: "active" as const,
  dnsOk: true,
  sentToday: 0,
};

describe("outreach guardrails", () => {
  it("blocks the main domain", () => {
    const decision = assertCanSend({ ...ready, fromAddress: "maya@arch3raimarketingandmedia.com" });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.reason).toMatch(/main domain/);
  });

  it("blocks a domain that is not one of the lookalikes", () => {
    const decision = assertCanSend({ ...ready, fromAddress: "maya@gmail.com" });
    expect(decision.ok).toBe(false);
  });

  it("blocks a suppressed contact and a domain that is over its cap", () => {
    expect(assertCanSend({ ...ready, suppressed: true }).ok).toBe(false);
    expect(assertCanSend({ ...ready, sentToday: 30 }).ok).toBe(false);
  });

  it("keeps a warming domain on the first-week cap", () => {
    const now = new Date("2027-01-08T00:00:00Z");
    const started = new Date("2027-01-03T00:00:00Z");
    expect(warmupCap(started, now)).toBe(10);
    expect(assertCanSend({ ...ready, domainStatus: "warming", warmupStartedAt: started, now, sentToday: 10 }).ok).toBe(false);
  });

  it("pauses a domain at a 3% bounce rate and when DNS fails", () => {
    expect(shouldPauseDomain({ sent: 100, hardBounces: 3, complaints: 0, dnsOk: true })).toMatch(/2%/);
    expect(shouldPauseDomain({ sent: 100, hardBounces: 0, complaints: 0, dnsOk: false })).toMatch(/DNS/);
    expect(shouldPauseDomain({ sent: 100, hardBounces: 1, complaints: 0, dnsOk: true })).toBeNull();
  });
});
