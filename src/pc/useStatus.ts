// Task C3: the status line at the foot of a window: hover targets, and what an unbound control did (nothing).
import { useState } from 'react'
import type { EmitResult } from './pcContext'

const UNBOUND_TEXT = "That isn't available right now."

export function useStatus(): [string, (s: string) => void, (r: EmitResult) => void] {
  const [status, setStatus] = useState('')
  return [status, setStatus, (r) => setStatus(r === 'unbound' ? UNBOUND_TEXT : '')]
}
