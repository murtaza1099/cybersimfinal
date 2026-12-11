// Task C3: what every PC app shares: the world, the items (server beats), and the two outputs (inspect / decision).
import { createContext, useContext } from 'react'
import type { BeatView, EventView } from '../../supabase/functions/level1-session/handlers'
import type { WorldView } from '@/world/useWorld'

export interface PcDecision { eventId: string; actionId: string; tells: string[] }
export type PcItem = Omit<EventView, 'beat'> & { beat: BeatView }

export type AppId = 'mail' | 'browser' | 'files' | 'security' | 'chat'
export const PINNED: AppId[] = ['mail', 'browser', 'files', 'chat', 'security']
export const APP_TITLES: Record<AppId, string> = { mail: 'Mail', browser: 'Browser', files: 'File Explorer', security: 'Windows Security', chat: 'Chat' }

/** What a control did: decided a beat, was a check (evidence only), neutral, or decisive but not bound here. */
export type EmitResult = 'decided' | 'check' | 'neutral' | 'unbound' | 'closed'

export interface PcApi {
  world: WorldView
  items: PcItem[]
  isDecided: (eventId: string) => boolean
  /** Sim time (HH:MM) the item arrived on the PC. */
  timeOf: (eventId: string) => string
  /** The action id that decided an item, once decided. */
  decisionOf: (eventId: string) => string | undefined
  /** A control used on an item. Bound → onDecision (once per item); otherwise nothing is decided. */
  emit: (eventId: string, control: string, arg?: string) => EmitResult
  /** A neutral look at fields of an item (headers, padlock, properties, hover, a check's answer). */
  inspect: (eventId: string, ...fields: string[]) => void
  openApp: (app: AppId, focus?: string) => void
  focusOf: (app: AppId) => string | undefined
  setFocus: (app: AppId, eventId: string | undefined) => void
  clipboard: string
  /** `source`: the item whose page put the text there (Run reports `clipboard` and runs it for that item). */
  setClipboard: (text: string, source?: string) => void
  openRun: () => void
}

export const PcContext = createContext<PcApi | null>(null)
export function usePc(): PcApi {
  const v = useContext(PcContext)
  if (!v) throw new Error('usePc outside PcDesktop')
  return v
}

export interface DataRow { key: string; label?: string; value?: string }
export interface Artifact { from?: string; replyTo?: string; subject?: string; body?: string; finePrint?: string; attachment?: string }
export interface RecordRow { app: string; table: string; id: string; title: string; status?: string; fields?: { key: string; value: string }[]; actions?: { key: string; value: string }[] }
export interface FileRow { name: string; size?: string; folder?: string; kind?: string }
export interface Page { template?: string; title?: string; url?: string; fields?: { label: string; value: string }[] }

export const rowsOf = (item: PcItem): DataRow[] => (Array.isArray(item.beat.supportingData) ? (item.beat.supportingData as DataRow[]) : [])
export const rows = (item: PcItem, prefix: string) => rowsOf(item).filter((r) => r.key === prefix || r.key.startsWith(`${prefix}.`))
export const row = (item: PcItem, key: string) => rowsOf(item).find((r) => r.key === key)
export const artifactOf = (item: PcItem): Artifact => (item.beat.artifact ?? {}) as Artifact
export const recordsOf = (item: PcItem): RecordRow[] => (Array.isArray(item.beat.records) ? (item.beat.records as RecordRow[]) : [])
export const filesOf = (item: PcItem): FileRow[] => (Array.isArray(item.beat.files) ? (item.beat.files as FileRow[]) : [])
export const pageOf = (item: PcItem): Page | null => (item.beat.page && typeof item.beat.page === 'object' ? (item.beat.page as Page) : null)
export const actionsOf = (item: PcItem, control: string) => item.beat.actions.filter((a) => a.control === control)
export const hostOf = (item: PcItem) => item.beat.host ?? ''

/** "Name <addr@domain>" → { name, address }. */
export function parseSender(from: string | undefined): { name: string; address: string } {
  const f = (from ?? '').trim()
  const m = /^(.*?)\s*<([^>]+)>$/.exec(f)
  const address = (m ? m[2] : f.includes('@') && !f.includes(' ') ? f : '').trim()
  return { name: (m ? m[1] : address ? '' : f).trim() || address, address }
}

/** Content describes on-page buttons as "[Copy fix]"; the PC draws real buttons, so the markers go. */
export const bodyText = (text: string | undefined) =>
  (text ?? '').split('\n').filter((l) => !/^\s*(\[[^\]\n]{1,40}\]\s*)+$/.test(l)).join('\n').trim()
/** The "[Copy fix]" style markers in a body, in order. */
export const bodyButtons = (text: string | undefined) => Array.from((text ?? '').matchAll(/\[([^\]\n]{1,40})\]/g)).map((m) => m[1])
