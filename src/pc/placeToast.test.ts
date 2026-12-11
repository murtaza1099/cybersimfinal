// Task C3 (backlog): a toast docks bottom-right above the taskbar and never covers a [data-primary] button.
import { describe, expect, it } from 'vitest'
import { placeToasts, type Rect } from './placeToast'

const area: Rect = { left: 0, top: 0, right: 900, bottom: 460 } // desktop above the taskbar
const size = { width: 300, height: 80 }
const rect = (left: number, top: number, w: number, h: number): Rect => ({ left, top, right: left + w, bottom: top + h })
const overlaps = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

describe('placeToasts', () => {
  it('docks bottom-right with a margin when nothing is in the way', () => {
    expect(placeToasts(area, [size], [])).toEqual([rect(588, 368, 300, 80)])
  })

  it('stacks up to three, newest at the bottom, never more than three', () => {
    const r = placeToasts(area, [size, size, size, size], [])
    expect(r).toHaveLength(3)
    expect(r.map((t) => t.top)).toEqual([368, 280, 192])
  })

  it('moves above a primary button that the dock would cover (Report phishing)', () => {
    const report = rect(600, 400, 260, 36)
    const [t] = placeToasts(area, [size], [report])
    expect(overlaps(t, report)).toBe(false)
    expect(t.bottom).toBeLessThanOrEqual(report.top - 8)
    expect(t.right).toBe(888)
  })

  it('when above does not fit, goes left of the buttons; never outside the area', () => {
    const tall = rect(560, 60, 320, 380) // a column of buttons on the right
    const [t] = placeToasts(area, [size], [tall])
    expect(overlaps(t, tall)).toBe(false)
    expect(t.left).toBeGreaterThanOrEqual(0)
    expect(t.bottom).toBeLessThanOrEqual(460)
  })

  it('keeps every stacked toast clear of every primary', () => {
    const btns = [rect(600, 400, 260, 36), rect(600, 300, 260, 36)]
    for (const t of placeToasts(area, [size, size], btns)) for (const b of btns) expect(overlaps(t, b)).toBe(false)
  })
})

describe('liftAbove (ARIA bubble)', () => {
  it('0 when clear; otherwise how far up to clear every primary; null when that leaves the screen', async () => {
    const { liftAbove } = await import('./placeToast')
    const aria = rect(20, 600, 300, 100) // bottom-left, 600..700
    expect(liftAbove(aria, [rect(600, 600, 100, 40)], 0)).toBe(0)
    expect(liftAbove(aria, [rect(100, 650, 200, 40)], 0)).toBe(700 - 650 + 8)
    expect(liftAbove(aria, [rect(100, 650, 200, 40), rect(0, 560, 400, 40)], 0)).toBe(700 - 560 + 8)
    expect(liftAbove(aria, [rect(0, 50, 400, 640)], 0)).toBeNull()
  })
})
