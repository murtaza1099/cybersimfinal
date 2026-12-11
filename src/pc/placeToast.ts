// Task C3: where toasts go. Bottom-right above the taskbar, max 3 stacked (newest lowest), 8 px apart, and never
// over a [data-primary] button: a toast that would cover one moves up above it, else to the left of it.
export interface Rect { left: number; top: number; right: number; bottom: number }
export interface Size { width: number; height: number }

const MARGIN = 12
const GAP = 8
export const MAX_TOASTS = 3

const hits = (a: Rect, b: Rect) => a.left < b.right + GAP && b.left < a.right + GAP && a.top < b.bottom + GAP && b.top < a.bottom + GAP

/** `sizes` newest first. Returns one rect per shown toast (at most 3), in the same order. */
export function placeToasts(area: Rect, sizes: Size[], primaries: Rect[]): Rect[] {
  const placed: Rect[] = []
  // Columns to try, right edges: the dock, then just left of each primary (rightmost first).
  const columns = [area.right - MARGIN, ...primaries.map((p) => p.left - GAP).sort((a, b) => b - a)]
  for (const size of sizes.slice(0, MAX_TOASTS)) {
    const spot = columns.map((right) => scan(area, right, size, [...primaries, ...placed])).find(Boolean)
    placed.push(spot ?? { left: area.left + MARGIN, top: area.top + MARGIN, right: area.left + MARGIN + size.width, bottom: area.top + MARGIN + size.height })
  }
  return placed
}

/** From the bottom of one column upwards, the first spot clear of every obstacle. */
function scan(area: Rect, right: number, size: Size, obstacles: Rect[]): Rect | null {
  const left = right - size.width
  if (left < area.left + MARGIN) return null
  let bottom = area.bottom - MARGIN
  for (;;) {
    const r = { left, right, bottom, top: bottom - size.height }
    if (r.top < area.top + MARGIN) return null
    const blocking = obstacles.filter((o) => hits(r, o))
    if (!blocking.length) return r
    bottom = Math.min(...blocking.map((o) => o.top)) - GAP
  }
}

/**
 * How far to move `r` up so it overlaps no obstacle (8 px gap), moving past each one it hits; 0 when already clear;
 * null when that would push it above `minTop`.
 */
export function liftAbove(r: Rect, obstacles: Rect[], minTop: number): number | null {
  let lift = 0
  for (;;) {
    const moved = { ...r, top: r.top - lift, bottom: r.bottom - lift }
    if (moved.top < minTop) return null
    const blocking = obstacles.filter((o) => hits(moved, o))
    if (!blocking.length) return lift
    lift = r.bottom - Math.min(...blocking.map((o) => o.top)) + GAP
  }
}
