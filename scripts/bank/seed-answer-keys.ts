// Task B4: seed public.attack_answer_keys from the approved bank (one row per choice of every beat of every record).
// Usage: npx tsx scripts/bank/seed-answer-keys.ts
// LOCAL stack only: reads the URL and service-role key from `npx supabase status -o env` at run time (nothing stored)
// and refuses any non-local URL. Never run against production (CLAUDE.md hard rules; production only in Task E1).
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { buildBank, loadBlueprint, loadRecords, withMainLevel1 } from './build';

const env = Object.fromEntries(
  execSync('npx supabase status -o env', { encoding: 'utf8' })
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => [m[1], m[2]]),
);
const url = env.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url ?? '')) throw new Error(`Refusing non-local URL: ${url}`);

const res = withMainLevel1(buildBank(loadRecords(), loadBlueprint()));
if (res.errors.length) throw new Error(`bank build has errors:\n${res.errors.join('\n')}`);

const admin = createClient(url, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const del = await admin.from('attack_answer_keys').delete().neq('attack_id', '');
if (del.error) throw del.error;
for (let i = 0; i < res.answerKeys.length; i += 500) {
  const { error } = await admin.from('attack_answer_keys').insert(res.answerKeys.slice(i, i + 500));
  if (error) throw error;
}
const { count, error } = await admin.from('attack_answer_keys').select('*', { count: 'exact', head: true });
if (error) throw error;
console.log(`attack_answer_keys: ${count} rows (expected ${res.answerKeys.length} = Σ choices)`);
if (count !== res.answerKeys.length) process.exit(1);
