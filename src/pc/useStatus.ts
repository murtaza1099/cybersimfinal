// The status line at the foot of a window: hover targets, and what a control just did (C4: the real Windows effect,
// the same whether or not it was the player's decision).
import { useState } from 'react'
import type { EmitResult } from './pcContext'
import { EFFECT_TEXT, tookEffect } from './effects'

export function useStatus(): [string, (s: string) => void, (r: EmitResult, control?: string) => void] {
  const [status, setStatus] = useState('')
  return [status, setStatus, (r, control) => setStatus(control && tookEffect(r) ? EFFECT_TEXT[control] ?? '' : '')]
}
