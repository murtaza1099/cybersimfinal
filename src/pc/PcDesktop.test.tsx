// Task C3: the PC against real bank beats (src/pc/fixtures/general.json, made by scripts/pc/make-fixture.ts).
// Neutral controls report what was looked at (onInspect) and never decide; a bound control decides once, with tells.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PcDesktop } from './Desktop'
import type { PcItem } from './pcContext'
import fixture from './fixtures/general.json'
import { FIXTURE_WORLD, useWorldStore } from '@/world/useWorld'

const ITEMS = fixture as unknown as PcItem[]
const SIGNIN = 'universal-signin-alert-lookalike#0'
const UPDATE = 'universal-fake-browser-update#0'
const DRIVE = 'general-admin-pc-alert#1'
const actionId = (eventId: string, control: string) => ITEMS.find((i) => i.eventId === eventId)!.beat.actions.find((a) => a.control === control)!.id

function setup(items = ITEMS) {
  const onInspect = vi.fn(), onDecision = vi.fn(), onUnbound = vi.fn()
  const r = render(<div style={{ width: 1280, height: 720 }}><PcDesktop level={1} world={FIXTURE_WORLD} items={items} onInspect={onInspect} onDecision={onDecision} onUnbound={onUnbound} /></div>)
  return { ...r, onInspect, onDecision, onUnbound }
}
const openApp = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const win = (title: RegExp) => within(screen.getByRole('dialog', { name: title }))
const inspected = (fn: ReturnType<typeof vi.fn>, eventId: string) => fn.mock.calls.filter((c) => c[0] === eventId).map((c) => c[1])

beforeEach(() => { useWorldStore.setState({ world: FIXTURE_WORLD }); useWorldStore.getState().startClock() })
afterEach(() => useWorldStore.getState().reset())

describe('neutral controls inspect, never decide', () => {
  it('mail.headers: message details report the sender fields', () => {
    const { onInspect, onDecision } = setup()
    openApp(/^Mail$/)
    fireEvent.click(win(/Mail/).getByText('New sign-in to your account'))
    fireEvent.click(win(/Mail/).getByRole('button', { name: /message details/i }))
    expect(inspected(onInspect, SIGNIN)).toContain('from')
    expect(win(/Mail/).getAllByText(/security@acrne\.test/).length).toBeGreaterThan(0)
    expect(onDecision).not.toHaveBeenCalled()
  })

  it('files.properties: shows the full name with extension and reports the file fields', () => {
    const { onInspect, onDecision } = setup()
    openApp(/^File Explorer$/)
    fireEvent.click(win(/File Explorer/).getByRole('button', { name: /Salary review \(E:\)/ }))
    fireEvent.contextMenu(win(/File Explorer/).getByText('Salary review (safe copy).pdf')) // Windows hides .lnk
    fireEvent.click(screen.getByRole('menuitem', { name: 'Properties' }))
    const props = within(screen.getByRole('dialog', { name: /Properties/ }))
    expect(props.getByDisplayValue('Salary review (safe copy).pdf.lnk')).toBeInTheDocument()
    expect(inspected(onInspect, DRIVE)).toEqual(expect.arrayContaining(['file.type', 'file.target']))
    expect(onDecision).not.toHaveBeenCalled()
  })

  it('browser.padlock: site information reports the address', () => {
    const { onInspect, onDecision } = setup()
    openApp(/^Browser$/)
    fireEvent.click(win(/Browser/).getByRole('tab', { name: /Meridian Browser update/ }))
    fireEvent.click(win(/Browser/).getByRole('button', { name: /view site information/i }))
    expect(inspected(onInspect, UPDATE)).toContain('page.url')
    expect(win(/Browser/).getAllByText(/industry-weekly\.example\.net/).length).toBeGreaterThan(0)
    expect(onDecision).not.toHaveBeenCalled()
  })

  it('a bookmark check shows its answer and reports verify.N, never decides', () => {
    const { onInspect, onDecision } = setup()
    openApp(/^Browser$/)
    fireEvent.click(win(/Browser/).getByRole('button', { name: 'My account' }))
    expect(win(/Browser/).getByText(/No other sign-ins today/)).toBeInTheDocument()
    expect(inspected(onInspect, SIGNIN)).toContain('verify.1')
    expect(onDecision).not.toHaveBeenCalled()
  })
})

describe('decisions', () => {
  it('Report decides the mail once, with the tells seen so far', () => {
    const { onDecision } = setup()
    openApp(/^Mail$/)
    const mail = win(/Mail/)
    fireEvent.click(mail.getByText('New sign-in to your account'))
    fireEvent.click(mail.getByRole('button', { name: /message details/i }))
    fireEvent.click(mail.getByRole('button', { name: /^Report$/ }))
    expect(onDecision).toHaveBeenCalledTimes(1)
    expect(onDecision).toHaveBeenCalledWith({ eventId: SIGNIN, actionId: actionId(SIGNIN, 'mail.report'), tells: expect.arrayContaining(['from']) })
    act(() => { fireEvent.click(mail.getByRole('button', { name: /^Report$/ })) }) // disabled once decided
    expect(onDecision).toHaveBeenCalledTimes(1)
  })

  it('a decisive control the beat does not bind decides nothing', () => {
    const { onDecision, onUnbound } = setup()
    openApp(/^Mail$/)
    fireEvent.click(win(/Mail/).getByText('New sign-in to your account'))
    fireEvent.click(win(/Mail/).getByRole('button', { name: /^Delete$/ }))
    expect(onDecision).not.toHaveBeenCalled()
    expect(onUnbound).toHaveBeenCalledWith(SIGNIN, 'mail.delete', undefined)
  })

  it('ClickFix: copy, Run, paste, OK → run.execute', () => {
    const { onDecision, onInspect } = setup()
    openApp(/^Browser$/)
    fireEvent.click(win(/Browser/).getByRole('tab', { name: /Meridian Browser update/ }))
    fireEvent.click(win(/Browser/).getByRole('button', { name: 'Copy fix' }))
    fireEvent.keyDown(screen.getByTestId('pc-root'), { key: 'r', metaKey: true })
    const run = within(screen.getByRole('dialog', { name: 'Run' }))
    fireEvent.keyDown(run.getByRole('textbox'), { key: 'v', ctrlKey: true })
    expect((run.getByRole('textbox') as HTMLInputElement).value).toMatch(/powershell/)
    expect(inspected(onInspect, UPDATE)).toContain('clipboard')
    fireEvent.click(run.getByRole('button', { name: 'OK' }))
    expect(onDecision).toHaveBeenCalledWith(expect.objectContaining({ eventId: UPDATE, actionId: actionId(UPDATE, 'run.execute') }))
  })
})

describe('shell', () => {
  it('Alt-Tab switches the focused window', () => {
    setup()
    openApp(/^Mail$/)
    openApp(/^Browser$/)
    const root = screen.getByTestId('pc-root')
    fireEvent.keyDown(root, { key: 'Tab', altKey: true })
    expect(screen.getByRole('listbox', { name: /switch windows/i })).toBeInTheDocument()
    fireEvent.keyUp(root, { key: 'Alt' })
    expect(screen.getByRole('dialog', { name: /Mail/ }).getAttribute('data-focused')).toBe('true')
  })

  it('the tray clock is the sim clock', () => {
    setup()
    expect(screen.getByTestId('tray-clock').textContent).toContain('09:')
  })

  it('a new item raises one toast; at most three show', () => {
    const { rerender } = setup(ITEMS.slice(0, 1))
    expect(screen.queryAllByRole('status', { name: /notification/i })).toHaveLength(0)
    const props = { level: 1 as const, world: FIXTURE_WORLD, onInspect: vi.fn(), onDecision: vi.fn() }
    rerender(<div><PcDesktop {...props} items={ITEMS.slice(0, 6)} /></div>)
    expect(screen.queryAllByRole('status', { name: /notification/i })).toHaveLength(3)
  })
})

describe('no hints before a decision', () => {
  it('every app, every item: no score, attack names, verdicts or unresolved tokens', () => {
    setup()
    for (const app of [/^Mail$/, /^Browser$/, /^File Explorer$/, /^Windows Security$/, /^Chat$/]) openApp(app)
    const text = document.body.textContent ?? ''
    expect(text.match(/THREAT|INVESTIGATE|SCORE/g)).toBeNull() // the game's labels (Windows' own "threat protection" is fine)
    expect(text.match(/\{\{|TechCorp|\bpts\b|\bpoints?\b|phishing attempt|spoof|lookalike|look-alike/gi)).toBeNull()
  })
})
