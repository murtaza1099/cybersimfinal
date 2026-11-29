/**
 * Host side of the CyberSim Level 2 (Unity WebGL) bridge, contract v1.
 * Pure functions only, so every rule below is unit-tested without a browser.
 *
 * Unity -> host:  cybersim:ready | pack-ack | result | session-end | error
 * Host -> Unity:  cybersim:pack | result-ack | session-end-ack
 */

export const TRAINING_ROLES = ['general', 'finance', 'hr', 'it', 'software-engineer', 'exec'] as const;
export type TrainingRole = (typeof TRAINING_ROLES)[number];

export const LEVEL2_BASE_PATH = '/level2/';
export const LEVEL2_FRAME_URL = `${LEVEL2_BASE_PATH}index.html`;
export const PACK_ACK_TIMEOUT_MS = 15_000;

/**
 * Maps the organisation's free-text profile job role onto exactly one training
 * role. This is the TRAINING role; it is unrelated to the application permission
 * role (employee / org_admin / super_admin).
 */
export function resolveTrainingRole(jobRole?: string | null): TrainingRole {
  const v = (jobRole ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (!v) return 'general';
  if ((TRAINING_ROLES as readonly string[]).includes(v)) return v as TrainingRole;
  if (/(software|engineer|developer|devops|programmer|swe)/.test(v)) return 'software-engineer';
  if (/(^|-)(hr|human-resources|people|recruit)/.test(v)) return 'hr';
  if (/(^|-)(it|information-technology|helpdesk|help-desk|sysadmin|security)(-|$)/.test(v)) return 'it';
  if (/(finance|accounting|accounts|treasury|payroll|procurement)/.test(v)) return 'finance';
  if (/(exec|management|manager|director|ceo|cfo|cto|c-level|leadership|president)/.test(v)) return 'exec';
  return 'general';
}

/** saveKey permits 1-64 of letters, digits, '.', '_' and '-'. It is scoped to the signed-in account. */
export function level2SaveKey(userId: string): string {
  const safe = userId.replace(/[^A-Za-z0-9._-]/g, '');
  if (!safe) throw new Error('A signed-in account is required to start Level 2.');
  return `l2.${safe}`.slice(0, 64);
}

export interface PackContext {
  userId: string;
  displayName: string;
  email: string;
  orgName: string;
  role: TrainingRole;
  /** Unique per launch. */
  sessionId: string;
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
