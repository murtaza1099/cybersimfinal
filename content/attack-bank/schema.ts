// zod mirror of attack.schema.json (Task B1). Enums are read from the JSON schema so the two cannot drift;
// field shapes are mirrored by hand (scripts/bank/validate.test.ts checks enums against the JSON file).
import { z } from 'zod';
import json from './attack.schema.json';

type Tuple = [string, ...string[]];
const defs = json.$defs;
export const HOSTS = defs.host.enum as Tuple;
export const LEVERS = defs.bank.properties.lever.enum as Tuple;
export const STATUSES = defs.bank.properties.status.enum as Tuple;
export const LEVEL1_SLOTS = (defs.bank.properties.level1Slot.enum as (string | null)[]).filter((x): x is string => x !== null) as Tuple;
export const PAGE_TEMPLATES = defs.beat.properties.page.properties.template.enum as Tuple;
export const GRADES = defs.beat.properties.choices.items.properties.grade.enum as Tuple;
const SCOPES = defs.bank.properties.scope.enum as Tuple;
const DIFFICULTIES = defs.bank.properties.difficulty.enum as Tuple;
const ROLES = defs.bank.properties.roles.items.enum as Tuple;
const LEVER_TAGS = json.properties.leverTag.enum as Tuple;

const str = z.string();
const opt = <T extends z.ZodTypeAny>(t: T) => t.optional();
const nullable = <T extends z.ZodTypeAny>(t: T) => t.nullable().optional();

const host = z.enum(HOSTS);

const reference = z.object({ label: str, url: str.regex(/^https:\/\//), primary: z.boolean(), date: opt(str) }).strict();

export const bankSchema = z
  .object({
    status: z.enum(STATUSES),
    scope: z.enum(SCOPES),
    roles: opt(z.array(z.enum(ROLES))),
    difficulty: z.enum(DIFFICULTIES),
    lever: z.enum(LEVERS),
    family: str,
    channels: z.array(host).min(1),
    mitre: opt(z.array(str.regex(/^T[0-9]{4}(\.[0-9]{3})?$|^G[0-9]{4}$/))),
    references: z.array(reference).min(2),
    whyThisRole: str.max(200),
    level1Slot: nullable(z.enum(LEVEL1_SLOTS)),
    twinId: nullable(str),
    twinOf: nullable(str),
    onWrong: nullable(str),
    onRight: nullable(str),
    onWrongFallback: nullable(str),
    onRightFallback: nullable(str),
    spoofedCallerId: opt(z.boolean()),
    importedFrom: opt(str),
    reviewNotes: opt(z.array(str)),
  })
  .strict()
  .superRefine((b, ctx) => {
    if (b.scope === 'role' && !(b.roles && b.roles.length >= 1)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['roles'], message: 'Required (at least one) when scope is "role"' });
    }
  });

const artifact = z
  .object({
    from: opt(str), replyTo: opt(str), subject: opt(str), body: opt(str), finePrint: opt(str), attachment: opt(str),
    senderPhoneOrHandle: opt(str), senderBadge: opt(str), transcript: opt(z.array(str)),
  })
  .passthrough();

const choice = z
  .object({
    key: str.regex(/^[a-d]$/), text: str.max(140), outcome: str.max(260), grade: z.enum(GRADES),
    halfRight: opt(z.boolean()), endsChain: opt(z.boolean()), reaction: opt(str.max(120)),
  })
  .passthrough();

const action = z
  .object({
    id: str,
    control: str.regex(/^(mail|chat|assist|browser|run|files|calendar|work|phone|sms|mfa|qr|world)\.[a-zA-Z.]+$/),
    arg: opt(str),
    choiceKey: str.regex(/^[a-d]$/),
    label: str.max(90),
    lines: opt(z.array(str.max(200))),
  })
  .passthrough();

const dialogue = z
  .object({
    start: opt(str),
    nodes: opt(z.array(z.object({
      id: str, speaker: str, text: str.max(200),
      replies: z.array(z.object({ text: str.max(90), next: opt(str), action: opt(str) }).passthrough()).max(4),
    }).passthrough())),
  })
  .passthrough();

export const beatSchema = z
  .object({
    when: str,
    host,
    medium: opt(str),
    trigger: opt(str),
    notification: str,
    artifact,
    npc: opt(z.object({ name: opt(str), jobTitle: opt(str), appearance: opt(str), dialogue: opt(z.array(z.unknown())), participants: opt(z.array(z.unknown())) }).passthrough()),
    supportingData: opt(z.array(z.object({ key: str, label: str, value: str }).passthrough())),
    inspect: opt(z.array(z.object({ field: str, find: str, note: str }).passthrough())),
    choices: z.array(choice).min(2).max(4),
    actions: z.array(action).min(2).max(6),
    dialogue: nullable(dialogue),
    page: nullable(z.object({ template: opt(z.enum(PAGE_TEMPLATES)) }).passthrough()),
    files: nullable(z.array(z.unknown())),
    records: nullable(z.array(z.unknown())),
    contacts: nullable(z.array(z.unknown())),
    verify: opt(z.array(z.object({ who: opt(str), says: opt(str) }).passthrough())),
  })
  .passthrough();

export const attackRecordSchema = z
  .object({
    id: str.regex(/^(universal|general|finance|hr|it|software-engineer|exec)-[a-z0-9-]{3,60}$/),
    familyId: str.regex(/^[a-z_]{3,40}$/),
    familyLabel: opt(str),
    isAttack: z.boolean(),
    tier: opt(z.number().int().min(1).max(4)),
    difficulty: z.union([str, z.number().int()]),
    psychologyLever: str,
    leverTag: opt(z.enum(LEVER_TAGS)),
    leverLine: opt(str),
    category: opt(str),
    title: str,
    setting: str,
    message: opt(str),
    explanation: opt(str),
    teachingPoint: opt(str),
    attackerGoal: opt(str),
    redFlags: opt(z.array(str)),
    consequencePlayout: opt(str),
    debrief: str,
    recovery: opt(z.object({ title: opt(str), instruction: opt(str), who: opt(str) }).passthrough()),
    leadIn: opt(z.object({}).passthrough()),
    beats: z.array(beatSchema).min(1).max(4),
    bank: bankSchema,
  })
  .passthrough();

export type AttackRecord = z.infer<typeof attackRecordSchema>;

/** Schema errors as "<path>: <message>" (path "(root)" for the record itself). */
export function schemaErrors(record: unknown): string[] {
  const r = attackRecordSchema.safeParse(record);
  if (r.success) return [];
  return r.error.issues.map((i) => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`);
}
