/**
 * Release smoke test (docs/release/RELEASE-REPORT.md, step S). Plays one Level 1 session and one Level 2 day through the
 * real Edge Functions with ONE employee key, the way the browser does (key-login → verifyOtp → level1-session /
 * level2-shift), then checks via the Supabase CLI that the results and scores were stored, and writes the cleanup SQL.
 *
 *   SMOKE_KEY=EMP-XXXXXXXX npx tsx scripts/release/smoke-live.ts --local     local stack (rehearsal)
 *   SMOKE_KEY=EMP-XXXXXXXX npx tsx scripts/release/smoke-live.ts --prod      production (after F2)
 *   --org-name "ZZ Smoke Test"   the org the employee must belong to (default); anything else stops before playing
 *
 * No admin password and no service-role key: the employee key is the only credential. The anon key is public; for
 * --prod it is read from the live site's own bundle (as the browser gets it) and never printed. Answers are chosen safe
 * from the repo's own bank (releaseAnswerKeys), so the session has a score. Cleanup is NOT run here: the script prints
 * the IDs and writes tmp/release/smoke-cleanup-<run>.sql, which is run with scripts/release/prod-sql.ps1 after a "yes".
 */
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { releaseAnswerKeys } from '../bank/answer-keys-sql'

const PROD_REF = 'kjcsopsddlbnuzdvewnb'
const SITE = 'https://cybersim.prropapanda.com/'
const argv = process.argv.slice(2)
const target = argv.includes('--prod') ? 'prod' : argv.includes('--local') ? 'local' : null
const orgName = argv.includes('--org-name') ? argv[argv.indexOf('--org-name') + 1] : 'ZZ Smoke Test'
const key = (process.env.SMOKE_KEY ?? '').trim()
if (!target) throw new Error('pass --local or --prod')
if (!/^EMP-[A-Z0-9]{6,}$/.test(key)) throw new Error('set SMOKE_KEY to the employee key (EMP-...)')
const run = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)
const log = (s: string) => console.log(`[smoke ${target}] ${s}`)

const sh = (cmd: string) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 })
async function endpoint(): Promise<{ url: string; anon: string }> {
  if (target === 'local') {
    const env = Object.fromEntries(sh('npx supabase status -o env').split(/\r?\n/).map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/)).filter((m): m is RegExpMatchArray => !!m).map((m) => [m[1], m[2]]))
    if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(env.API_URL ?? '')) throw new Error('local stack not running')
    return { url: env.API_URL, anon: env.ANON_KEY }
  }
  return { url: `https://${PROD_REF}.supabase.co`, anon: await anonFromSite(SITE) }
}
/** The public key exactly as the live web bundle carries it, so the calls match the browser's: the publishable key
 *  (`sb_publishable_…`, in a bundle that targets this project) or a legacy anon JWT for this project. No CLI key
 *  listing, which would also return the service-role key. */
async function anonFromSite(site: string): Promise<string> {
  const html = await (await fetch(site)).text()
  for (const src of html.match(/\/assets\/[^"']+\.js/g) ?? []) {
    const js = await (await fetch(new URL(src, site))).text()
    if (!js.includes(`${PROD_REF}.supabase.co`)) continue
    const publishable = js.match(/sb_publishable_[A-Za-z0-9_-]+/g) ?? []
    if (publishable.length === 1) return publishable[0]
    for (const jwt of js.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []) {
      const p = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8')) as { role?: string; ref?: string }
      if (p.role === 'anon' && p.ref === PROD_REF) return jwt
    }
  }
  throw new Error(`no anon key for ${PROD_REF} in ${site}'s bundle`)
}
/** One read-only SELECT through the CLI (`db query` runs a file as one prepared statement: one statement only). */
function query<T>(sql: string): T {
  mkdirSync('tmp/release', { recursive: true })
  const f = `tmp/release/smoke-query-${run}.sql`
  writeFileSync(f, sql)
  const out = sh(`npx supabase db query ${target === 'prod' ? `--remote=${PROD_REF} ` : ''}--read-only -o json -f ${f}`)
  const j = JSON.parse(out.slice(out.indexOf('{')))
  const rows = (j.rows ?? j.result ?? j) as Record<string, unknown>[]
  return Object.values(rows[0])[0] as T
}
const uuid = (s: string) => { if (!/^[0-9a-f-]{36}$/.test(s)) throw new Error(`not a uuid: ${s}`); return s }

const { url, anon } = await endpoint()
async function fn(name: string, path: string, body: unknown, token = anon) {
  const r = await fetch(`${url}/functions/v1/${name}${path ? `/${path}` : ''}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const text = await r.text()
  let json: any; try { json = JSON.parse(text) } catch { json = { raw: text.slice(0, 200) } }
  if (r.status !== 200) throw new Error(`${name}/${path} → ${r.status} ${JSON.stringify(json).slice(0, 300)}`)
  return json
}

// ── 1. key login, exactly as the browser (src/store/authStore.ts) ─────────────────────────────────────────────────
const kl = await fn('key-login', '', { key }) as { email: string; token: string }
const sb = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
const v = await sb.auth.verifyOtp({ email: kl.email, token: kl.token, type: 'magiclink' })
if (v.error || !v.data.session) throw new Error(`verifyOtp: ${v.error?.message}`)
const token = v.data.session.access_token
const userId = uuid(v.data.user!.id)
log(`key login OK: user ${userId}`)

type Me = { role: string; org_id: string | null; org_name: string | null; job_role: string | null; level: number; org_profiles: { id: string; role: string }[] }
const me = query<Me>(`select json_build_object('role', p.role, 'org_id', p.org_id, 'org_name', o.name, 'job_role', p.job_role, 'level', p.level,
  'org_profiles', (select json_agg(json_build_object('id', q.id, 'role', q.role) order by q.role, q.id) from public.profiles q where q.org_id = p.org_id))
  from public.profiles p left join public.organizations o on o.id = p.org_id where p.id = '${userId}'`)
if (me.role !== 'employee') throw new Error(`the key belongs to a ${me.role}, not an employee`)
if (me.org_name !== orgName) throw new Error(`the employee's org is "${me.org_name}", not "${orgName}": stopped before playing`)
log(`employee of "${me.org_name}" (${me.org_id}), job role ${me.job_role}, level ${me.level}; org has ${me.org_profiles.length} profile(s)`)

// ── 2. Level 1: one session, safe answers (grades from the repo's bank; the server grades for itself) ─────────────
type CAction = { control: string; arg: string; choiceKey: string }
type CRecord = { id: string; beats: { host: string; actions: CAction[] }[] }
type CEvent = { eventId: string; record: CRecord; otherwise?: CRecord }
type BAction = { id: string; control: string; arg: string; label: string }
type BBeat = { host: string; actions: BAction[] }
const PACKS = (JSON.parse(readFileSync('supabase/functions/_shared/level1-packs.json', 'utf8')) as { roles: Record<string, { events: CEvent[] }> }).roles
const GRADES = new Map(releaseAnswerKeys().map((r) => [`${r.attack_id}|${r.beat}|${r.choice_key}`, r.grade]))
const sig = (a: { control: string; arg: string }[]) => a.map((x) => `${x.control}|${x.arg}`).join(';')
function safeAction(role: string, eventId: string, beat: BBeat): BAction {
  const ev = PACKS[role]?.events.find((e) => e.eventId === eventId)
  for (const rec of [ev?.record, ev?.otherwise].filter((r): r is CRecord => !!r)) {
    for (const [idx, b] of rec.beats.entries()) {
      if (b.host !== beat.host || sig(b.actions) !== sig(beat.actions)) continue
      const i = b.actions.findIndex((a) => GRADES.get(`${rec.id}|${idx}|${a.choiceKey}`) === 'safe')
      if (i >= 0) return beat.actions[i]
    }
  }
  return beat.actions[0]
}
const started = await fn('level1-session', 'start', {}, token)
const { sessionId: l1Session, pack: l1Pack } = started as { sessionId: string; pack: { role: string; events: { eventId: string; beat: BBeat | null }[] } }
log(`Level 1 started: session ${l1Session}, role ${l1Pack.role}, ${l1Pack.events.length} events`)
let decisions = 0
for (const e of l1Pack.events) {
  const opened = await fn('level1-session', 'open', { sessionId: l1Session, eventId: e.eventId }, token)
  let beat: BBeat | null = e.beat ?? opened.beat
  for (let guard = 0; beat && guard < 8; guard++) {
    const a = safeAction(l1Pack.role, e.eventId, beat)
    const d = await fn('level1-session', 'decide', { sessionId: l1Session, eventId: e.eventId, actionId: a.id, tells: [] }, token)
    decisions++
    beat = d.nextBeat ?? null
  }
}
const l1 = await fn('level1-session', 'finish', { sessionId: l1Session }, token) as { score: number; band: string; events: { correct: boolean }[] }
log(`Level 1 finished: ${decisions} decisions, score ${l1.score}, band ${l1.band}, ${l1.events.filter((x) => x.correct).length}/${l1.events.length} correct`)

// ── 3. Level 2: one day ───────────────────────────────────────────────────────────────────────────────────────────
type Choice = { key: string; grade: string; halfRight?: boolean }
type Scenario = { id: string; isAttack: boolean; beats: { choices: Choice[] }[] }
const shift = await fn('level2-shift', 'start', {}, token) as { shiftId: string; pack: { sessionId: string; settings: Record<string, number>; scenarios: Scenario[] } }
const l2Session = shift.pack.sessionId
log(`Level 2 day ${shift.pack.settings.dayIndex}: shift ${shift.shiftId}, ${shift.pack.scenarios.length} scenarios`)
let sent = 0, safe = 0
for (const s of shift.pack.scenarios) {
  for (const [beat, b] of s.beats.entries()) {
    const c = b.choices.find((x) => x.grade === 'safe') ?? b.choices[0]
    await fn('level2-shift', 'result', { clientAttemptId: `smoke-${run}-${s.id}-${beat}`, sessionId: l2Session, scenarioId: s.id, choiceKey: c.key, beat, grade: c.grade, correct: c.grade === 'safe' }, token)
    sent++
  }
  safe++
}
const end = await fn('level2-shift', 'session-end', { sessionEndId: `smoke-end-${run}`, sessionId: l2Session, reason: 'day-complete', durationSeconds: 600, played: shift.pack.scenarios.length, safe }, token) as { scenarios: { correct: boolean | null }[] }
log(`Level 2 day ended: ${sent} results sent; server: ${end.scenarios.filter((x) => x.correct === true).length}/${end.scenarios.length} correct`)

// ── 4. stored? (read-only, via the CLI) ───────────────────────────────────────────────────────────────────────────
type Stored = {
  level: number; l1_sessions_finished: number
  l1_results: { id: string; score: number }[] | null; points: { id: string; delta: number; reason: string }[] | null
  modules: number; badges: number; l2_results: { id: string; correct: boolean | null }[] | null
  l2_sessions: { id: string; played: number; safe: number }[] | null; l2_shifts: number
}
const st = query<Stored>(`select json_build_object(
  'level', (select level from public.profiles where id = '${userId}'),
  'l1_sessions_finished', (select count(*) from public.level1_sessions where user_id = '${userId}' and finished_at is not null),
  'l1_results', (select json_agg(json_build_object('id', id, 'score', score)) from public.level1_results where user_id = '${userId}'),
  'points', (select json_agg(json_build_object('id', id, 'delta', delta, 'reason', reason)) from public.points_ledger where user_id = '${userId}'),
  'modules', (select count(*) from public.module_progress where user_id = '${userId}'),
  'badges', (select count(*) from public.badges_earned where user_id = '${userId}'),
  'l2_results', (select json_agg(json_build_object('id', id, 'correct', correct)) from public.level2_results where user_id = '${userId}'),
  'l2_sessions', (select json_agg(json_build_object('id', id, 'played', played, 'safe', safe)) from public.level2_sessions where user_id = '${userId}'),
  'l2_shifts', (select count(*) from public.level2_shifts where user_id = '${userId}'))`)
const checks: [string, boolean, string][] = [
  ['Level 1 session finished', st.l1_sessions_finished === 1, `${st.l1_sessions_finished}`],
  ['level1_results row with the finish score', st.l1_results?.length === 1 && st.l1_results[0].score === l1.score, JSON.stringify(st.l1_results)],
  ['points_ledger row (score > 0)', l1.score > 0 && (st.points?.length ?? 0) === 1 && st.points![0].delta === l1.score, JSON.stringify(st.points)],
  ['module_progress rows', st.modules > 0, `${st.modules}`],
  ['Level 2 unlocked (profile level >= 2)', st.level >= 2, `${st.level}`],
  ['level2_shifts row', st.l2_shifts === 1, `${st.l2_shifts}`],
  ['level2_results rows, one per beat answered', (st.l2_results?.length ?? 0) === sent, `${st.l2_results?.length ?? 0} of ${sent}`],
  ['level2_sessions row', st.l2_sessions?.length === 1, JSON.stringify(st.l2_sessions)],
]
for (const [name, ok, got] of checks) log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${got}`)
const pass = checks.every((c) => c[1])

// ── 5. cleanup SQL (not run here) ─────────────────────────────────────────────────────────────────────────────────
const orgId = uuid(me.org_id!)
const ids = me.org_profiles.map((p) => uuid(p.id))
const list = ids.map((id) => `'${id}'`).join(', ')
const cleanup = `-- Smoke-test cleanup (${run}): deletes exactly the org "${orgName}" (${orgId}) and its ${ids.length} user(s).
-- Deleting auth.users cascades to profiles and from there to every result, session, point, badge, module and skill row.
-- Run: powershell -NoExit -File scripts\\release\\prod-sql.ps1 -File tmp\\release\\smoke-cleanup-${run}.sql${target === 'local' ? ' -Local' : ''}
begin;
do $$ begin
  if (select name from public.organizations where id = '${orgId}') is distinct from '${orgName.replace(/'/g, "''")}' then raise exception 'org ${orgId} is not "${orgName}"; nothing deleted'; end if;
  if (select count(*) from public.profiles where org_id = '${orgId}') <> ${ids.length}
     or exists (select 1 from public.profiles where org_id = '${orgId}' and id not in (${list})) then raise exception 'the org has other users than the ${ids.length} listed; nothing deleted'; end if;
end $$;
delete from auth.users where id in (${list});
delete from public.organizations where id = '${orgId}';
do $$ begin
  if exists (select 1 from auth.users where id in (${list})) or exists (select 1 from public.profiles where id in (${list}))
     or exists (select 1 from public.organizations where id = '${orgId}') then raise exception 'rows left; rolled back'; end if;
end $$;
commit;
`
const cleanupPath = `tmp/release/smoke-cleanup-${run}.sql`
writeFileSync(cleanupPath, cleanup)
console.log('')
log(`IDs: org ${orgId} ("${orgName}"); users ${me.org_profiles.map((p) => `${p.id} (${p.role})`).join(', ')}`)
log(`     level1 session ${l1Session}; level1_results ${st.l1_results?.map((r) => r.id).join(', ')}; points_ledger ${st.points?.map((r) => r.id).join(', ') ?? '-'}`)
log(`     level2 shift ${shift.shiftId}; level2_sessions ${st.l2_sessions?.map((r) => r.id).join(', ')}; level2_results ${st.l2_results?.length ?? 0} rows`)
log(`cleanup SQL: ${cleanupPath} (not run). Run after "yes": powershell -NoExit -File scripts\\release\\prod-sql.ps1 -File ${cleanupPath.replace(/\//g, '\\')}${target === 'local' ? ' -Local' : ''}`)
log(pass ? 'SMOKE PASS' : 'SMOKE FAIL')
process.exit(pass ? 0 : 1)
