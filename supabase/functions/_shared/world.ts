// Task A4: the player's world (org, people, simulated clock), the Level 2 org roster and the {{token}} resolver.
// Pure; runs in Edge Functions (Deno) and Vitest. Tokens and fallbacks: docs/WORLD_BIBLE.md.
// Fallback people come only from fallback-people.json, a generated copy of docs/contracts/fallback-people.json
// (npm run world:fallbacks; scripts/world/fallbackPeople.test.ts keeps both identical).
import fallbackPeople from "./fallback-people.json" with { type: "json" };

export type Role = "general" | "finance" | "hr" | "it" | "software-engineer" | "exec";
export type WorldSlot = "manager" | "ceo" | "cfo" | "hr_partner" | "it_service_desk" | "finance_approver";
export type NamedSlot = "ceo" | "cfo" | "hr_partner" | "it_service_desk" | "finance_approver" | "reception";
export type EmailSuite = "microsoft" | "google";
export type ChatApp = "Teams" | "Slack" | "Google Chat";

/** A real person from the org. Privacy (WORLD_BIBLE.md): no age, gender or other personal fields exist here. */
export interface WorldPersonInput {
  profileId?: string | null;
  fullName: string;
  jobTitle?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface WorldInput {
  org: {
    name: string;
    domain?: string | null;
    officeCity?: string | null;
    timeZone?: string | null;
    emailSuite?: EmailSuite | null;
    chatApp?: ChatApp | null;
  };
  player: { profileId: string; fullName?: string | null; department?: string | null; role?: Role | null };
  /** From profiles.manager_id. */
  manager?: WorldPersonInput | null;
  /** From organization_people (one row per slot). */
  people?: (WorldPersonInput & { slot: NamedSlot })[];
  /** Other profiles in the player's org. */
  colleagues?: (WorldPersonInput & { profileId: string })[];
}

export interface WorldPerson { fullName: string; firstName: string; phone: string; emailLocal: string }

export interface WorldState {
  org: { name: string; domain: string; lookalikeDomain: string; officeCity: string; timeZone: string; emailSuite: EmailSuite; chatApp: ChatApp };
  player: { firstName: string; displayName: string; role: Role; department: string };
  people: Record<WorldSlot, WorldPerson>;
  now: { localTime: string; weekday: string; date: string; fiscalQuarter: string };
}

export interface RosterPerson {
  slot: WorldSlot | "reception" | "colleague";
  fullName: string;
  firstName: string;
  jobTitle: string;
}

interface FallbackPerson { slot: string; fullName: string; firstName: string; jobTitle: string; phone: string }
const FALLBACKS = fallbackPeople as FallbackPerson[];

export const WORLD_SLOTS: readonly WorldSlot[] = ["manager", "ceo", "cfo", "hr_partner", "it_service_desk", "finance_approver"];
const ROSTER_SLOTS: readonly (WorldSlot | "reception")[] = [...WORLD_SLOTS, "reception"];
export const MAX_COLLEAGUES = 9;
const DEFAULT_TIME_ZONE = "Asia/Karachi";
const ROLE_LABEL: Record<Role, string> = {
  general: "General", finance: "Finance", hr: "HR", it: "IT", "software-engineer": "Engineering", exec: "Executive",
};
const VENDOR = { name: "Northbridge Supplies", contact: "Megan Patel" };

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const firstWord = (s: string) => s.split(" ")[0] ?? "";

function fallbackFor(slot: string): FallbackPerson {
  const f = FALLBACKS.find((p) => p.slot === slot);
  if (!f) throw new Error(`fallback-people.json has no slot ${slot}`);
  return f;
}

/** Same rule as the Level 2 client used: lower-case letters and digits of the org name. */
function slugDomain(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24) || "company";
  return `${slug}.example`;
}

function emailLocalOf(p: { fullName: string; email?: string | null }): string {
  const fromEmail = clean(p.email).toLowerCase().split("@")[0];
  if (fromEmail) return fromEmail;
  return p.fullName.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, "").trim().split(/\s+/).join(".") || "contact";
}

/** Real people for every slot that has one, then colleagues. Never fallbacks, never the player. */
export function buildRoster(input: WorldInput): RosterPerson[] {
  const player = input.player.profileId;
  const isPlayer = (p: { profileId?: string | null }) => !!p.profileId && p.profileId === player;
  const bySlot = new Map<string, WorldPersonInput>();
  if (input.manager && !isPlayer(input.manager)) bySlot.set("manager", input.manager);
  for (const p of input.people ?? []) if (!isPlayer(p) && !bySlot.has(p.slot)) bySlot.set(p.slot, p);

  const out: RosterPerson[] = [];
  const taken = new Set<string>([player]);
  for (const slot of ROSTER_SLOTS) {
    const p = bySlot.get(slot);
    const fullName = clean(p?.fullName);
    if (!p || !fullName) continue;
    out.push({ slot, fullName, firstName: firstWord(fullName), jobTitle: clean(p.jobTitle) });
    if (p.profileId) taken.add(p.profileId);
  }

  const colleagues = (input.colleagues ?? [])
    .filter((c) => !taken.has(c.profileId) && clean(c.fullName))
    .map((c) => ({ id: c.profileId, fullName: clean(c.fullName), jobTitle: clean(c.jobTitle) }))
    .sort((a, b) => (a.fullName < b.fullName ? -1 : a.fullName > b.fullName ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, MAX_COLLEAGUES);
  for (const c of colleagues) out.push({ slot: "colleague", fullName: c.fullName, firstName: firstWord(c.fullName), jobTitle: c.jobTitle });
  return out;
}

function clockIn(timeZone: string, at: Date): WorldState["now"] {
  const part = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone, ...opts }).format(at);
  const month = Number(new Intl.DateTimeFormat("en-GB", { timeZone, month: "numeric" }).format(at));
  return {
    localTime: part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    weekday: part({ weekday: "long" }),
    date: part({ day: "numeric", month: "long", year: "numeric" }),
    // Calendar quarters; org fiscal years are not modelled yet.
    fiscalQuarter: `Q${Math.floor((month - 1) / 3) + 1}`,
  };
}

function validTimeZone(tz: string | null | undefined): string {
  const t = clean(tz);
  if (!t) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: t });
    return t;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/** The calendar date (YYYY-MM-DD) at instant `at` in the org's time zone (default Asia/Karachi). Task D3: one shift per date. */
export function orgDate(timeZone: string | null | undefined, at: Date): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: validTimeZone(timeZone), year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Offset (ms) of `timeZone` from UTC at instant `at`. */
function offsetAt(timeZone: string, at: number): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(at / 1000) * 1000;
}

/** WORLD_BIBLE time rule: the Level 1 sim clock starts at 09:00 on Monday of the current week, in the org's time zone. */
export function level1SimStart(timeZone: string, at: Date): Date {
  const tz = validTimeZone(timeZone);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", weekday: "short" })
    .formatToParts(at).map((x) => [x.type, x.value]));
  const back = (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday));
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day - back, 9, 0); // 09:00 Monday as if it were UTC
  let t = wall - offsetAt(tz, wall);
  t = wall - offsetAt(tz, t); // second pass settles a DST change between the two instants
  return new Date(t);
}

export function buildWorld(input: WorldInput, simStart: Date): WorldState {
  const name = clean(input.org.name);
  const domain = clean(input.org.domain).toLowerCase() || slugDomain(name);
  const timeZone = validTimeZone(input.org.timeZone);
  const role: Role = input.player.role ?? "general";
  const playerName = clean(input.player.fullName);

  // Named slots agree with buildRoster by construction: same people, same names.
  const roster = new Map(buildRoster(input).map((p) => [p.slot, p]));
  const source = new Map<string, WorldPersonInput>();
  if (input.manager) source.set("manager", input.manager);
  for (const p of input.people ?? []) if (!source.has(p.slot)) source.set(p.slot, p);

  const people = {} as Record<WorldSlot, WorldPerson>;
  for (const slot of WORLD_SLOTS) {
    const fb = fallbackFor(slot);
    const real = roster.get(slot);
    if (real) {
      const src = source.get(slot);
      people[slot] = {
        fullName: real.fullName,
        firstName: real.firstName,
        phone: clean(src?.phone) || fb.phone,
        emailLocal: emailLocalOf({ fullName: real.fullName, email: src?.email }),
      };
    } else {
      people[slot] = { fullName: fb.fullName, firstName: fb.firstName, phone: fb.phone, emailLocal: emailLocalOf(fb) };
    }
  }

  return {
    org: {
      name,
      domain,
      lookalikeDomain: lookalikeOf(domain),
      officeCity: clean(input.org.officeCity) || "Head office",
      timeZone,
      emailSuite: input.org.emailSuite ?? "microsoft",
      chatApp: input.org.chatApp ?? "Teams",
    },
    player: {
      firstName: playerName ? firstWord(playerName) : "there",
      displayName: playerName || "Employee",
      role,
      department: clean(input.player.department) || ROLE_LABEL[role],
    },
    people,
    now: clockIn(timeZone, simStart),
  };
}

const HOMOGLYPH: Record<string, string> = { o: "0", l: "1", i: "l", m: "rn", w: "vv", e: "3", s: "5" };

/** Deterministic look-alike of the org's first domain label, always under the reserved .test TLD. */
export function lookalikeOf(domain: string): string {
  const label = clean(domain).toLowerCase().split(".")[0].replace(/[^a-z0-9-]/g, "") || "company";
  for (let i = 1; i < label.length; i++) {
    const sub = HOMOGLYPH[label[i]];
    if (sub) return `${label.slice(0, i)}${sub}${label.slice(i + 1)}.test`;
  }
  // Nothing to swap: double the middle character (ggg -> gggg, a -> aa).
  const mid = Math.floor(label.length / 2);
  return `${label.slice(0, mid)}${label[mid] ?? label[0]}${label.slice(mid)}.test`;
}

export class UnresolvedTokenError extends Error {
  constructor(public readonly tokens: string[]) {
    super(`Unresolved tokens: ${tokens.join(", ")}`);
    this.name = "UnresolvedTokenError";
  }
}

function tokenValue(token: string, w: WorldState): string | undefined {
  const [head, a, b] = token.split(".");
  switch (head) {
    case "org_name": return a === undefined ? w.org.name : undefined; // legacy
    case "org_domain": return a === undefined ? w.org.domain : undefined; // legacy
    case "org":
      return ({ name: w.org.name, domain: w.org.domain, lookalike_domain: w.org.lookalikeDomain, office_city: w.org.officeCity,
        email_suite: w.org.emailSuite, chat_app: w.org.chatApp } as Record<string, string>)[a];
    case "player":
      return ({ first_name: w.player.firstName, display_name: w.player.displayName, department: w.player.department,
        role: w.player.role } as Record<string, string>)[a];
    case "people": {
      const p = (w.people as Record<string, WorldPerson | undefined>)[a];
      if (!p || token.split(".").length !== 3) return undefined;
      return ({ full_name: p.fullName, first_name: p.firstName, email_local: p.emailLocal, phone: p.phone } as Record<string, string>)[b];
    }
    case "now":
      return ({ local_time: w.now.localTime, weekday: w.now.weekday, date: w.now.date, fiscal_quarter: w.now.fiscalQuarter } as Record<string, string>)[a];
    case "vendor":
      return a === "primary" ? (VENDOR as Record<string, string>)[b] : undefined;
    default:
      return undefined;
  }
}

/** Deep-replaces {{tokens}} in every string. Throws UnresolvedTokenError listing every unknown token (or stray "{{"). */
export function resolveTokens<T>(value: T, world: WorldState): T {
  const unknown = new Set<string>();
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      const out = v.replace(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g, (m, token: string) => {
        const r = tokenValue(token, world);
        if (r === undefined) { unknown.add(token); return m; }
        return r;
      });
      if (unknown.size === 0 && out.includes("{{")) unknown.add(out.slice(out.indexOf("{{"), out.indexOf("{{") + 24));
      return out;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const out = walk(value) as T;
  if (unknown.size) throw new UnresolvedTokenError([...unknown]);
  return out;
}
