// L1-UX: a "?" Help button next to EXIT opens a small overlay (look around, open items, Esc, timer and count). A
// one-time start hint (3 tips) shows on the first run and, once dismissed, does not come back.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HelpButton, StartHint, HINT_KEY } from './Help'

beforeEach(() => { localStorage.clear() })
afterEach(() => { vi.restoreAllMocks() })

describe('HelpButton', () => {
  it('opens the help overlay with the four topics', () => {
    render(<HelpButton />)
    expect(screen.queryByTestId('help-overlay')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /help/i }))
    const text = screen.getByTestId('help-overlay').textContent ?? ''
    expect(text).toMatch(/drag/i)
    expect(text).toMatch(/"\?"|\?/)
    expect(text).toMatch(/esc/i)
    expect(text).toMatch(/2 \/ 6/)
    expect(text).toMatch(/timer|time/i)
  })

  it('Esc closes the overlay and does not reach the EXIT handler', () => {
    const exit = vi.fn()
    document.addEventListener('keydown', exit)
    render(<HelpButton />)
    fireEvent.click(screen.getByRole('button', { name: /help/i }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('help-overlay')).toBeNull()
    expect(exit).not.toHaveBeenCalled()
    document.removeEventListener('keydown', exit)
  })

  it('the close button closes it; the help button is at least 13 px', () => {
    render(<HelpButton />)
    const btn = screen.getByRole('button', { name: /help/i })
    expect(parseFloat(btn.style.fontSize)).toBeGreaterThanOrEqual(13)
    fireEvent.click(btn)
    fireEvent.click(screen.getByRole('button', { name: /close help/i }))
    expect(screen.queryByTestId('help-overlay')).toBeNull()
  })
})

describe('StartHint', () => {
  it('shows three tips the first time', () => {
    render(<StartHint show />)
    expect(screen.getByTestId('start-hint').querySelectorAll('li')).toHaveLength(3)
  })

  it('once dismissed it does not come back', () => {
    const first = render(<StartHint show />)
    act(() => { fireEvent.click(screen.getByRole('button', { name: /got it/i })) })
    expect(screen.queryByTestId('start-hint')).toBeNull()
    expect(localStorage.getItem(HINT_KEY)).toBe('1')
    first.unmount()
    render(<StartHint show />)
    expect(screen.queryByTestId('start-hint')).toBeNull()
  })

  it('works when storage is blocked (shows, dismisses, no crash)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    render(<StartHint show />)
    fireEvent.click(screen.getByRole('button', { name: /got it/i }))
    expect(screen.queryByTestId('start-hint')).toBeNull()
  })

  it('hidden while show is false (intro, a device open)', () => {
    render(<StartHint show={false} />)
    expect(screen.queryByTestId('start-hint')).toBeNull()
  })
})
