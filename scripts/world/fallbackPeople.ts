// Generates docs/contracts/fallback-people.json from the "Fallback people" table in docs/WORLD_BIBLE.md.
// Run: npm run world:fallbacks. Also writes supabase/functions/_shared/fallback-people.json: Edge Functions can only
// bundle files inside supabase/functions (the local runtime mounts only that folder). Unity copies the contract file in D4.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const FALLBACK_SLOTS = [
  "manager", "ceo", "cfo", "hr_partner", "it_service_desk", "finance_approver", "reception",
] as const;
export type FallbackSlot = (typeof FALLBACK_SLOTS)[number];

export interface FallbackPerson {
  slot: FallbackSlot;
  fullName: string;
  firstName: string;
  jobTitle: string;
  phone: string;
}

export function parseFallbackPeople(markdown: string): FallbackPerson[] {
  const section = markdown.split(/^## Fallback people.*$/m)[1]?.split(/^## /m)[0];
  if (!section) throw new Error("WORLD_BIBLE.md: '## Fallback people' section not found");
  const rows = section
    .split("\n")
    .filter((l) => l.startsWith("|") && !/^\|\s*-/.test(l))
    .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
  const [header, ...body] = rows;
  if (header?.join("|") !== "Slot|Full name|First name|Job title|Phone") {
    throw new Error(`WORLD_BIBLE.md: unexpected fallback table header: ${header?.join(" | ")}`);
  }
  const bySlot = new Map(body.map(([slot, fullName, firstName, jobTitle, phone]) => [slot, { fullName, firstName, jobTitle, phone }]));
  const unknown = [...bySlot.keys()].filter((s) => !(FALLBACK_SLOTS as readonly string[]).includes(s));
  if (unknown.length) throw new Error(`WORLD_BIBLE.md: unknown fallback slot(s): ${unknown.join(", ")}`);
  return FALLBACK_SLOTS.map((slot) => {
    const row = bySlot.get(slot);
    if (!row) throw new Error(`WORLD_BIBLE.md: fallback slot missing: ${slot}`);
    return { slot, ...row };
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const people = parseFallbackPeople(readFileSync(path.join(root, "docs/WORLD_BIBLE.md"), "utf8"));
  const json = JSON.stringify(people, null, 2) + "\n";
  for (const out of ["docs/contracts/fallback-people.json", "supabase/functions/_shared/fallback-people.json"]) {
    writeFileSync(path.join(root, out), json);
  }
  console.log(`wrote ${people.length} fallback people to docs/contracts and supabase/functions/_shared`);
}
