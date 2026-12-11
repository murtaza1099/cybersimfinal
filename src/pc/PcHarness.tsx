// Task C3: DEV-only page (/dev/pc) that mounts the PC with real bank beats (src/pc/fixtures/general.json) in the
// same frame Level 1 uses. For tests/visual/pc.spec.ts and manual review. ?items=N starts with N items;
// window.__pc.deliver() brings the next one; window.__pc.log holds what the PC reported.
import { useEffect, useMemo, useState } from 'react'
import { PcDesktop } from './Desktop'
import type { PcDecision, PcItem } from './pcContext'
import fixture from './fixtures/general.json'
import { FIXTURE_WORLD, useWorldStore } from '@/world/useWorld'

type Log = { inspect: [string, string][]; decisions: PcDecision[]; unbound: [string, string, string?][] }
declare global { interface Window { __pc?: { deliver: () => void; log: Log } } }

const ALL = fixture as unknown as PcItem[]

export default function PcHarness() {
  const initial = Number(new URLSearchParams(location.search).get('items') ?? ALL.length)
  const [count, setCount] = useState(Math.min(initial, ALL.length))
  const log = useMemo<Log>(() => ({ inspect: [], decisions: [], unbound: [] }), [])
  useEffect(() => {
    useWorldStore.setState({ world: FIXTURE_WORLD })
    useWorldStore.getState().startClock()
    window.__pc = { deliver: () => setCount((c) => Math.min(c + 1, ALL.length)), log }
    return () => { delete window.__pc }
  }, [log])
  const items = ALL.slice(0, count)
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#05070d', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div data-pc-frame style={{ width: 'min(1280px, calc(100vw - 16px))', height: 'min(800px, calc(100vh - 16px))', borderRadius: 10, overflow: 'hidden', border: '1px solid rgba(76,194,255,0.2)', boxShadow: '0 32px 80px rgba(0,0,0,0.85)' }}>
        <PcDesktop level={1} world={FIXTURE_WORLD} items={items}
          onInspect={(e, f) => log.inspect.push([e, f])}
          onDecision={(d) => log.decisions.push(d)}
          onUnbound={(e, c, a) => log.unbound.push([e, c, a])} />
      </div>
    </div>
  )
}
