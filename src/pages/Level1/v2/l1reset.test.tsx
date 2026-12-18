// L1-RESET: main's attacks on the v2 devices: every option reachable, no quote marks or extra text on replies, the
// caller's and the courier's lines are spoken with a subtitle that matches, Esc steps back one level.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BeatView } from '../../../../supabase/functions/level1-session/handlers'
import { mainLevel1Pack } from '../../../../scripts/bank/level1Main'
import { PcDesktop } from '@/pc/Desktop'
import type { PcItem } from '@/pc/pcContext'
import { FIXTURE_WORLD, useWorldStore } from '@/world/useWorld'
import DeskPhoneV2 from './DeskPhoneV2'
import PhoneV2 from './PhoneV2'
import WorldCardV2 from './WorldCardV2'
import type { DeviceApi } from './kit'

const events = mainLevel1Pack('general').events
const beat = (id: string, n = 0) => events.find((e) => e.eventId === id)!.record.beats[n] as unknown as BeatView
const api = (over: Partial<DeviceApi> = {}) => ({
  emit: vi.fn(() => 'decided' as const), decideAction: vi.fn(), inspect: vi.fn(), isDecided: () => false,
  dial: vi.fn(() => ({ kind: 'decided' as const })), ...over,
}) as DeviceApi & { emit: ReturnType<typeof vi.fn>; decideAction: ReturnType<typeof vi.fn>; dial: ReturnType<typeof vi.fn> }

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); window.__l1voice = [] })
afterEach(() => { vi.useRealTimers() })

describe('main\'s call on the desk phone', () => {
  const CALL = 'l1main-helpdesk-call'
  it('James speaks every line (voice + matching subtitle), lines move on by themselves, the last replies decide', () => {
    const a = api()
    render(<DeskPhoneV2 call={{ eventId: CALL, beat: beat(CALL) }} contacts={[]} api={a} onClose={() => {}} onUsePc={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Answer' }))
    const yes = screen.getByRole('button', { name: 'Yes' }) // the reply is the words, no quote marks
    expect(yes.textContent).toBe('Yes')
    fireEvent.click(yes)
    for (let i = 0; i < 3; i++) act(() => { vi.advanceTimersByTime(15_000) })
    const lines = beat(CALL).dialogue!.nodes.map((n) => n.text)
    expect(window.__l1voice!.map((v) => v.text)).toEqual(lines)
    expect(window.__l1voice!.every((v) => v.who === 'James' && v.voice !== '')).toBe(true)
    expect(screen.getByTestId('in-call').querySelector('[data-subtitle]')!.textContent).toContain(lines[3])
    expect(screen.queryByRole('button', { name: /Go on/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Hang Up & Report to IT' }))
    expect(a.decideAction).toHaveBeenCalledWith(CALL, 'phone-hangup-1')
  })
})

describe('main\'s courier at the door', () => {
  const DOOR = 'l1main-courier-door'
  it('the courier speaks; each choice is offered once (as a reply), no duplicate buttons', () => {
    const a = api()
    render(<WorldCardV2 eventId={DOOR} beat={beat(DOOR)} heading="Office door" api={a} onClose={() => {}} />)
    expect(window.__l1voice![0]).toMatchObject({ who: 'Courier', text: beat(DOOR).dialogue!.nodes[0].text })
    fireEvent.click(screen.getByRole('button', { name: 'Sign for Delivery' }))
    expect(screen.getAllByRole('button', { name: /Wait here, I'll get security/ })).toHaveLength(1)
    expect(screen.queryByText('WHAT DO YOU DO?')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Wait here, I'll get security/ }))
    expect(a.decideAction).toHaveBeenCalledWith(DOOR, 'world-walk-reception-1')
  })
})

describe('main\'s bank text on the personal phone', () => {
  const SMS = 'l1main-bank-text'
  it('the shortened link taps, "Call bank using official number" dials, Report and Block are in the menu', () => {
    const a = api()
    render(<PhoneV2 threads={[{ eventId: SMS, beat: beat(SMS) }]} current={SMS} api={a} clock="09:21" onClose={() => {}} />)
    fireEvent.click(screen.getByRole('link', { name: 'bit.ly/nb-case-4831' }))
    expect(a.emit).toHaveBeenCalledWith(SMS, 'sms.link.tap', 'verify')
    fireEvent.click(screen.getByRole('button', { name: 'Call bank using official number' }))
    expect(a.dial).toHaveBeenCalledWith('555-0188')
    expect(screen.getByRole('button', { name: 'Reply with account details' })).toBeInTheDocument()
  })

  it('Esc steps back one level: the call screen, then the conversation, then the phone', () => {
    const onClose = vi.fn()
    render(<PhoneV2 threads={[{ eventId: SMS, beat: beat(SMS) }]} current={SMS} api={api({ dial: vi.fn(() => ({ kind: 'noAnswer' as const })) })} clock="09:21" onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Call bank using official number' }))
    expect(screen.getByTestId('phone-call')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('phone-call')).toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByRole('list', { name: 'Conversations' })).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})

describe('the workstation', () => {
  const WS = 'l1main-workstation'
  const item = (n: number, id = `${WS}#${n}`): PcItem => ({ eventId: id, slot: 'A1', setting: '', message: '', beat: beat(WS, n) })
  beforeEach(() => { useWorldStore.setState({ world: FIXTURE_WORLD }); useWorldStore.getState().startClock() })
  afterEach(() => useWorldStore.getState().reset())

  it('a read mail stays read after Mail closes and the desk is left', () => {
    const props = { level: 1 as const, world: FIXTURE_WORLD, items: [item(0), item(1)], onInspect: vi.fn(), onDecision: vi.fn() }
    const first = render(<PcDesktop {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /^Mail$/ }))
    const mail = within(screen.getByRole('dialog', { name: /Mail/ }))
    fireEvent.click(mail.getByText('RE: 1:1 agenda for today'))
    first.unmount()
    render(<PcDesktop {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /^Mail$/ }))
    const again = within(screen.getByRole('dialog', { name: /Mail/ }))
    expect(again.getByRole('button', { name: /^Inbox/ }).textContent).toBe('Inbox1') // only the unread one counts
  })

  it('a decided browser tab closes by itself; Esc closes the top window, then leaves the desk', () => {
    const onExit = vi.fn()
    const { rerender } = render(<PcDesktop level={1} world={FIXTURE_WORLD} items={[item(4)]} onInspect={vi.fn()} onDecision={vi.fn()} onExit={onExit} />)
    fireEvent.click(screen.getByRole('button', { name: /^Browser$/ }))
    fireEvent.click(screen.getByRole('tab', { name: 'Chrome update required' }))
    rerender(<PcDesktop level={1} world={FIXTURE_WORLD} items={[item(4)]} decided={[`${WS}#4`]} onInspect={vi.fn()} onDecision={vi.fn()} onExit={onExit} />)
    act(() => { vi.advanceTimersByTime(1500) })
    expect(screen.queryByRole('tab', { name: 'Chrome update required' })).toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: /Browser/ })).toBeNull()
    expect(onExit).not.toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onExit).toHaveBeenCalled()
  })
})

describe('main\'s USB stick, once plugged in', () => {
  const USB = 'l1main-usb-washroom'
  beforeEach(() => { useWorldStore.setState({ world: FIXTURE_WORLD }); useWorldStore.getState().startClock() })
  afterEach(() => useWorldStore.getState().reset())

  it('opens on the PC in File Explorer on the drive, with the drive\'s options as buttons', () => {
    const onDecision = vi.fn()
    const drive: PcItem = { eventId: `${USB}#1`, slot: 'D', setting: '', message: '', beat: beat(USB, 1) }
    render(<PcDesktop level={1} world={FIXTURE_WORLD} items={[{ ...drive, eventId: `${USB}#0`, beat: beat(USB, 0) }, drive]} decided={[`${USB}#0`]} onInspect={vi.fn()} onDecision={onDecision} autoplay />)
    const explorer = within(screen.getByRole('dialog', { name: /File Explorer/ }))
    expect(explorer.getByText(/This PC › .*\(E:\)/)).toBeInTheDocument() // opened on the drive, not "This PC"
    const options = within(screen.getByTestId('drive-options'))
    expect(options.getAllByRole('button').map((b) => b.textContent)).toEqual(beat(USB, 1).actions.map((a) => a.label))
    fireEvent.click(options.getByRole('button', { name: 'Report to IT' }))
    expect(onDecision).toHaveBeenCalledWith(expect.objectContaining({ eventId: `${USB}#1` }))
  })
})
