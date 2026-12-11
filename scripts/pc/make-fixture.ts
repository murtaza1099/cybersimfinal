// Task C3: PC fixture from real bank content. Every PC beat of a role pack, resolved for a test world, in the exact
// shape level1-session sends (BeatView: no choices, grades, inspect notes or conditions; opaque action ids).
// Usage: npx tsx scripts/pc/make-fixture.ts [role=general]  → src/pc/fixtures/<role>.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { buildWorld, level1SimStart, resolveTokens } from '../../supabase/functions/_shared/world'

const role = process.argv[2] ?? 'general'
const pack = JSON.parse(readFileSync(`content/build/level1/${role}.json`, 'utf8'))
const input = {
  org: { name: 'Acme Test', domain: 'acme.example', timeZone: 'Asia/Karachi', officeCity: 'Karachi' },
  player: { profileId: 'u1', fullName: 'Sara Khan', department: 'Finance' },
  manager: { profileId: 'm1', fullName: 'Hannah Ortiz', jobTitle: 'Ops Manager', email: 'hannah.ortiz@acme.example' },
}
const world = buildWorld(input as never, level1SimStart('Asia/Karachi', new Date('2026-12-09T06:00:00Z')))
const VIEW_KEYS = ['when', 'host', 'medium', 'trigger', 'notification', 'artifact', 'npc', 'records', 'contacts', 'files', 'page', 'verify'] as const

type Row = { key: string; condition?: string }
const items: unknown[] = []
let n = 0
for (const e of pack.events) {
  for (const record of [e.record, e.otherwise].filter(Boolean)) {
    record.beats.forEach((beat: Record<string, unknown> & { actions: Record<string, unknown>[] }, i: number) => {
      if (!String(beat.host ?? '').startsWith('pc')) return
      const v: Record<string, unknown> = {
        actions: beat.actions.map((a) => ({ id: `act-${(++n).toString(36)}`, control: a.control, arg: a.arg, label: a.label, lines: a.lines ?? [] })),
      }
      for (const k of VIEW_KEYS) if (beat[k] !== undefined) v[k] = beat[k]
      if (beat.supportingData) v.supportingData = (beat.supportingData as Row[]).filter((r) => !r.condition)
      items.push({ eventId: `${record.id}#${i}`, slot: e.slot ?? null, setting: record.setting, message: record.message, beat: resolveTokens(v, world) })
    })
  }
}
mkdirSync('src/pc/fixtures', { recursive: true })
writeFileSync(`src/pc/fixtures/${role}.json`, JSON.stringify(items, null, 1) + '\n')
console.log(`${items.length} PC beats → src/pc/fixtures/${role}.json`)
