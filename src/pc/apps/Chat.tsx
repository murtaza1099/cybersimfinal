// Task C3: Chat. Two kinds of conversation: threads the content binds replies to (chat.reply.send:thread:<slug>),
// and colleagues you can ask to confirm something (chat checks: the answer is a verify.N row, never a decision).
import { useState } from 'react'
import { chatContactOf, checkSurface } from '../checks'
import { actionsOf, artifactOf, pageOf, rowsOf, usePc, type PcItem } from '../pcContext'
import { ActionLines, Btn, Empty, StatusBar } from '../ui'
import { useStatus } from '../useStatus'
import { tookEffect } from '../effects'
import { win } from '../theme'

const THREAD_NAMES: Record<string, string> = { it: 'IT Service Desk', hr: 'HR', security: 'Security team', manager: 'My manager', finance: 'Finance', cfo: 'CFO' }
const threadName = (slug: string) => THREAD_NAMES[slug] ?? (slug.charAt(0).toUpperCase() + slug.slice(1)).replace(/[-_]/g, ' ')
const topicOf = (item: PcItem) => artifactOf(item).subject || pageOf(item)?.title || 'something I received'

interface Convo { id: string; name: string; kind: 'thread' | 'check'; entries: { item: PcItem; key?: string; value?: string; replies?: { id: string; arg: string; label: string }[] }[] }

export function ChatApp() {
  const pc = usePc()
  const convos = new Map<string, Convo>()
  const add = (id: string, name: string, kind: Convo['kind'], entry: Convo['entries'][number]) => {
    const c = convos.get(id) ?? { id, name, kind, entries: [] }
    c.entries.push(entry)
    convos.set(id, c)
  }
  for (const i of pc.items) {
    const byThread = new Map<string, { id: string; arg: string; label: string }[]>()
    for (const a of actionsOf(i, 'chat.reply.send')) { const slug = a.arg.replace(/^thread:/, ''); byThread.set(slug, [...(byThread.get(slug) ?? []), a]) }
    for (const [slug, replies] of byThread) add(`thread:${slug}`, threadName(slug), 'thread', { item: i, replies })
    for (const r of rowsOf(i)) if (r.key.startsWith('verify.') && checkSurface(r.label ?? '') === 'chat') {
      const name = chatContactOf(r.label ?? '')
      add(`ask:${name}`, name, 'check', { item: i, key: r.key, value: r.value })
    }
  }
  const list = [...convos.values()]
  const [openId, setOpenId] = useState<string | null>(null)
  const open = list.find((c) => c.id === openId)
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
      <div role="list" aria-label="Chats" style={{ width: 'min(240px, 40%)', flexShrink: 0, borderRight: `1px solid ${win.border}`, overflowY: 'auto' }}>
        {list.length === 0 && <Empty>No chats yet.</Empty>}
        {list.map((c) => (
          <div role="listitem" key={c.id} data-convo={c.id} onClick={() => setOpenId(c.id)} style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: `1px solid ${win.border}`, background: c.id === openId ? win.surface3 : undefined }}>{c.name}</div>
        ))}
      </div>
      {open ? <Conversation key={open.id} convo={open} /> : <Empty>Select a chat</Empty>}
    </div>
  )
}

function Conversation({ convo }: { convo: Convo }) {
  const pc = usePc()
  const [asked, setAsked] = useState<Record<string, true>>({})
  const [said, setSaid] = useState<Record<string, string>>({})
  const [status, , after] = useStatus()
  const bubble = (mine: boolean, text: string, key: string) => (
    <div key={key} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '78%', padding: '8px 12px', borderRadius: 8, background: mine ? '#3b3f8f' : win.surface3, lineHeight: 1.5 }}>{text}</div>
  )
  return (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '10px 14px', borderBottom: `1px solid ${win.border}`, fontWeight: 600 }}>{convo.name}</div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {convo.entries.map((e, n) => {
          const k = `${e.item.eventId}:${e.key ?? n}`
          if (convo.kind === 'check') {
            const question = `Can you check something for me? "${topicOf(e.item)}"`
            return asked[k]
              ? [bubble(true, question, `${k}q`), bubble(false, e.value ?? '', `${k}a`)]
              : <div key={k}><Btn primary accent onClick={() => { setAsked((a) => ({ ...a, [k]: true })); pc.inspect(e.item.eventId, e.key!) }}>Ask about "{topicOf(e.item)}"</Btn></div>
          }
          const decided = pc.isDecided(e.item.eventId)
          return (
            <div key={k} style={{ display: 'grid', gap: 6 }}>
              <div style={{ color: win.textDim }}>About "{topicOf(e.item)}"</div>
              {said[k] && bubble(true, said[k], `${k}said`)}
              {decided ? <ActionLines eventId={e.item.eventId} /> : !said[k] && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {e.replies!.map((r) => <Btn key={r.id} primary accent data-control={`chat.reply.send:${r.arg}`} data-item={e.item.eventId} onClick={() => {
                    const res = pc.emit(e.item.eventId, 'chat.reply.send', r.arg)
                    after(res, 'chat.reply.send')
                    if (tookEffect(res)) setSaid((m) => ({ ...m, [k]: r.label })) // C4: the message is sent either way
                  }}>{r.label}</Btn>)}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <StatusBar text={status} />
    </div>
  )
}
