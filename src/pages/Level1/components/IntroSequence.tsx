import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useDataStore } from '@/store/dataStore'
import { useAudioStore } from '../stores/audioStore'
import { greetingFor, useWorld } from '@/world/useWorld'
import { colors, fonts } from '../styles/theme'

// ─── One-time keyframes / hover styles ───────────────────────────────────────
if (typeof document !== 'undefined' && !document.getElementById('intro-kf')) {
  const s = document.createElement('style')
  s.id = 'intro-kf'
  s.textContent = `
    @keyframes introCaretBlink { 0%,49% { opacity: 1; } 50%,100% { opacity: 0; } }
    @keyframes introBtnIn      { from { opacity: 0; } to { opacity: 1; } }
    @keyframes introDividerIn  { from { opacity: 0; transform: scaleX(0.4); } to { opacity: 1; transform: scaleX(1); } }
    .intro-caret      { display:inline-block; width:7px; margin-left:1px; color:${colors.cyan}; animation: introCaretBlink 1s steps(1) infinite; }
    .intro-begin-btn  { animation: introBtnIn 500ms ease forwards; transition: background 200ms ease, box-shadow 200ms ease; }
    .intro-begin-btn:hover { background: rgba(0,240,255,0.1) !important; box-shadow: 0 0 30px rgba(0,240,255,0.4) !important; }
    .intro-divider    { animation: introDividerIn 500ms ease forwards; transform-origin: left center; }
    .intro-skip:hover { color: ${colors.textDim} !important; }
  `
  document.head.appendChild(s)
}

// 20ms per character — typing speed per spec.
const CHAR_MS = 20

interface Block {
  i: number
  text: string
  pauseAfter: number
  style: React.CSSProperties
}

interface Props {
  onComplete: () => void
}

export default function IntroSequence({ onComplete }: Props) {
  // ── Personalisation. Task C2: names and the clock come from the world (server), not the device. ──
  const orgId          = useAuthStore(s => s.orgId)
  const org            = useDataStore(s => s.getOrg(orgId ?? ''))
  const world          = useWorld()
  const firstName      = world.player.firstName
  const rawOrg         = world.org.name || org?.name || 'your organisation'
  const orgNameDisplay = rawOrg.charAt(0).toUpperCase() + rawOrg.slice(1)

  // ── The narration script, personalised: a title, then a short story in the second person (L1-POLISH). ──
  const script = useMemo<Block[]>(() => {
    const story: React.CSSProperties = { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted, lineHeight: 1.85 }
    const blocks: Omit<Block, 'i'>[] = [
      { text: 'SIMULATION: LEVEL 1 — SECURITY FUNDAMENTALS',
        pauseAfter: 400,
        style: { fontFamily: fonts.display, fontSize: 12, color: colors.cyan, letterSpacing: '0.28em', fontWeight: 700 } },
      { text: `${greetingFor(Number(world.clock.localTime.slice(0, 2)))}, ${firstName}.`,
        pauseAfter: 500,
        style: { fontFamily: fonts.body, fontSize: 18, color: colors.textPrimary, fontWeight: 500, lineHeight: 1.6, marginTop: 18 } },
      { text: `First day at ${orgNameDisplay}. ${world.clock.weekday}, ${world.clock.localTime}. Your badge works, your password is new, and nobody here knows your face yet.`,
        pauseAfter: 500,
        style: { ...story, marginTop: 6 } },
      { text: 'Your inbox is already filling up. Your phone has buzzed twice.',
        pauseAfter: 700,
        style: story },
      { text: 'Someone out there knows you are new, too.',
        pauseAfter: 600,
        style: { ...story, fontSize: 15, color: '#ff8899', marginTop: 12 } },
      { text: 'They are counting on you wanting to help, and not wanting to look slow.',
        pauseAfter: 400,
        style: { ...story, color: '#ff8899' } },
      { text: 'All they need today is one yes.',
        pauseAfter: 1400,
        style: { ...story, fontSize: 15, color: colors.red, fontWeight: 600 } },
    ]
    return blocks.map((b, i) => ({ i, ...b }))
  }, [firstName, orgNameDisplay, world.clock.localTime, world.clock.weekday])

  const [typed, setTyped]             = useState<Block[]>([])
  const [showButton, setShowButton]   = useState(false)
  const [fading, setFading]           = useState(false)
  const doneRef                       = useRef(false)

  // ── Typewriter engine: type each block char-by-char, pause, then the next ──
  useEffect(() => {
    let cancelled = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const schedule = (fn: () => void, ms: number) => {
      const t = setTimeout(() => { if (!cancelled) fn() }, ms)
      timers.push(t)
    }

    // Soft mechanical-keyboard loop while the brief types out. Played directly on
    // the Howl (bypassing the ambient-starting unlock()) so the intro is audible
    // while ambient stays silent until the cinematic sweep begins.
    const audio = useAudioStore.getState()
    audio.init()
    const kb = audio.sounds.get('keyboard_typing')
    if (kb) {
      kb.volume(0.08)
      if (!kb.playing()) kb.play()
    }

    let lineIdx = 0
    const typeLine = () => {
      if (cancelled || lineIdx >= script.length) return
      const block = script[lineIdx]
      setTyped(prev => [...prev, { ...block, text: '' }])
      let charIdx = 0
      const typeChar = () => {
        if (cancelled) return
        charIdx++
        setTyped(prev => {
          const copy = [...prev]
          copy[copy.length - 1] = { ...block, text: block.text.slice(0, charIdx) }
          return copy
        })
        if (charIdx < block.text.length) {
          schedule(typeChar, CHAR_MS)
        } else {
          lineIdx++
          if (lineIdx < script.length) {
            schedule(typeLine, block.pauseAfter)
          } else {
            // After the final block + its pause, fade in the BEGIN button.
            schedule(() => setShowButton(true), block.pauseAfter)
          }
        }
      }
      schedule(typeChar, CHAR_MS)
    }

    schedule(typeLine, 350)
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      useAudioStore.getState().stopLoop('keyboard_typing')
    }
  }, [script])

  const finish = (withFade: boolean) => {
    if (doneRef.current) return
    doneRef.current = true
    // Stop the typing loop the moment BEGIN is clicked. Ambient is intentionally
    // NOT started here — the cinematic sweep (App.tsx) owns the ambient fade-in.
    const audio = useAudioStore.getState()
    audio.stopLoop('keyboard_typing')
    // Audible click feedback on the Howl directly, without starting ambient.
    audio.sounds.get('ui_click')?.play()
    if (withFade) {
      setFading(true)
      setTimeout(onComplete, 600)
    } else {
      onComplete()
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: colors.bgBase,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        opacity: fading ? 0 : 1,
        transition: 'opacity 600ms ease',
        overflow: 'hidden',
      }}
    >
      {/* Vignette — darkens the edges, sits behind the content */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1,
        background: 'radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(0,0,0,0.7) 100%)',
      }} />

      {/* Skip link */}
      <button
        className="intro-skip"
        onClick={() => finish(false)}
        style={{
          position: 'fixed', top: 22, right: 26, zIndex: 7,
          background: 'transparent', border: 'none',
          color: colors.border, fontFamily: fonts.mono, fontSize: 10,
          letterSpacing: '0.12em', cursor: 'pointer',
          transition: 'color 200ms ease',
        }}
      >
        [ SKIP INTRO ]
      </button>

      {/* Typed content */}
      <div style={{ position: 'relative', zIndex: 3, width: 'min(700px, 90vw)', padding: '0 24px' }}>
        {typed.map((l, idx) => {
          const isLast = idx === typed.length - 1
          return (
            <div key={idx}>
              {/* 1px cyan rule fades in under the title */}
              {l.i === 1 && (
                <div className="intro-divider" style={{
                  height: 1, background: 'rgba(0,240,255,0.15)',
                  margin: '20px 0',
                }} />
              )}
              <div style={l.style}>
                {l.text}
                {isLast && !showButton && <span className="intro-caret">|</span>}
              </div>
            </div>
          )
        })}

        {showButton && (
          <>
            <button
              data-primary
              className="intro-begin-btn"
              onClick={() => finish(true)}
              style={{
                marginTop: 40,
                background: 'transparent',
                border: `2px solid ${colors.cyan}`,
                color: colors.cyan,
                fontFamily: fonts.display,
                fontSize: 13, fontWeight: 700, letterSpacing: '0.2em',
                padding: '14px 40px', borderRadius: 4, cursor: 'pointer',
                boxShadow: '0 0 20px rgba(0,240,255,0.2)',
              }}
            >
              [ BEGIN MISSION → ]
            </button>

          </>
        )}
      </div>

      {/* CRT scanline overlay — sits above the content, never intercepts clicks */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 6,
        background: 'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,240,255,0.012) 3px, rgba(0,240,255,0.012) 4px)',
      }} />
    </div>
  )
}
