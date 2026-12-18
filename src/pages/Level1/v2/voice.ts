// L1-RESET: spoken lines for callers and visitors, with the browser's speech voice (as main's DialerApp: en-GB,
// rate 0.88, pitch 0.9, a UK male voice when there is one). The subtitle is the same text, shown by the dialogue.
// Every spoken line is logged on window.__l1voice so the end-to-end run can check voice and subtitle per attack.

export interface VoiceLine { who: string; text: string; voice: string }
declare global { interface Window { __l1voice?: VoiceLine[] } }

const ukVoice = (): SpeechSynthesisVoice | undefined => {
  const voices = window.speechSynthesis?.getVoices() ?? []
  return voices.find((v) => v.lang === 'en-GB' && !v.name.toLowerCase().includes('female')) ?? voices.find((v) => v.lang.startsWith('en'))
}

/** About how long a line takes to say (fallback when the browser never reports the end, e.g. headless). */
export const lineMs = (text: string) => Math.max(1800, Math.round(text.split(/\s+/).length * 420))

/** Says `text`; `onEnd` runs once when it has been said. Returns a cancel function. */
export function speak(who: string, text: string, onEnd?: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  let done = false
  const finish = () => { if (!done) { done = true; onEnd?.() } }
  const synth = window.speechSynthesis
  const voice = synth ? ukVoice() : undefined
  ;(window.__l1voice ??= []).push({ who, text, voice: synth ? `browser:${voice?.name ?? 'default'}` : 'none' })
  const timer = setTimeout(finish, lineMs(text) + 600)
  if (synth && typeof SpeechSynthesisUtterance !== 'undefined') {
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.rate = 0.88
    u.pitch = 0.9
    u.lang = 'en-GB'
    if (voice) u.voice = voice
    u.onend = () => { clearTimeout(timer); finish() }
    synth.speak(u)
  }
  return () => { done = true; clearTimeout(timer); synth?.cancel() }
}
