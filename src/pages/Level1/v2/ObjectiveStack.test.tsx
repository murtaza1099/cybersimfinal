// L1-UX: the objective stack on the right, under the HUD. The current item's card; a finished item is struck through
// and marked done (✓, dimmed) before it slides up into a short list of done items (at most 3 lines).
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ObjectiveStack, { STACK_TOP, type StackItem } from './ObjectiveStack'
import { HUD_COMPACT } from '../components/hud/hudLayout'

const item = (n: number): StackItem => ({ id: `e${n}`, place: 'Desk phone', title: `Incoming call ${n}`, detail: '09:40, at your desk' })
const px = (el: HTMLElement) => parseFloat(getComputedStyle(el).fontSize || '0')

describe('ObjectiveStack', () => {
  it('shows the current item as the notice card (place, notification, setting)', () => {
    render(<ObjectiveStack current={item(1)} leaving={null} done={[]} />)
    const card = screen.getByTestId('v2-notice')
    expect(card.dataset.state).toBe('current')
    expect(card.textContent).toContain('DESK PHONE')
    expect(card.textContent).toContain('Incoming call 1')
    expect(card.textContent).toContain('09:40, at your desk')
  })

  it('sits below the compact HUD, right side, at most 360 px wide', () => {
    render(<ObjectiveStack current={item(1)} leaving={null} done={[]} />)
    const stack = screen.getByTestId('objective-stack')
    expect(STACK_TOP).toBeGreaterThanOrEqual(HUD_COMPACT.top + HUD_COMPACT.height + 6)
    expect(stack.style.top).toBe(`${STACK_TOP}px`)
    expect(stack.style.right).toBe('12px')
    expect(stack.style.width).toBe('360px')
  })

  it('a finished item: struck through, ✓, dimmed, marked done', () => {
    render(<ObjectiveStack current={null} leaving={item(2)} done={[]} />)
    const card = screen.getByTestId('objective-leaving')
    expect(card.dataset.state).toBe('done')
    expect(card.textContent).toContain('✓')
    expect(card.querySelector('[data-struck]')).not.toBeNull()
    expect(getComputedStyle(card.querySelector('[data-struck]')!).textDecoration).toContain('line-through')
    expect(Number(card.style.opacity)).toBeLessThan(1)
  })

  it('keeps at most 3 done items, newest last, each struck through', () => {
    render(<ObjectiveStack current={item(6)} leaving={null} done={[1, 2, 3, 4, 5].map(item)} />)
    const done = screen.getAllByTestId('objective-done')
    expect(done).toHaveLength(3)
    expect(done.map((d) => d.textContent)).toEqual([expect.stringContaining('call 3'), expect.stringContaining('call 4'), expect.stringContaining('call 5')])
    for (const d of done) {
      expect(d.textContent).toContain('✓')
      expect(getComputedStyle(d).textDecoration).toContain('line-through')
    }
  })

  it('no text under 13 px; never a score, grade or verdict', () => {
    const { container } = render(<ObjectiveStack current={item(6)} leaving={item(5)} done={[1, 2].map(item)} />)
    for (const el of container.querySelectorAll<HTMLElement>('*')) if (el.style.fontSize) expect(px(el)).toBeGreaterThanOrEqual(13)
    expect(container.textContent).not.toMatch(/score|points|pts|correct|wrong|safe|unsafe|threat/i)
  })

  it('renders nothing when there is nothing to show', () => {
    const { container } = render(<ObjectiveStack current={null} leaving={null} done={[]} />)
    expect(container.textContent).toBe('')
  })
})
