// L1-UX: dragging to look around must not open a "?" marker; only a click without a drag does.
import { describe, expect, it } from 'vitest'
import { DRAG_PX, wasDrag } from './drag'

describe('wasDrag', () => {
  it('a click without a press (keyboard, scripted click) is not a drag', () => {
    expect(wasDrag(null, { x: 10, y: 10 })).toBe(false)
  })
  it('a press and release in place, or a small wobble, is a click', () => {
    expect(wasDrag({ x: 100, y: 100 }, { x: 100, y: 100 })).toBe(false)
    expect(wasDrag({ x: 100, y: 100 }, { x: 103, y: 102 })).toBe(false)
  })
  it(`moving more than ${DRAG_PX} px between press and release is a drag`, () => {
    expect(wasDrag({ x: 100, y: 100 }, { x: 100 + DRAG_PX + 1, y: 100 })).toBe(true)
    expect(wasDrag({ x: 100, y: 100 }, { x: 95, y: 130 })).toBe(true)
  })
})
