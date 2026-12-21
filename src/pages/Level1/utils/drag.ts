// L1-UX: dragging to look around must not open a "?" marker; only a click without a drag does.

/** Moving more than this between press and release (or at any point while pressed) is a drag, not a click. */
export const DRAG_PX = 6
export type Pt = { x: number; y: number }
/** A click with no press before it (keyboard, a scripted click) is a click; else it is a drag past DRAG_PX. */
export function wasDrag(down: Pt | null, up: Pt): boolean {
  return !!down && Math.hypot(up.x - down.x, up.y - down.y) > DRAG_PX
}
