import { describe, expect, it } from "vitest";
import { channelOf, rateLevel1, ratingOf, skillSeeds } from "./ratings.ts";

describe("Level 1 ratings (L1-POLISH phase 1)", () => {
  it("maps every medium to a channel", () => {
    expect(channelOf("PC_EMAIL")).toBe("email");
    expect(channelOf("PC_POPUP")).toBe("web");
    expect(channelOf("DOOR_VISITOR")).toBe("in_person");
    expect(channelOf("MOBILE_CALL")).toBe("phone");
    expect(channelOf(undefined)).toBeNull();
  });

  it("rates weak email low and strong in-person high, per family and per channel; legit items do not count", () => {
    const r = rateLevel1([
      { family: "brand_phish", medium: "PC_EMAIL", isAttack: true, grade: "unsafe" },
      { family: "bec", medium: "PC_EMAIL", isAttack: true, grade: "timeout" },
      { family: "qr", medium: "PC_EMAIL", isAttack: true, grade: "partial" },
      { family: "tailgating", medium: "DOOR_VISITOR", isAttack: true, grade: "safe" },
      { family: "pretext", medium: "NPC_DIALOGUE", isAttack: true, grade: "safe" },
      { family: "brand_phish", medium: "PC_EMAIL", isAttack: false, grade: "safe" },
    ]);
    expect(r.channels).toEqual({ email: "low", in_person: "high" });
    expect(r.families).toEqual({ brand_phish: "low", bec: "low", qr: "medium", tailgating: "high", pretext: "high" });
    expect(ratingOf(r.channels.email!)).toBe("easy");
    expect(ratingOf(r.channels.in_person!)).toBe("hard");
    expect(skillSeeds(r)).toContainEqual({ family: "channel:email", difficulty: "low" });
    expect(skillSeeds(r)).toContainEqual({ family: "tailgating", difficulty: "high" });
  });
});
