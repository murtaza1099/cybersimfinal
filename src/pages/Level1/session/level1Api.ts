// Task C4: the browser side of level1-session (A5). The server decides everything (beats, grades, score); this only
// sends what the player did. Network failures and 5xx are retried with the identical request: decide/open/finish are
// idempotent on the server, so a retry can never count twice. 4xx is not retried.
import type { BeatView, FinishResult, Level1Pack } from '../../../../supabase/functions/level1-session/handlers'

export type Invoke = (name: string, options: { method: 'POST'; body: unknown }) => Promise<{ data: unknown; error: unknown }>
export interface Level1Api {
  start(): Promise<{ sessionId: string; pack: Level1Pack }>
  open(sessionId: string, eventId: string): Promise<{ ok: true; beat?: BeatView }>
  decide(sessionId: string, eventId: string, actionId: string, tells: string[]): Promise<{ reaction: string; nextBeat?: BeatView }>
  finish(sessionId: string): Promise<FinishResult>
}

export class Level1ApiError extends Error {
  constructor(message: string, readonly status: number | null) { super(message) }
}

const statusOf = (error: unknown): number | null => {
  const ctx = (error as { context?: { status?: unknown } } | null)?.context
  return typeof ctx?.status === 'number' ? ctx.status : null
}
const retryable = (status: number | null) => status === null || status >= 500

export function createLevel1Api(invoke: Invoke, opts: { attempts?: number; sleep?: (ms: number) => Promise<void> } = {}): Level1Api {
  const attempts = opts.attempts ?? 4
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  async function call<T>(path: string, body: unknown): Promise<T> {
    let last: Level1ApiError | null = null
    for (let n = 0; n < attempts; n++) {
      if (n > 0) await sleep(400 * 2 ** (n - 1))
      let res: { data: unknown; error: unknown }
      try { res = await invoke(`level1-session/${path}`, { method: 'POST', body }) }
      catch (e) { res = { data: null, error: e } }
      if (!res.error) return res.data as T
      const status = statusOf(res.error)
      last = new Level1ApiError((res.error as Error)?.message ?? 'request failed', status)
      if (!retryable(status)) break
    }
    throw last!
  }
  return {
    start: () => call('start', {}),
    open: (sessionId, eventId) => call('open', { sessionId, eventId }),
    decide: (sessionId, eventId, actionId, tells) => call('decide', { sessionId, eventId, actionId, tells }),
    finish: (sessionId) => call('finish', { sessionId }),
  }
}
