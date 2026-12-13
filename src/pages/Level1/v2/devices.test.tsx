// Task C4: the v2 devices against real beats (level1-packs.json, tokens left in: these tests are about controls).
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import packs from '../../../../supabase/functions/_shared/level1-packs.json'
import type { BeatView } from '../../../../supabase/functions/level1-session/handlers'
import DeskPhoneV2 from './DeskPhoneV2'
import PhoneV2 from './PhoneV2'
import type { DeviceApi } from './kit'

type Raw = { eventId: string; record: { beats: (BeatView & { actions: { id: string; control: string; arg: string; label: string }[] })[] } }
const events = (packs as unknown as { roles: Record<string, { events: Raw[] }> }).roles.general.events
const beat = (eventId: string, n: number) => events.find((e) => e.eventId === eventId)!.record.beats[n] as BeatView
const api = (over: Partial<DeviceApi> = {}): DeviceApi & { emit: ReturnType<typeof vi.fn> } => ({
  emit: vi.fn(() => 'unbound' as const), decideAction: vi.fn(), inspect: vi.fn(), isDecided: () => false,
  dial: vi.fn(() => ({ kind: 'noAnswer' as const })), ...over,
}) as DeviceApi & { emit: ReturnType<typeof vi.fn> }

describe('desk phone', () => {
  const CALL = 'general-inbox-flood-it-call'
  it('ring → answer → a reply that takes an action decides it; hold keeps the conversation and the keypad dials', () => {
    const a = api({ dial: vi.fn(() => ({ kind: 'answer' as const, who: 'Service desk', text: 'Nobody here called you.' })) })
    const b = beat(CALL, 1)
    render(<DeskPhoneV2 call={{ eventId: CALL, beat: b }} contacts={[]} api={a} onClose={() => {}} onUsePc={() => {}} />)
    expect(screen.getByTestId('incoming-call')).toHaveTextContent('IT Service Desk')
    fireEvent.click(screen.getByRole('button', { name: 'Answer' }))
    fireEvent.click(screen.getByRole('button', { name: /What do you need from me/ })) // → o2
    fireEvent.click(screen.getByRole('button', { name: 'Hold' }))
    for (const k of '5550100') fireEvent.click(screen.getByRole('button', { name: `Key ${k}` }))
    fireEvent.click(screen.getByRole('button', { name: 'Call' }))
    expect(a.dial).toHaveBeenCalledWith('5550100')
    expect(screen.getByTestId('dial-result')).toHaveTextContent('Nobody here called you.')
    fireEvent.click(screen.getByRole('button', { name: 'Resume call' }))
    expect(within(screen.getByTestId('in-call')).getByText(/Remote Assist/)).toBeInTheDocument() // still at o2
    const allow = b.actions.find((x) => x.control === 'assist.allow')!
    fireEvent.click(screen.getByRole('button', { name: /OK, opening it now/ }))
    expect(a.decideAction).toHaveBeenCalledWith(CALL, allow.id)
  })

  it('hang up sends phone.hangup', () => {
    const a = api()
    render(<DeskPhoneV2 call={{ eventId: CALL, beat: beat(CALL, 1) }} contacts={[]} api={a} onClose={() => {}} onUsePc={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Answer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Hang up' }))
    expect(a.emit).toHaveBeenCalledWith(CALL, 'phone.hangup')
    expect(screen.queryByTestId('in-call')).toBeNull()
  })
})

describe('personal phone', () => {
  const SMS = 'general-sso-reenrolment-text'
  it('Block, Report spam and links work like Android whether or not the beat binds them; never "isn\'t available"', () => {
    const a = api()
    render(<PhoneV2 threads={[{ eventId: SMS, beat: beat(SMS, 0) }]} current={SMS} api={a} clock="10:20" onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'More options' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report spam' }))
    expect(a.emit).toHaveBeenCalledWith(SMS, 'sms.report', undefined)
    expect(screen.getByText('Reported as spam.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: /enrol/ }))
    expect(a.emit).toHaveBeenCalledWith(SMS, 'sms.link.tap', 'enrol')
    expect(screen.queryByText(/isn't available/i)).toBeNull()
  })

  it('a link whose row key is bare "link" taps with the bound action\'s arg (software-engineer recruiter text)', () => {
    const SE = 'software-engineer-recruiter-test-text'
    const raw = (packs as unknown as { roles: Record<string, { events: Raw[] }> }).roles['software-engineer'].events.find((e) => e.eventId === SE)!
    const b = raw.record.beats[0] as BeatView
    const a = api()
    render(<PhoneV2 threads={[{ eventId: SE, beat: b }]} current={SE} api={a} clock="10:20" onClose={() => {}} />)
    fireEvent.click(screen.getByRole('link', { name: /skillcheck/ }))
    expect(a.emit).toHaveBeenCalledWith(SE, 'sms.link.tap', 'skillcheck')
  })
})
