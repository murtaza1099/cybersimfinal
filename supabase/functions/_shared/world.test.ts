// Task A4: world model, org roster and token resolver.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  buildRoster, buildWorld, level1SimStart, lookalikeOf, resolveTokens, UnresolvedTokenError,
  type WorldInput,
} from "./world.ts";

const root = path.resolve(__dirname, "../../..");
const fallbacks: { slot: string; fullName: string; firstName: string; jobTitle: string; phone: string }[] =
  JSON.parse(readFileSync(path.join(root, "docs/contracts/fallback-people.json"), "utf8"));
const fallback = (slot: string) => fallbacks.find((f) => f.slot === slot)!;
const fallbackNames = new Set(fallbacks.map((f) => f.fullName));

// Monday 14 Dec 2026, 09:00 in Asia/Karachi (UTC+5).
const SIM_START = new Date("2026-12-14T04:00:00Z");
const PLAYER = "11111111-1111-1111-1111-111111111111";
const base = (over: Partial<WorldInput> = {}): WorldInput => ({
  org: { name: "Acme Ltd" },
  player: { profileId: PLAYER, fullName: "Zara Malik", role: "finance" },
  ...over,
});
const full = (): WorldInput => base({
  org: { name: "Acme Ltd", domain: "Acme.Example", officeCity: "Lahore", timeZone: "Asia/Karachi", emailSuite: "google", chatApp: "Slack" },
  manager: { profileId: "m", fullName: "Hannah Ortiz", jobTitle: "Operations Manager", email: "h.ortiz@acme.example" },
  people: [
    { slot: "ceo", fullName: "Omar Siddiqui", jobTitle: "Chief Executive", phone: "555-0105" },
    { slot: "cfo", profileId: "c", fullName: "Lena  Fischer", jobTitle: " CFO " },
    { slot: "reception", fullName: "Front Desk" },
  ],
  colleagues: [
    { profileId: "c", fullName: "Lena Fischer" }, // already the CFO
    { profileId: PLAYER, fullName: "Zara Malik" }, // the player
    { profileId: "t2", fullName: "Tom Reid", jobTitle: "Analyst" },
    { profileId: "t1", fullName: "Tom Reid" },
    { profileId: "p", fullName: "Priya Shah" },
    { profileId: "blank", fullName: "   " },
  ],
});

describe("buildWorld", () => {
  it("missing manager -> fallback Sam Carter from fallback-people.json", () => {
    const w = buildWorld(base(), SIM_START);
    const sam = fallback("manager");
    expect(sam.fullName).toBe("Sam Carter");
    expect(w.people.manager).toMatchObject({ fullName: sam.fullName, firstName: sam.firstName, phone: sam.phone, emailLocal: "sam.carter" });
    for (const slot of ["ceo", "cfo", "hr_partner", "it_service_desk", "finance_approver"] as const) {
      expect(w.people[slot].fullName).toBe(fallback(slot).fullName);
    }
  });

  it("filled slots use the org's people; phone falls back to the slot's official line", () => {
    const w = buildWorld(full(), SIM_START);
    expect(w.people.manager).toEqual({ fullName: "Hannah Ortiz", firstName: "Hannah", phone: fallback("manager").phone, emailLocal: "h.ortiz" });
    expect(w.people.ceo).toEqual({ fullName: "Omar Siddiqui", firstName: "Omar", phone: "555-0105", emailLocal: "omar.siddiqui" });
    expect(w.people.cfo.fullName).toBe("Lena Fischer");
  });

  it("buildWorld people.* and buildRoster agree for every filled slot", () => {
    const input = full();
    const w = buildWorld(input, SIM_START);
    const roster = buildRoster(input);
    for (const p of roster.filter((r) => r.slot in w.people)) {
      const wp = w.people[p.slot as keyof typeof w.people];
      expect({ fullName: wp.fullName, firstName: wp.firstName }).toEqual({ fullName: p.fullName, firstName: p.firstName });
    }
  });

  it("missing domain -> <slug>.example; given domain is normalised", () => {
    expect(buildWorld(base(), SIM_START).org.domain).toBe("acmeltd.example");
    expect(buildWorld(base({ org: { name: "  " } }), SIM_START).org.domain).toBe("company.example");
    expect(buildWorld(full(), SIM_START).org.domain).toBe("acme.example");
  });

  it("defaults from the world bible", () => {
    const w = buildWorld(base({ player: { profileId: PLAYER } }), SIM_START);
    expect(w.org).toMatchObject({ officeCity: "Head office", timeZone: "Asia/Karachi", emailSuite: "microsoft", chatApp: "Teams" });
    expect(w.player).toEqual({ firstName: "there", displayName: "Employee", role: "general", department: "General" });
    expect(buildWorld(base(), SIM_START).player).toEqual({ firstName: "Zara", displayName: "Zara Malik", role: "finance", department: "Finance" });
  });

  it("simulated clock in the org time zone", () => {
    expect(buildWorld(base(), SIM_START).now).toEqual({ localTime: "09:00", weekday: "Monday", date: "14 December 2026", fiscalQuarter: "Q4" });
    const ny = buildWorld(base({ org: { name: "Acme", timeZone: "America/New_York" } }), SIM_START);
    expect(ny.now).toMatchObject({ localTime: "23:00", weekday: "Sunday" });
  });

  it("age and gender are never read", () => {
    expectTypeOf<WorldInput["player"]>().not.toHaveProperty("age");
    expectTypeOf<WorldInput["player"]>().not.toHaveProperty("gender");
    const player = { profileId: PLAYER, fullName: "Zara Malik" };
    for (const k of ["age", "gender"]) Object.defineProperty(player, k, { get() { throw new Error(`${k} was read`); }, enumerable: true });
    expect(() => buildWorld(base({ player }), SIM_START)).not.toThrow();
    expect(() => buildRoster(base({ player }))).not.toThrow();
  });
});

describe("buildRoster (docs/contracts/level2-shift.md)", () => {
  it("empty org -> no people at all (never a fallback)", () => expect(buildRoster(base())).toEqual([]));

  it("real people only, named slots first, empty slots left out", () => {
    const r = buildRoster(full());
    expect(r.slice(0, 4)).toEqual([
      { slot: "manager", fullName: "Hannah Ortiz", firstName: "Hannah", jobTitle: "Operations Manager" },
      { slot: "ceo", fullName: "Omar Siddiqui", firstName: "Omar", jobTitle: "Chief Executive" },
      { slot: "cfo", fullName: "Lena Fischer", firstName: "Lena", jobTitle: "CFO" },
      { slot: "reception", fullName: "Front Desk", firstName: "Front", jobTitle: "" },
    ]);
    expect(r.some((p) => p.slot === "hr_partner")).toBe(false);
    expect(r.some((p) => fallbackNames.has(p.fullName))).toBe(false);
  });

  it("colleagues: never the player, never someone in a named slot, blank names skipped, sorted by name then id", () => {
    const colleagues = buildRoster(full()).filter((p) => p.slot === "colleague");
    expect(colleagues.map((p) => [p.fullName, p.jobTitle])).toEqual([["Priya Shah", ""], ["Tom Reid", ""], ["Tom Reid", "Analyst"]]);
  });

  it("at most 9 colleagues", () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ profileId: `id${String(i).padStart(2, "0")}`, fullName: `Person ${String.fromCharCode(78 - i)}` }));
    const r = buildRoster(base({ colleagues: many })).filter((p) => p.slot === "colleague");
    expect(r).toHaveLength(9);
    expect(r[0].fullName).toBe("Person A");
  });

  it("the player is left out of named slots too (no call from yourself)", () => {
    const r = buildRoster(base({ people: [{ slot: "cfo", profileId: PLAYER, fullName: "Zara Malik" }], manager: { profileId: PLAYER, fullName: "Zara Malik" } }));
    expect(r).toEqual([]);
  });
});

describe("lookalikeOf", () => {
  it.each(["ggg.com", "acme.example", "northbridge.co.uk", "a.io", "mmm.org"])("%s: differs, ends in .test, deterministic", (d) => {
    const l = lookalikeOf(d);
    expect(l).not.toBe(d);
    expect(l.endsWith(".test")).toBe(true);
    expect(l).toMatch(/^[a-z0-9-]+\.test$/);
    expect(lookalikeOf(d)).toBe(l);
  });
  it("stays recognisable: shares the first letter with the real name", () => expect(lookalikeOf("acme.example")[0]).toBe("a"));
});

describe("resolveTokens", () => {
  const bible = readFileSync(path.join(root, "docs/WORLD_BIBLE.md"), "utf8");
  const section = bible.split(/^## Tokens.*$/m)[1].split(/^## /m)[0];
  const SLOTS = ["manager", "ceo", "cfo", "hr_partner", "it_service_desk", "finance_approver"];
  const bibleTokens = (() => {
    const out = new Set<string>();
    for (const line of section.split(/\r?\n/)) {
      let last = "";
      for (const m of line.matchAll(/`([^`]+)`/g)) {
        const t = m[1];
        if (t.startsWith("{{")) { out.add(t); last = t; }
        else if (t.startsWith(".") && last.startsWith("{{people.")) out.add(last.replace(/\.[a-z_]+\}\}$/, `${t}}}`));
      }
    }
    return [...out].flatMap((t) => (t.includes("<slot>") ? SLOTS.map((s) => t.replace("<slot>", s)) : [t]));
  })();

  it("knows every token in WORLD_BIBLE.md and leaves no {{", () => {
    expect(bibleTokens.length).toBeGreaterThan(25);
    const w = buildWorld(full(), SIM_START);
    const out = resolveTokens({ all: bibleTokens.join(" | ") }, w);
    expect(out.all).not.toContain("{{");
    expect(out.all).toContain("Hannah Ortiz");
    expect(out.all).toContain("Northbridge Supplies");
  });

  it("deep: nested objects and arrays; other values untouched; input not mutated", () => {
    const w = buildWorld(full(), SIM_START);
    const input = { a: ["Hi {{player.first_name}}", 3, null, { b: "{{people.ceo.full_name}} at {{org.name}}" }], ok: true };
    const out = resolveTokens(input, w);
    expect(out).toEqual({ a: ["Hi Zara", 3, null, { b: "Omar Siddiqui at Acme Ltd" }], ok: true });
    expect(input.a[0]).toBe("Hi {{player.first_name}}");
  });

  it("legacy {{org_name}} / {{org_domain}} still resolve", () => {
    const w = buildWorld(full(), SIM_START);
    expect(resolveTokens("{{org_name}} <x@{{org_domain}}>", w)).toBe("Acme Ltd <x@acme.example>");
  });

  it("unknown tokens throw, listing every name", () => {
    const w = buildWorld(base(), SIM_START);
    let err: unknown;
    try { resolveTokens({ a: "{{people.cto.full_name}}", b: ["{{org.secret}}", "{{org.secret}}"] }, w); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(UnresolvedTokenError);
    expect((err as UnresolvedTokenError).tokens).toEqual(["people.cto.full_name", "org.secret"]);
    expect((err as Error).message).toContain("people.cto.full_name");
  });

  it("a stray {{ that is not a token also throws", () => {
    expect(() => resolveTokens("broken {{org.name", buildWorld(base(), SIM_START))).toThrow(UnresolvedTokenError);
  });
});

describe("level1SimStart (WORLD_BIBLE: Level 1 starts 09:00 Monday of the current week, org time zone)", () => {
  const local = (d: Date, tz: string) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  it.each([
    ["Thursday afternoon in Karachi", "2026-12-10T12:00:00Z", "Asia/Karachi", "Monday, 7 December 2026 at 09:00"],
    ["Monday, 06:00 in Karachi (before 09:00)", "2026-12-07T01:00:00Z", "Asia/Karachi", "Monday, 7 December 2026 at 09:00"],
    ["Sunday late in Karachi", "2026-12-13T18:00:00Z", "Asia/Karachi", "Monday, 7 December 2026 at 09:00"],
    ["UTC Sunday is already Monday in Karachi", "2026-12-13T20:00:00Z", "Asia/Karachi", "Monday, 14 December 2026 at 09:00"],
    ["New York, DST week", "2026-03-11T15:00:00Z", "America/New_York", "Monday, 9 March 2026 at 09:00"],
  ])("%s", (_label, at, tz, want) => {
    expect(local(level1SimStart(tz, new Date(at)), tz)).toBe(want);
  });

  it("buildWorld at the sim start reads 09:00 Monday", () => {
    const w = buildWorld({ org: { name: "Acme", timeZone: "Asia/Karachi" }, player: { profileId: "p", fullName: "Sara Khan" } }, level1SimStart("Asia/Karachi", new Date("2026-12-10T12:00:00Z")));
    expect(w.now).toMatchObject({ localTime: "09:00", weekday: "Monday", date: "7 December 2026" });
  });
});

