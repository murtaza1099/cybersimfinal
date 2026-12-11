// Task C3: measures the desktop and its [data-primary] buttons and places toasts with placeToasts().
import { useLayoutEffect, useState, type RefObject } from 'react'
import { placeToasts, type Rect, type Size } from './placeToast'

/** Visible primary buttons inside `container`, in container coordinates. */
export function primaryRects(container: HTMLElement): Rect[] {
  const base = container.getBoundingClientRect()
  return Array.from(container.querySelectorAll<HTMLElement>('[data-primary]'))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ left: r.left - base.left, top: r.top - base.top, right: r.right - base.left, bottom: r.bottom - base.top }))
}

/**
 * Positions (left/top, container coordinates) for toasts rendered inside `containerRef`, which sits on a taskbar
 * `taskbarHeight` px tall. Re-measured every 250 ms while toasts show (windows move, apps change). Null until measured
 * or when there is no layout (jsdom): callers then keep their default dock.
 */
export function useToastPlacement(containerRef: RefObject<HTMLElement>, sizes: Size[], taskbarHeight: number): Rect[] | null {
  const [rects, setRects] = useState<Rect[] | null>(null)
  const key = sizes.map((s) => `${s.width}x${s.height}`).join(',')
  useLayoutEffect(() => {
    if (!sizes.length) { setRects(null); return }
    const measure = () => {
      const el = containerRef.current
      if (!el) return
      const { width, height } = el.getBoundingClientRect()
      if (!width || !height) { setRects(null); return }
      const next = placeToasts({ left: 0, top: 0, right: width, bottom: height - taskbarHeight }, sizes, primaryRects(el))
      setRects((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    measure()
    const t = setInterval(measure, 250)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `sizes`
  }, [containerRef, key, taskbarHeight])
  return rects
}
