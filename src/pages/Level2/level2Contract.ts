/**
 * Host side of the CyberSim Level 2 (Unity WebGL) bridge, contract v1.
 * Pure functions only, so every rule below is unit-tested without a browser.
 *
 * Unity -> host:  cybersim:ready | pack-ack | result | session-end | error
 * Host -> Unity:  cybersim:pack | result-ack | session-end-ack
 */

import { level2SaveKey, resolveTrainingRole, TRAINING_ROLES, type TrainingRole } from '../../../supabase/functions/_shared/roles';

// Training roles and the save key live with the server (Tasks A5, D3); re-exported so existing imports keep working.
export { level2SaveKey, resolveTrainingRole, TRAINING_ROLES, type TrainingRole };

export const LEVEL2_BASE_PATH = '/level2/';
export const LEVEL2_FRAME_URL = `${LEVEL2_BASE_PATH}index.html`;
export const PACK_ACK_TIMEOUT_MS = 15_000;

export interface PackContext {
  userId: string;
  displayName: string;
  email: string;
  orgName: string;
  role: TrainingRole;
  /** Unique per launch. */
  sessionId: string;
}

/** Server shifts (Task D3) only with VITE_LEVEL2_SERVER_SHIFTS=true: spec §10a keeps Level 2 on the static packs until
 *  the bank packs pass Unity's checker and the role playthroughs (D4, E1). */
export const level2ServerShifts = (env: Record<string, unknown>): boolean => env.VITE_LEVEL2_SERVER_SHIFTS === 'true';

type InvokeFn = (name: string, options: { method: 'POST'; body?: unknown }) => Promise<{ data: unknown; error: unknown }>;

const SHIFT_ERRORS: Record<string, string> = {
  level2_locked: 'Finish Level 1 first to unlock your daily shift.',
  no_org: 'Your account is not linked to an organisation yet. Ask your administrator.',
  no_profile: 'Your account is not set up yet. Ask your administrator.',
  content_unavailable: "Today's shift is not available yet. Try again later.",
};

const START_RETRY_MS = [1000, 2000, 4000];
const sleep = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

/**
 * Today's shift pack from level2-shift/start (docs/contracts/level2-shift.md). Throws a message for the player.
 * A network failure or 5xx is asked again: a cold start can exceed the function's CPU limit, and start is idempotent
 * (same player, same day, same shift). A refusal (4xx, or an error the player is told about) is final.
 */
export async function loadShiftPack(invoke: InvokeFn, wait: (ms: number) => Promise<void> = sleep): Promise<SessionPackLike> {
  for (let attempt = 0; ; attempt++) {
    let message: string;
    let final = false;
    try {
      const res = await invoke('level2-shift/start', { method: 'POST', body: {} });
      const pack = (res.data as { pack?: SessionPackLike } | null)?.pack;
      if (!res.error && pack && typeof pack === 'object') return pack;
      const ctx = (res.error as { context?: { status?: number; json?: () => Promise<unknown> } } | null)?.context;
      const code = ctx?.json ? await ctx.json().then((b) => (b as { error?: string } | null)?.error).catch(() => undefined) : undefined;
      const known = code ? SHIFT_ERRORS[code] : undefined;
      message = known ?? "Today's shift could not be prepared. Try again.";
      final = !!known || (ctx?.status !== undefined && ctx.status < 500);
    } catch {
      message = "Today's shift could not be prepared. Check your connection and try again.";
    }
    if (final || attempt >= START_RETRY_MS.length) throw new Error(message);
    await wait(START_RETRY_MS[attempt]);
  }
}

/**
 * Decision 2026-12-11: shifts show the org's real domain, but no link in Level 2 may open a real website.
 * Level 2 is a same-origin iframe; this replaces its window.open so only same-origin pages can open.
 */
export function blockExternalNavigation(win: Window, origin: string): void {
  const original = win.open.bind(win);
  win.open = ((url?: string | URL, target?: string, features?: string) => {
    try {
      if (url !== undefined && new URL(String(url), origin).origin === origin) return original(url, target, features);
    } catch {
      /* unparsable: blocked */
    }
    return null;
  }) as Window['open'];
}

/** Derives a harmless, never-routable domain for the pack's mail addresses. */
export function orgDomainFor(orgName: string): string {
  const slug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'company';
  return `${slug}.example`;
}

export interface SessionPackLike {
  contractVersion?: number;
  sessionId?: string;
  level?: number;
  saveKey?: string;
  packVersion?: string;
  player?: { roleKey?: string; displayName?: string; firstName?: string; email?: string; [k: string]: unknown };
  org?: { name?: string; domain?: string; [k: string]: unknown };
  scenarios?: { id?: string; [k: string]: unknown }[];
  [k: string]: unknown;
}

/** Only the player's own role may enter a shift: pack role, every scenario id prefix, level and contract all have to agree. */
export function validateRoleTemplate(template: SessionPackLike, role: TrainingRole): string | null {
  if (!template || typeof template !== 'object') return 'The role pack is not an object.';
  if (template.level !== 2) return 'The role pack is not a Level 2 pack.';
  if (template.player?.roleKey !== role) return `The pack is for "${template.player?.roleKey}", not "${role}".`;
  const scenarios = template.scenarios ?? [];
  if (scenarios.length === 0) return 'The role pack has no scenarios.';
  const wrong = scenarios.filter((s) => typeof s.id !== 'string' || !s.id.startsWith(`${role}-`));
  if (wrong.length) return `The pack mixes roles: ${wrong.map((s) => s.id).slice(0, 3).join(', ')}.`;
  return null;
}

/** Replaces {{org_name}} / {{org_domain}} everywhere and fills the player and session fields. */
export function buildSessionPack(template: SessionPackLike, ctx: PackContext): SessionPackLike {
  const problem = validateRoleTemplate(template, ctx.role);
  if (problem) throw new Error(problem);
  const domain = orgDomainFor(ctx.orgName);
  const text = JSON.stringify(template)
    .split('{{org_name}}').join(JSON.stringify(ctx.orgName).slice(1, -1))
    .split('{{org_domain}}').join(domain);
  // Unknown placeholders would reach the player verbatim.
  const left = text.match(/\{\{[a-z_]+\}\}/gi);
  if (left) throw new Error(`The pack has unfilled placeholders: ${[...new Set(left)].join(', ')}.`);
  const pack = JSON.parse(text) as SessionPackLike;
  const first = ctx.displayName.trim().split(/\s+/)[0] ?? '';
  pack.contractVersion = 1;
  pack.level = 2;
  pack.sessionId = ctx.sessionId;
  pack.saveKey = level2SaveKey(ctx.userId);
  pack.player = { ...(pack.player ?? {}), roleKey: ctx.role, displayName: ctx.displayName, firstName: first, email: ctx.email };
  pack.org = { ...(pack.org ?? {}), name: ctx.orgName, domain };
  return pack;
}

export interface PackAck {
  sessionId?: string;
  saveKey?: string;
  accepted?: boolean;
  deferred?: boolean;
  scenarioCount?: number;
  rejectedIds?: string[];
  errors?: string[];
  reason?: string;
}

/** accepted=true alone is not enough: a partially valid pack can be "accepted" with rejected scenarios. */
export function evaluatePackAck(ack: PackAck | null | undefined, pack: SessionPackLike): { ok: boolean; message?: string } {
  if (!ack || typeof ack !== 'object') return { ok: false, message: 'Level 2 sent an unreadable acknowledgement.' };
  if (ack.sessionId !== pack.sessionId) return { ok: false, message: 'Level 2 acknowledged a different session.' };
  if (ack.saveKey !== pack.saveKey) return { ok: false, message: 'Level 2 acknowledged a different account.' };
  if (ack.deferred) return { ok: false, message: 'Level 2 is still running an earlier shift. Reload and try again.' };
  if (!ack.accepted) return { ok: false, message: ack.reason || ack.errors?.[0] || 'Level 2 rejected the training pack.' };
  if (ack.rejectedIds && ack.rejectedIds.length > 0) {
    return { ok: false, message: `Level 2 rejected ${ack.rejectedIds.length} scenario(s) of the pack.` };
  }
  if ((ack.scenarioCount ?? 0) !== (pack.scenarios?.length ?? -1)) {
    return { ok: false, message: 'Level 2 accepted a different number of scenarios than were sent.' };
  }
  return { ok: true };
}

export interface ScenarioResultPayload {
  clientAttemptId?: string;
  sessionId?: string;
  saveKey?: string;
  scenarioId?: string;
  [k: string]: unknown;
}

export interface SessionEndPayload {
  sessionEndId?: string;
  sessionId?: string;
  saveKey?: string;
  reason?: string;
  [k: string]: unknown;
}

/** A result is only trusted when it belongs to this launch, this account and this role. */
export function resultBelongsTo(payload: ScenarioResultPayload | null, pack: SessionPackLike, role: TrainingRole): boolean {
  return !!payload
    && typeof payload.clientAttemptId === 'string' && payload.clientAttemptId.length > 0
    && payload.sessionId === pack.sessionId
    && (payload.saveKey === undefined || payload.saveKey === pack.saveKey)
    && typeof payload.scenarioId === 'string' && payload.scenarioId.startsWith(`${role}-`);
}

export function sessionEndBelongsTo(payload: SessionEndPayload | null, pack: SessionPackLike): boolean {
  return !!payload
    && typeof payload.sessionEndId === 'string' && payload.sessionEndId.length > 0
    && payload.sessionId === pack.sessionId
    && (payload.saveKey === undefined || payload.saveKey === pack.saveKey);
}
