// Task D4 (web): Unity's tools/sync_bank_packs.py leaves out every bank scenario that fails its content gate
// (tools/check_level2_content.py) and lists them in its docs/HANDOFF-TO-WEB.md. The level2-shift Edge Function hands
// its packs straight to Unity, past that gate, so it must compose only from what Unity ships.
//
//   npm run bank:unity-gate   reads $UNITY_PROJECT_PATH/Assets/StreamingAssets/Packs/<role>.json, compares it with
//                             content/attack-bank/build/level2/<role>.json and writes content/attack-bank/unity-gate.json
//   npm run bank:build        drops the listed scenarios from supabase/functions/_shared/level2-packs.json only
//                             (the role packs Unity syncs from stay whole, so a bank fix ships after the next sync).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROLES } from './validate';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const GATE_PATH = join(ROOT, 'content/attack-bank/unity-gate.json');
const WEB_LEVEL2 = join(ROOT, 'content/attack-bank/build/level2');

interface Scenario { id: string; [k: string]: unknown }
interface Pack { scenarios: Scenario[]; [k: string]: unknown }
export interface UnityGate { unityCommit: string; roles: Record<string, { excluded: string[] }> }

const same = (a: unknown, b: unknown) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]));
  return v;
}

/**
 * Unity U11 (HANDOFF-TO-WEB 2026-12-18) appends proposed fake-CAPTCHA records that are not in the bank yet:
 * `<role>-captcha-…` and `<role>-u-captcha-…`. The server composes only from this web build, so it can never serve
 * them; they are reported, not refused, until they are approved into the bank.
 */
const proposedCaptcha = (role: string, id: string) => id.startsWith(`${role}-captcha-`) || id.startsWith(`${role}-u-captcha-`);

/** Which web scenarios Unity left out; errors when Unity's packs are not a subset of this web build. */
export function compareWithUnity(web: Record<string, Pack>, unity: Record<string, Pack | undefined>): {
  excluded: Record<string, string[]>; errors: string[]; unityOnly: Record<string, string[]>;
} {
  const excluded: Record<string, string[]> = {};
  const unityOnly: Record<string, string[]> = {};
  const errors: string[] = [];
  for (const [role, pack] of Object.entries(web)) {
    const u = unity[role];
    if (!u) { errors.push(`${role}: Unity has no pack for this role`); continue; }
    const byId = new Map(pack.scenarios.map((s) => [s.id, s]));
    const shipped = new Set<string>();
    for (const s of u.scenarios) {
      const w = byId.get(s.id);
      if (!w && proposedCaptcha(role, s.id)) { (unityOnly[role] ??= []).push(s.id); continue; }
      if (!w) errors.push(`${role}: Unity ships ${s.id}, which this bank build does not have (sync again)`);
      else if (!same(w, s)) errors.push(`${role}: ${s.id} differs between Unity and this bank build (sync again)`);
      shipped.add(s.id);
    }
    excluded[role] = pack.scenarios.map((s) => s.id).filter((id) => !shipped.has(id)).sort();
    if (unityOnly[role]) unityOnly[role].sort();
  }
  return { excluded, errors, unityOnly };
}

/** The server copy: role packs minus the scenarios Unity left out. */
export function applyUnityGate<P extends { scenarios: { id: string }[] }>(packs: Record<string, P>, gate: UnityGate | null): { packs: Record<string, P>; errors: string[] } {
  if (!gate) return { packs, errors: [] };
  const errors: string[] = [];
  const out: Record<string, P> = {};
  for (const [role, pack] of Object.entries(packs)) {
    const drop = new Set(gate.roles[role]?.excluded ?? []);
    const ids = new Set(pack.scenarios.map((s) => s.id));
    for (const id of drop) if (!ids.has(id)) errors.push(`unity-gate.json: ${role} excludes ${id}, which the build no longer has (run npm run bank:unity-gate)`);
    out[role] = { ...pack, scenarios: pack.scenarios.filter((s) => !drop.has(s.id)) };
  }
  return { packs: out, errors };
}

export function loadUnityGate(path = GATE_PATH): UnityGate | null {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as UnityGate) : null;
}

function main() {
  const unityRoot = process.env.UNITY_PROJECT_PATH;
  if (!unityRoot) { console.error('bank:unity-gate: set UNITY_PROJECT_PATH to the local Unity project.'); process.exit(1); }
  const read = (p: string) => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Pack) : undefined);
  const web = Object.fromEntries(ROLES.map((r) => [r, read(join(WEB_LEVEL2, `${r}.json`))!]));
  const unity = Object.fromEntries(ROLES.map((r) => [r, read(join(unityRoot, 'Assets/StreamingAssets/Packs', `${r}.json`))]));
  const { excluded, errors, unityOnly } = compareWithUnity(web, unity);
  const proposed = Object.values(unityOnly).flat();
  if (proposed.length) console.log(`bank:unity-gate: note: Unity ships ${proposed.length} proposed CAPTCHA record(s) not in the bank (never served): ${proposed.join(', ')}`);
  if (errors.length) { console.error(errors.join('\n')); console.error(`bank:unity-gate: ${errors.length} error(s); nothing written.`); process.exit(1); }
  const unityCommit = execFileSync('git', ['-C', unityRoot, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  const gate: UnityGate & { note: string } = {
    note: 'Generated by npm run bank:unity-gate (Task D4) from the Unity project\'s synced packs. Do not edit.',
    unityCommit,
    roles: Object.fromEntries(ROLES.map((r) => [r, { excluded: excluded[r] }])),
  };
  writeFileSync(GATE_PATH, `${JSON.stringify(gate, null, 2)}\n`);
  const n = Object.values(excluded).reduce((a, x) => a + x.length, 0);
  console.log(`bank:unity-gate: Unity ${unityCommit} leaves out ${n} scenario(s); wrote content/attack-bank/unity-gate.json.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
