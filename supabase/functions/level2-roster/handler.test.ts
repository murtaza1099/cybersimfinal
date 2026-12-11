// Task A4: Level 2 org roster for the signed-in player (docs/contracts/level2-shift.md, org block).
import { describe, expect, it } from "vitest";
import { handleRoster, type RosterDeps } from "./handler.ts";
import type { WorldInput } from "../_shared/world.ts";

const ME = "11111111-1111-1111-1111-111111111111";
const input: WorldInput = {
  org: { name: "Acme Ltd", domain: "acme.example" },
  player: { profileId: ME, fullName: "Zara Malik" },
  manager: { profileId: "m", fullName: "Hannah Ortiz", jobTitle: "Operations Manager" },
  people: [{ slot: "ceo", fullName: "Omar Siddiqui", jobTitle: "Chief Executive", phone: "555-0105" }],
  colleagues: [{ profileId: ME, fullName: "Zara Malik" }, { profileId: "t", fullName: "Tom Reid", jobTitle: "Analyst" }],
};
const deps = (over: Partial<RosterDeps> = {}): RosterDeps => ({
  userIdFrom: async (req) => (req.headers.get("authorization") === "Bearer good" ? ME : null),
  loadWorldInput: async (id) => (id === ME ? input : null),
  ...over,
});
const req = (auth?: string, method = "POST") =>
  new Request("http://x/level2-roster", { method, headers: auth ? { authorization: auth } : {} });

describe("level2-roster", () => {
  it("returns only the org block: name, domain and real people", async () => {
    const res = await handleRoster(req("Bearer good"), deps());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      org: {
        name: "Acme Ltd",
        domain: "acme.example",
        people: [
          { slot: "manager", fullName: "Hannah Ortiz", firstName: "Hannah", jobTitle: "Operations Manager" },
          { slot: "ceo", fullName: "Omar Siddiqui", firstName: "Omar", jobTitle: "Chief Executive" },
          { slot: "colleague", fullName: "Tom Reid", firstName: "Tom", jobTitle: "Analyst" },
        ],
      },
    });
  });

  it("never sends phones, emails, profile ids or fallbacks", async () => {
    const text = await (await handleRoster(req("Bearer good"), deps())).text();
    for (const leak of ["555-", "@", '"m"', "profileId", "Sam Carter", "Daniel Reyes"]) expect(text).not.toContain(leak);
  });

  it("an org with nobody filled in -> empty people, domain from the name", async () => {
    const res = await handleRoster(req("Bearer good"), deps({ loadWorldInput: async () => ({ org: { name: "Acme Ltd" }, player: { profileId: ME } }) }));
    expect(await res.json()).toEqual({ org: { name: "Acme Ltd", domain: "acmeltd.example", people: [] } });
  });

  it("no or bad token -> 401; signed in without an org -> 403", async () => {
    expect((await handleRoster(req(), deps())).status).toBe(401);
    expect((await handleRoster(req("Bearer bad"), deps())).status).toBe(401);
    expect((await handleRoster(req("Bearer good"), deps({ loadWorldInput: async () => null }))).status).toBe(403);
  });

  it("load errors -> 500 without details; OPTIONS answers CORS", async () => {
    const res = await handleRoster(req("Bearer good"), deps({ loadWorldInput: async () => { throw new Error("db password=secret"); } }));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("secret");
    const opt = await handleRoster(req(undefined, "OPTIONS"), deps());
    expect(opt.headers.get("Access-Control-Allow-Headers")).toContain("authorization");
  });
});
