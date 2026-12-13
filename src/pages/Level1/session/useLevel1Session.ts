// Task C4 interface: useLevel1Session(): { pack, world, open(eventId), decide(eventId, actionId, tells), finish() }.
import { useSessionStore } from './sessionStore'
import { useWorld } from '@/world/useWorld'

export function useLevel1Session() {
  const pack = useSessionStore((s) => s.pack)
  const world = useWorld()
  const open = useSessionStore((s) => s.open)
  const decide = useSessionStore((s) => s.decide)
  const finish = useSessionStore((s) => s.finish)
  return { pack, world, open, decide, finish }
}
