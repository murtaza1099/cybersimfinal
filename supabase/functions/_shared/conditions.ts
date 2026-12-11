// Condition grammar for bank beats and evidence rows (docs/contracts/conditions.md).
// One parser for the bank build (scripts/bank/build.ts) and the Level 1 server (level1-session). No imports: Deno + Node.
//
//   condition := and ( "||" and )*
//   and       := atom ( "&&" atom )*
//   atom      := "l1." SLOT op KEY          the Level 1 decision at a slot
//              | "beat" N op KEY            the decision at beat N of this record (N counts from 1)
//              | "beat" N ".open"           beat N is on screen and not decided
//              | "beat" N ".done(" CONTROL ")"   the player used CONTROL during beat N (neutral or deciding)
//   op := "==" | "!="      SLOT := A1..A5 | B..F      KEY := a..z      CONTROL := e.g. phone.hangup
// "&&" binds tighter than "||". No parentheses, no "!". `x != k` is exactly `not (x == k)`, so it is true when x is undecided.

export type Op = "==" | "!=";
export type ConditionAtom =
  | { kind: "slot"; slot: string; op: Op; key: string }
  | { kind: "beat"; beat: number; op: Op; key: string }
  | { kind: "open"; beat: number }
  | { kind: "done"; beat: number; control: string };

/** Disjunctive form: true when every atom of any one group is true. */
export interface Condition { source: string; any: ConditionAtom[][] }

/** What the caller knows. A reference the context cannot answer throws, so content can never be silently misread. */
export interface ConditionContext {
  /** Key decided at a Level 1 slot, or null when undecided. */
  slot?: (slot: string) => string | null;
  /** Key decided at beat N (1-based) of this record, or null. */
  beat?: (n: number) => string | null;
  open?: (n: number) => boolean;
  done?: (n: number, control: string) => boolean;
}

export class ConditionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConditionError";
  }
}

const SLOT_ATOM = /^l1\.(A[1-5]|[B-F])\s*(==|!=)\s*([a-z])$/;
const BEAT_ATOM = /^beat([1-9]\d*)\s*(==|!=)\s*([a-z])$/;
const OPEN_ATOM = /^beat([1-9]\d*)\.open$/;
const DONE_ATOM = /^beat([1-9]\d*)\.done\(([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)*)\)$/;

function atom(text: string, src: string): ConditionAtom {
  const t = text.trim();
  let m = SLOT_ATOM.exec(t);
  if (m) return { kind: "slot", slot: m[1], op: m[2] as Op, key: m[3] };
  m = BEAT_ATOM.exec(t);
  if (m) return { kind: "beat", beat: Number(m[1]), op: m[2] as Op, key: m[3] };
  m = OPEN_ATOM.exec(t);
  if (m) return { kind: "open", beat: Number(m[1]) };
  m = DONE_ATOM.exec(t);
  if (m) return { kind: "done", beat: Number(m[1]), control: m[2] };
  throw new ConditionError(`Bad condition "${src}": cannot read "${t}"`);
}

export function parseCondition(source: string): Condition {
  const src = String(source ?? "").trim();
  if (!src) throw new ConditionError("Bad condition: empty");
  const any = src.split("||").map((group) => group.split("&&").map((a) => atom(a, src)));
  return { source: src, any };
}

export function conditionRefs(c: Condition): ConditionAtom[] {
  return c.any.flat();
}

function need<T>(fn: T | undefined, what: string, c: Condition): T {
  if (!fn) throw new ConditionError(`Condition "${c.source}" needs ${what}, which this context cannot provide`);
  return fn;
}

function holds(a: ConditionAtom, ctx: ConditionContext, c: Condition): boolean {
  switch (a.kind) {
    case "slot": return (need(ctx.slot, `l1.${a.slot}`, c)(a.slot) === a.key) === (a.op === "==");
    case "beat": return (need(ctx.beat, `beat${a.beat}`, c)(a.beat) === a.key) === (a.op === "==");
    case "open": return need(ctx.open, `beat${a.beat}.open`, c)(a.beat);
    case "done": return need(ctx.done, `beat${a.beat}.done(${a.control})`, c)(a.beat, a.control);
  }
}

export function evaluateCondition(c: Condition, ctx: ConditionContext): boolean {
  return c.any.some((group) => group.every((a) => holds(a, ctx, c)));
}
