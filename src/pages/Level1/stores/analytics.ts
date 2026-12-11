import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/store/authStore'

// Task A6: the browser no longer writes points_ledger, events or module_progress (A1 made those
// tables read-only for clients; the writes failed silently). Results, XP, module scores and badges are
// written by the level1-session Edge Function. Only profiles.last_active, which a player may update, is
// kept fresh here for the live "active users" metric.

/** Fire-and-forget: keeps profiles.last_active fresh. Never throws. */
function touchLastActive(userId: string): void {
  void supabase
    .from('profiles')
    .update({ last_active: new Date().toISOString() })
    .eq('id', userId)
    .then(({ error }) => {
      if (error) console.error('[analytics] last_active update failed', error)
    })
}

/** Called when an objective is resolved. Marks the player active; the outcome itself is not sent. */
export function recordObjectiveOutcome(_params: {
  pointId: number
  outcome: 'completed' | 'failed'
  scoreDelta: number
  reason?: string
}): void {
  const { userId } = useAuthStore.getState()
  if (userId) touchLastActive(userId)
}

/** Called when Level 1 ends. Marks the player active; the result is saved by completeLevel1. */
export function recordLevelComplete(_params: {
  status: 'completed' | 'failed' | 'in-progress'
  score: number
  completedAttacks?: number
  failedAttacks?: number
}): void {
  const { userId } = useAuthStore.getState()
  if (userId) touchLastActive(userId)
}
