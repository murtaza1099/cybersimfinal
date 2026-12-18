// L1-RESET (user, 18 Dec): no "TechCorp" anywhere in Level 1. Every company name comes from the player's real
// organisation. Two orgs: the server resolves main's packs (real handler, every role), every beat is rendered in its
// device (PC, phone, desk phone, world card), and the screen shows that org and never TechCorp or a "{{" token.
import { act, render, cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { decide, open, start, type BeatView, type Level1Pack } from '../../../../supabase/functions/level1-session/handlers'
import { memoryStore, fixtureWorld } from '../../../../supabase/functions/level1-session/handlers.fixture'
import { mainLevel1Pack } from '../../../../scripts/bank/level1Main'
import { PcDesktop } from '@/pc/Desktop'
import { useWorldStore, type WorldView } from '@/world/useWorld'
import DeskPhoneV2 from './DeskPhoneV2'
import PhoneV2 from './PhoneV2'
import WorldCardV2 from './WorldCardV2'
import type { DeviceApi } from './kit'

const ORGS = [
  { name: 'Northwind Traders', domain: 'northwind.example' },
  { name: 'Contoso Health', domain: 'contoso-health.example' },
]
const ROLES = ['general', 'finance', 'hr', 'it', 'software-engineer', 'exec']
const JOB: Record<string, string> = { general: 'Office', finance: 'Accounts Payable', hr: 'HR Generalist', it: 'IT Support', 'software-engineer': 'Software Engineer', exec: 'CEO' }

/** Every beat of every event, resolved by the server for this org, walking each chain on its first option. */
async function beatsFor(org: { name: string; domain: string }, role: string): Promise<{ eventId: string; beat: BeatView }[]> {
  const store = memoryStore({ packs: { [role]: mainLevel1Pack(role) }, jobRoles: { u: JOB[role] } })
  store.worldInput = async (u) => ({ ...fixtureWorld(u), org: { ...fixtureWorld(u).org, ...org } })
  store.answerKeys = async (ids) => mainLevel1Pack(role).events.flatMap((e) => e.record).filter((r) => ids.includes(r.id))
    .flatMap((r) => r.beats.flatMap((b, beat) => b.choices.map((c) => ({ attackId: r.id, beat, choiceKey: c.key, grade: 'safe' as const }))))
  const { sessionId, pack } = await start(store, 'u', {}) as { sessionId: string; pack: Level1Pack }
  const out: { eventId: string; beat: BeatView }[] = []
  for (const e of pack.events) {
    await open(store, 'u', { sessionId, eventId: e.eventId })
    let b: BeatView | undefined = e.beat!
    while (b) {
      out.push({ eventId: e.eventId, beat: b })
      b = (await decide(store, 'u', { sessionId, eventId: e.eventId, actionId: b.actions[0].id })).nextBeat
    }
  }
  return out
}

const api: DeviceApi = { emit: () => 'neutral', decideAction: () => {}, inspect: () => {}, isDecided: () => false, dial: () => ({ kind: 'noAnswer' }) }

function screenText(org: { name: string; domain: string }, items: { eventId: string; beat: BeatView }[]): string {
  const world: WorldView = { org: { ...org, officeCity: 'Head office', timeZone: 'UTC', emailSuite: 'microsoft', chatApp: 'Teams' }, player: { firstName: 'Sara', displayName: 'Sara Khan', department: 'Finance' }, clock: { simStart: '2026-12-07T09:00:00.000Z', timeZone: 'UTC', localTime: '09:00', weekday: 'Monday', date: '7 December 2026' } }
  useWorldStore.setState({ world })
  let text = ''
  for (const { eventId, beat } of items) {
    const host = beat.host ?? ''
    const id = `${eventId}#${text.length}`
    const view = host.startsWith('pc.')
      ? <PcDesktop level={1} world={world} items={[{ eventId: id, slot: null, setting: '', message: '', beat }]} onInspect={() => {}} onDecision={() => {}} />
      : host === 'mobile.sms' ? <PhoneV2 threads={[{ eventId, beat }]} current={eventId} api={api} clock="09:00" onClose={() => {}} />
        : host === 'deskPhone' ? <DeskPhoneV2 call={{ eventId, beat }} contacts={[]} api={api} onClose={() => {}} onUsePc={() => {}} />
          : <WorldCardV2 eventId={eventId} beat={beat} heading="Office" api={api} onClose={() => {}} />
    const r = render(view)
    if (host.startsWith('pc.')) {
      // open the app the item lives in, and the item itself
      for (const name of ['Mail', 'Browser', 'File Explorer']) { const b = r.queryByRole('button', { name: new RegExp(`^${name}$`) }); if (b) act(() => { b.click() }) }
      for (const li of r.container.querySelectorAll('[data-mail], [role="tab"]')) act(() => { (li as HTMLElement).click() })
    }
    text += `\n${document.body.textContent}`
    r.unmount()
  }
  cleanup()
  return text
}

afterEach(() => { useWorldStore.getState().reset(); vi.useRealTimers() })

describe('no "TechCorp" in Level 1, for two different orgs', () => {
  for (const org of ORGS) {
    it(`${org.name}: every role's resolved pack and rendered screens`, async () => {
      for (const role of ROLES) {
        const items = await beatsFor(org, role)
        const json = JSON.stringify(items)
        expect(json).not.toMatch(/techcorp|techc0rp|\{\{/i)
        expect(json).toContain(org.domain)
        expect(json).toContain(org.name)
        if (role !== 'general') continue // rendering is the same for every role (same six events)
        const shown = screenText(org, items)
        expect(shown).not.toMatch(/techcorp|techc0rp|\{\{/i)
        expect(shown).toContain(org.name)
        expect(shown).toContain(org.domain)
        for (const other of ORGS.filter((o) => o !== org)) expect(shown).not.toContain(other.name)
      }
    }, 60_000)
  }
})
