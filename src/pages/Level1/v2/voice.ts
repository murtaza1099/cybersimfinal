// L1-RESET: spoken lines for callers and visitors, with the browser's speech voice (as main's DialerApp: en-GB,
// rate 0.88, pitch 0.9, one male voice for the day: UK if there is one). The subtitle is the same text, shown by the dialogue.
// Every spoken line is logged on window.__l1voice so the end-to-end run can check voice and subtitle per attack.

export interface VoiceLine { who: string; text: string; voice: string }
declare global { interface Window { __l1voice?: VoiceLine[] } }

// Male voices by name (Windows, macOS, Chrome, Edge); the callers and visitors in Level 1 are men.
const MALE = /\b(george|ryan|thomas|arthur|oliver|daniel|david|mark|guy|christopher|eric|andrew|brian|alex|fred|james|male)\b/i
let chosen: SpeechSynthesisVoice | null | undefined
/** One voice for the whole day: a UK male voice, else any English male, else UK, else English. Chosen once. */
const pickVoice = (): SpeechSynthesisVoice | undefined => {
  if (chosen !== undefined) return chosen ?? undefined
  const voices = window.speechSynthesis?.getVoices() ?? []
  if (!voices.length) return undefined // not loaded yet: decide later, never lock in the default
  const en = voices.filter((v) => /^en[-_]/i.test(v.lang))
  const gb = en.filter((v) => /^en[-_]gb/i.test(v.lang))
  chosen = gb.find((v) => MALE.test(v.name)) ?? en.find((v) => MALE.test(v.name)) ?? gb[0] ?? en[0] ?? null
  return chosen ?? undefined
}
/** The browser loads its voices late; wait for them (at most 1.5 s) so the first line is not in a different voice. */
const voicesReady = (synth: SpeechSynthesis) => new Promise<void>((res) => {
  if (synth.getVoices().length) return res()
  const t = setTimeout(res, 1500)
  synth.addEventListener?.('voiceschanged', () => { clearTimeout(t); res() }, { once: true })
})
if (typeof window !== 'undefined') window.speechSynthesis?.getVoices() // starts loading them early

/** About how long a line takes to say (fallback when the browser never reports the end, e.g. headless). */
export const lineMs = (text: string) => Math.max(1800, Math.round(text.split(/\s+/).length * 420))

/** Says `text`; `onEnd` runs once when it has been said. Returns a cancel function. */
export function speak(who: string, text: string, onEnd?: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  let done = false
  const finish = () => { if (!done) { done = true; onEnd?.() } }
  const synth = window.speechSynthesis
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const say = () => {
    if (cancelled) return
    const voice = synth ? pickVoice() : undefined
    ;(window.__l1voice ??= []).push({ who, text, voice: synth ? `browser:${voice?.name ?? 'default'}` : 'none' })
    timer = setTimeout(finish, lineMs(text) + 600)
    if (synth && typeof SpeechSynthesisUtterance !== 'undefined') {
      synth.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.rate = 0.88
      u.pitch = 0.9
      u.lang = voice?.lang ?? 'en-GB'
      if (voice) u.voice = voice
      u.onend = () => { clearTimeout(timer); finish() }
      synth.speak(u)
    }
  }
  if (synth && !synth.getVoices().length) void voicesReady(synth).then(say)
  else say()
  return () => { cancelled = true; done = true; clearTimeout(timer); synth?.cancel() }
}
