// Task A5: the training-role mapping lives on the server (Level 1 sessions) and the client re-exports it.
import { describe, expect, it } from "vitest";
import { resolveTrainingRole, TRAINING_ROLES } from "./roles.ts";
import * as client from "../../../src/pages/Level2/level2Contract";

describe("shared training roles", () => {
  it("is the same function and list the Level 2 host uses", () => {
    expect(client.resolveTrainingRole).toBe(resolveTrainingRole);
    expect(client.TRAINING_ROLES).toBe(TRAINING_ROLES);
  });

  it.each([
    ["Accounts Payable", "finance"], ["Software Developer", "software-engineer"], ["", "general"], [null, "general"],
  ])("%s -> %s", (job, role) => expect(resolveTrainingRole(job)).toBe(role));
});
