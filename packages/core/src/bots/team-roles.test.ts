import { describe, expect, it } from "vitest";
import { planTeam, TEAM_ROLES } from "./team-roles.js";

describe("planTeam", () => {
  it("offers a library of roles", () => {
    expect(TEAM_ROLES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(TEAM_ROLES.map((role) => role.id)).size).toBe(TEAM_ROLES.length);
  });

  it("names the missing app and still plans a nightly review", () => {
    const plan = planTeam(["sales", "designer"], [{ kind: "connector", id: "gmail", name: "Gmail" }]);
    expect(plan.bots.map((bot) => bot.name)).toEqual(["Sales", "Designer"]);
    expect(plan.bots[0]?.missing).not.toContain("Gmail");
    expect(plan.bots[0]?.missing).toContain("Sheets");
    expect(plan.bots[1]?.missing).toContain("Drive");
    expect(plan.bots[0]?.instructions).toContain("Team role: Sales");
    expect(plan.bots[0]?.instructions).toContain("👍");
    expect(plan.nightly.crons).toEqual(["0 2 * * *"]);
    expect(plan.nightly.prompt).toContain("save_memory");
    expect(plan.name.endsWith("team")).toBe(true);
  });
});
