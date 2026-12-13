// Task C4 (user, 12 Dec): buttons a beat does not use behave like real Windows; never "That isn't available right now".
import { fireEvent, render, screen, within, act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PcDesktop } from './Desktop'
import type { PcItem } from './pcContext'
import fixture from './fixtures/general.json'
import { FIXTURE_WORLD, useWorldStore } from '@/world/useWorld'

const ITEMS = fixture as unknown as PcItem[]
const SIGNIN = 'universal-signin-alert-lookalike#0'
const PASSWORD = 'universal-password-expiry-notice-twin#0'

function setup() {
  const onDecision = vi.fn(), onUnbound = vi.fn()
  render(<div style={{ width: 1280, height: 720 }}><PcDesktop level={1} world={FIXTURE_WORLD} items={ITEMS} onInspect={vi.fn()} onDecision={onDecision} onUnbound={onUnbound} /></div>)
  return { onDecision, onUnbound }
}
const mail = () => within(screen.getByRole('dialog', { name: /Mail/ }))
const folder = (name: string) => fireEvent.click(mail().getByRole('button', { name: new RegExp(`^${name}`) }))
const settle = () => act(() => { vi.advanceTimersByTime(1000) })

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); useWorldStore.setState({ world: FIXTURE_WORLD }); useWorldStore.getState().startClock() })
afterEach(() => { useWorldStore.getState().reset(); vi.useRealTimers() })

describe('Mail behaves like Outlook whatever the beat binds', () => {
  it('Delete (not bound) moves the mail to Deleted Items, decides nothing, and never says "isn\'t available"', () => {
    const { onDecision, onUnbound } = setup()
    fireEvent.click(screen.getByRole('button', { name: /^Mail$/ }))
    fireEvent.click(mail().getByText('New sign-in to your account'))
    fireEvent.click(mail().getByRole('button', { name: /^Delete$/ }))
    settle()
    expect(screen.queryByText(/isn't available/i)).toBeNull()
    expect(onDecision).not.toHaveBeenCalled()
    expect(onUnbound).toHaveBeenCalledWith(SIGNIN, 'mail.delete', undefined)
    expect(mail().queryByText('New sign-in to your account')).toBeNull()
    folder('Deleted Items')
    expect(mail().getByText('New sign-in to your account')).toBeInTheDocument()
    fireEvent.click(mail().getByText('New sign-in to your account'))
    fireEvent.click(mail().getByRole('button', { name: 'Move to Inbox' }))
    settle()
    folder('Inbox')
    expect(mail().getByText('New sign-in to your account')).toBeInTheDocument()
  })

  it('Report (bound) decides once and moves the mail to Junk Email; Junk on another mail moves it too', () => {
    const { onDecision } = setup()
    fireEvent.click(screen.getByRole('button', { name: /^Mail$/ }))
    fireEvent.click(mail().getByText('New sign-in to your account'))
    fireEvent.click(mail().getByRole('button', { name: /^Report$/ }))
    settle()
    expect(onDecision).toHaveBeenCalledTimes(1)
    fireEvent.click(mail().getByText(/Your password expires/))
    fireEvent.click(mail().getByRole('button', { name: /^Junk$/ }))
    settle()
    expect(onDecision).toHaveBeenCalledTimes(1)
    folder('Junk Email')
    expect(mail().getByText('New sign-in to your account')).toBeInTheDocument()
    expect(mail().getByText(/Your password expires/)).toBeInTheDocument()
  })

  it('a toolbar control the beat binds with an arg (mail.junk "all") shows the content label, decides, and still moves the mail', () => {
    const base = ITEMS.find((i) => i.eventId === SIGNIN)!
    const flood = { ...base, beat: { ...base.beat, actions: [{ id: 'junk-all', control: 'mail.junk', arg: 'all', label: 'Send all to Junk', lines: [] }, ...base.beat.actions.filter((x) => x.control !== 'mail.junk')] } } as unknown as PcItem
    const onDecision = vi.fn()
    render(<div style={{ width: 1280, height: 720 }}><PcDesktop level={1} world={FIXTURE_WORLD} items={[flood]} onInspect={vi.fn()} onDecision={onDecision} onUnbound={vi.fn()} /></div>)
    fireEvent.click(screen.getByRole('button', { name: /^Mail$/ }))
    fireEvent.click(mail().getByText('New sign-in to your account'))
    fireEvent.click(mail().getByRole('button', { name: 'Send all to Junk' }))
    settle()
    expect(onDecision).toHaveBeenCalledWith(expect.objectContaining({ eventId: SIGNIN, actionId: 'junk-all' }))
    folder('Junk Email')
    expect(mail().getByText('New sign-in to your account')).toBeInTheDocument()
  })

  it('a calendar control the beat binds with an arg (calendar.accept "CHG-1180") is offered and decides, with no invite rows', () => {
    const base = ITEMS.find((i) => i.eventId === SIGNIN)!
    const chg = { ...base, beat: { ...base.beat, supportingData: [], actions: [{ id: 'accept', control: 'calendar.accept', arg: 'CHG-1180', label: 'Accept', lines: [] }] } } as unknown as PcItem
    const onDecision = vi.fn()
    render(<div style={{ width: 1280, height: 720 }}><PcDesktop level={1} world={FIXTURE_WORLD} items={[chg]} onInspect={vi.fn()} onDecision={onDecision} onUnbound={vi.fn()} /></div>)
    fireEvent.click(screen.getByRole('button', { name: /^Mail$/ }))
    fireEvent.click(mail().getByText('New sign-in to your account'))
    fireEvent.click(mail().getByRole('button', { name: /^Accept$/ }))
    expect(onDecision).toHaveBeenCalledWith(expect.objectContaining({ eventId: SIGNIN, actionId: 'accept' }))
  })

  it('a sent reply appears in Sent Items', () => {
    const { onDecision } = setup()
    fireEvent.click(screen.getByRole('button', { name: /^Mail$/ }))
    fireEvent.click(mail().getByText(/Your password expires/))
    fireEvent.click(mail().getByRole('button', { name: /^Reply$/ }))
    const reply = PASSWORD && ITEMS.find((i) => i.eventId === PASSWORD)!.beat.actions.find((a) => a.control === 'mail.reply.send')!
    fireEvent.click(mail().getByRole('button', { name: reply.label }))
    expect(onDecision).toHaveBeenCalledWith(expect.objectContaining({ eventId: PASSWORD, actionId: reply.id }))
    folder('Sent Items')
    expect(mail().getByText(reply.label)).toBeInTheDocument()
  })
})

describe('File Explorer', () => {
  it('Delete on a file sends it to the Recycle Bin (gone from the folder)', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: /^File Explorer$/ }))
    const fx = within(screen.getByRole('dialog', { name: /File Explorer/ }))
    fireEvent.click(fx.getByRole('button', { name: /Salary review \(E:\)/ }))
    fireEvent.contextMenu(fx.getByText('Salary review (safe copy).pdf'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(fx.queryByText('Salary review (safe copy).pdf')).toBeNull()
    expect(fx.getByText(/Recycle Bin/)).toBeInTheDocument()
  })
})
