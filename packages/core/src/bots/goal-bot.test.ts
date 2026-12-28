import { describe, expect, it } from "vitest";
import { planGoalBot } from "./goal-bot.js";

describe("planGoalBot", () => {
  it("builds three outreach routines from the tools that are actually connected", () => {
    const plan = planGoalBot("We want this one for outreach", [
      { kind: "connector", id: "gmail", name: "Gmail" },
      { kind: "app", id: "sheets", name: "Sheets" },
      { kind: "vault", id: "instagram", name: "Instagram" },
    ]);
    expect(plan.routines).toHaveLength(3);
    expect(plan.routines.map((routine) => routine.name)).toEqual([
      "Draft outreach",
      "Pick the next leads",
      "Draft the social step",
    ]);
    expect(plan.instructions).toContain("Gmail");
    expect(plan.instructions).toContain("Sheets");
    expect(plan.instructions).toContain("Instagram");
    expect(plan.instructions).not.toContain("password");
    for (const routine of plan.routines) {
      expect(routine.prompt.toLowerCase()).toMatch(/do not (send|add|publish)/);
      expect(routine.crons).toHaveLength(1);
    }
  });

  it("still returns three routines when nothing is connected", () => {
    const plan = planGoalBot("Keep the pipeline moving", []);
    expect(plan.routines).toHaveLength(3);
    expect(plan.instructions).toContain("Nothing is connected yet");
    expect(plan.name).toBe("Keep The Pipeline Moving");
  });
});
