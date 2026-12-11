import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseFallbackPeople, FALLBACK_SLOTS } from "./fallbackPeople";

const root = path.resolve(__dirname, "../..");
const bible = readFileSync(path.join(root, "docs/WORLD_BIBLE.md"), "utf8");
const jsonPath = path.join(root, "docs/contracts/fallback-people.json");
// Edge Functions can only bundle files inside supabase/functions, so they read a generated copy.
const functionsCopyPath = path.join(root, "supabase/functions/_shared/fallback-people.json");

describe("fallback people", () => {
  it("docs/contracts/fallback-people.json matches the WORLD_BIBLE.md table (run npm run world:fallbacks)", () => {
    const json = JSON.parse(readFileSync(jsonPath, "utf8"));
    expect(json).toEqual(parseFallbackPeople(bible));
  });

  it("supabase/functions/_shared/fallback-people.json is byte-identical to the contract copy", () => {
    expect(readFileSync(functionsCopyPath, "utf8")).toBe(readFileSync(jsonPath, "utf8"));
  });

  it("has every slot once, with names and an official 555-0100..0149 phone", () => {
    const people = parseFallbackPeople(bible);
    expect(people.map((p) => p.slot)).toEqual([...FALLBACK_SLOTS]);
    for (const p of people) {
      expect(p.fullName).not.toBe("");
      expect(p.firstName).not.toBe("");
      expect(p.phone).toMatch(/^555-01[0-4]\d$/);
    }
    expect(new Set(people.map((p) => p.phone)).size).toBe(people.length);
  });

  it("rejects a table with a missing slot", () => {
    const broken = bible.replace(/^\| cfo \|.*\r?\n/m, "");
    expect(() => parseFallbackPeople(broken)).toThrow(/cfo/);
  });
});
