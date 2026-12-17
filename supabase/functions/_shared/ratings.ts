// L1-POLISH Phase 1: Level 1 sets the starting difficulty of Level 2.
// From the graded Level 1 attacks the server rates each attack family and each channel low | medium | high
// (shown as easy | medium | hard) and seeds skill_state with them. Family rows use the family id; channel rows use
// "channel:<channel>". The Level 2 composer reads a record's family row first, then its channel row, then the band.
import type { Difficulty, Grade } from "./scoring.ts";

export type Channel = "email" | "chat" | "web" | "sms" | "phone" | "in_person" | "usb";
export type Rating = "easy" | "medium" | "hard";

export const CHANNEL_PREFIX = "channel:";
export const channelKey = (c: Channel) => `${CHANNEL_PREFIX}${c}`;

const MEDIUM_CHANNEL: Record<string, Channel> = {
  PC_EMAIL: "email",
  PC_CHAT: "chat",
  PC_BROWSER: "web",
  PC_POPUP: "web",
  SMS: "sms",
  PHONE_CALL: "phone",
  MOBILE_CALL: "phone",
  DOOR_VISITOR: "in_person",
  NPC_DIALOGUE: "in_person",
  USB: "usb",
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  email: "Email", chat: "Chat", web: "Web", sms: "Text message", phone: "Phone call", in_person: "In person", usb: "USB",
};

/** The channel a record arrives on: its first beat's medium. */
export function channelOf(medium: string | null | undefined): Channel | null {
  return (medium && MEDIUM_CHANNEL[medium]) || null;
}

export const ratingOf = (d: Difficulty): Rating => (d === "high" ? "hard" : d === "medium" ? "medium" : "easy");

export interface RatedItem { family: string | null; medium: string | null; isAttack: boolean; grade: Grade }
export interface Ratings { families: Record<string, Difficulty>; channels: Partial<Record<Channel, Difficulty>> }

const CREDIT: Record<Grade, number> = { safe: 1, partial: 0.5, unsafe: 0, overcautious: 0, timeout: 0 };

/** Mean credit ≥ 0.75 → high, ≥ 0.4 → medium, else low. Only attacks count: they show where the player is weak. */
export function difficultyFor(credits: number[]): Difficulty {
  const mean = credits.reduce((a, b) => a + b, 0) / credits.length;
  return mean >= 0.75 ? "high" : mean >= 0.4 ? "medium" : "low";
}

export function rateLevel1(items: RatedItem[]): Ratings {
  const fam = new Map<string, number[]>();
  const chan = new Map<Channel, number[]>();
  for (const it of items) {
    if (!it.isAttack) continue;
    const c = CREDIT[it.grade];
    if (it.family) fam.set(it.family, [...(fam.get(it.family) ?? []), c]);
    const ch = channelOf(it.medium);
    if (ch) chan.set(ch, [...(chan.get(ch) ?? []), c]);
  }
  return {
    families: Object.fromEntries([...fam].map(([f, cs]) => [f, difficultyFor(cs)])),
    channels: Object.fromEntries([...chan].map(([ch, cs]) => [ch, difficultyFor(cs)])),
  };
}

/** skill_state rows to seed: one per family, one per channel. */
export function skillSeeds(r: Ratings): { family: string; difficulty: Difficulty }[] {
  return [
    ...Object.entries(r.families).map(([family, difficulty]) => ({ family, difficulty })),
    ...Object.entries(r.channels).map(([ch, difficulty]) => ({ family: channelKey(ch as Channel), difficulty: difficulty as Difficulty })),
  ];
}
