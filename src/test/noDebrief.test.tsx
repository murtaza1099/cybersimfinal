// Task C5 (user, 11 Dec): no per-decision debrief during play. After any decision the player sees the same neutral
// "response recorded" step whatever they chose, at the same moment, with the same sound. All feedback (Correct/Wrong,
// reviews, score) is on the end screen only.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FIXTURE_WORLD, useWorldStore } from '@/world/useWorld'
import { useGameStore } from '@/pages/Level1/stores/gameStore'
import { usePcStore } from '@/pages/Level1/stores/pcStore'
import { useAudioStore } from '@/pages/Level1/stores/audioStore'
import { ATTACK_POINTS } from '@/pages/Level1/config/attacks'
import { PC_TIMELINE } from '@/pages/Level1/config/pcTimeline'
import ScenarioFeedbackModal from '@/pages/Level1/components/game/ScenarioFeedbackModal'
import MessagesApp from '@/pages/Level1/components/android/apps/MessagesApp'
import FileExplorerApp from '@/pages/Level1/components/windows/apps/FileExplorerApp'
import OutlookApp from '@/pages/Level1/components/windows/apps/OutlookApp'
import FakeDefenderApp from '@/pages/Level1/components/windows/apps/FakeDefenderApp'
import BrowserApp from '@/pages/Level1/components/windows/apps/BrowserApp'
import { DeliveryCard } from '@/pages/Level1/App'

const VERDICT = /SECURITY FAILURE|UNSAFE|HANDLED SAFELY|Correct|Wrong|Threat neutralized|ATTACK EXECUTED|FALSE POSITIVE|DEBRIEF|handled correctly|REPORTED|Well judged|The tell|scareware|✓|✕/i

function fresh(point: number, focus: 'windows' | 'android' | 'point') {
  act(() => {
    useGameStore.getState().resetGame()
    usePcStore.getState().resetSession()
    useWorldStore.setState({ world: FIXTURE_WORLD })
    useGameStore.setState({ currentPointId: point, activePoint: point, focusMode: focus, activeLayer: 'scenario' })
    if (point === 1) {
      usePcStore.getState().startSession()
      for (const e of PC_TIMELINE) usePcStore.getState().fireEvent(e.id)
    }
  })
}

/** Plays one choice and returns what the player sees right after it (no timers advanced). */
function after(point: number, focus: 'windows' | 'android' | 'point', ui: () => JSX.Element, choose: Step) {
  fresh(point, focus)
  const sounds: string[] = []
  const play = vi.spyOn(useAudioStore.getState(), 'play').mockImplementation((n: string) => { sounds.push(n) })
  const r = render(<>{ui()}<ScenarioFeedbackModal /></>)
  for (const step of [choose].flat()) act(() => { step() })
  const seen = { layer: useGameStore.getState().activeLayer, text: document.body.textContent ?? '', sounds: [...sounds] }
  act(() => { vi.advanceTimersByTime(5000) })
  seen.sounds = [...sounds]
  r.unmount()
  play.mockRestore()
  return seen
}

type Step = (() => void) | (() => void)[]
const click = (name: RegExp | string) => () => { fireEvent.click(screen.getAllByText(name)[0]) }

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { usePcStore.getState().resetSession(); vi.useRealTimers() })

describe('the step after a decision looks the same whatever was chosen', () => {
  const cases: [string, number, 'windows' | 'android' | 'point', () => JSX.Element, Step, Step][] = [
    ['SMS', 4, 'android', () => <MessagesApp />, click('1. Tap the link'), click('3. Call bank using official number')],
    ['USB', 6, 'windows', () => <FileExplorerApp />, click(/Salary Review/), click(/Eject/i)],
    ['admin PC', 8, 'windows', () => <FileExplorerApp />, click('Kill The Processes'), click('Disconnect + Call IT')],
    ['door', 7, 'point', () => <DeliveryCard onDone={() => {}} />,
      [click('Sign for Delivery'), click('Sure, come in →')],
      [click('Sign for Delivery'), click("Wait here, I'll get security")]],
  ]
  it.each(cases)('%s', (_n, point, focus, ui, wrong, right) => {
    const a = after(point, focus, ui, wrong)
    const b = after(point, focus, ui, right)
    expect(a.layer).toBe('feedback')
    expect(b.layer).toBe('feedback')
    expect(a.text).toBe(b.text)
    expect(a.sounds).toEqual(b.sounds)
    expect(a.text).not.toMatch(VERDICT)
  })
})

describe('the PC apps record a response without judging it', () => {
  const pcCases: [string, () => JSX.Element, Step, Step][] = [
    ['Outlook (phish mail)', () => <OutlookApp />, click('VERIFY NOW →'), click('[ REPORT PHISHING ]')],
    ['Defender', () => <FakeDefenderApp />, click(/Clean Now/), [() => { fireEvent.click(screen.getByTitle('Close')) }, click(/^Close$/)]],
    ['Browser', () => <BrowserApp />, click('Download ChromeSetup.exe'), click('Report this download')],
  ]
  it.each(pcCases)('%s', (_n, ui, wrong, right) => {
    const a = after(1, 'windows', ui, wrong)
    const b = after(1, 'windows', ui, right)
    expect(a.text).toBe(b.text)
    expect(a.text).not.toMatch(VERDICT)
  })
})

describe('the step after a decision', () => {
  it.each(ATTACK_POINTS.map((a) => [a.id] as const))('point %i: same neutral card, pass or fail', (id) => {
    act(() => { useGameStore.setState({ activePoint: id, activeLayer: 'feedback', completedPoints: [id], failedPoints: [] }) })
    const ok = render(<ScenarioFeedbackModal />)
    const okText = document.body.textContent
    ok.unmount()
    act(() => { useGameStore.setState({ completedPoints: [], failedPoints: [id] }) })
    render(<ScenarioFeedbackModal />)
    expect(document.body.textContent).toBe(okText)
    expect(okText).not.toMatch(VERDICT)
    expect(screen.getByRole('button', { name: /return to office/i })).toHaveAttribute('data-primary')
  })

  it('completePoint and failAttempt sound the same and both go to the recorded step at once', () => {
    const sounds: string[][] = []
    for (const decide of [(g: ReturnType<typeof useGameStore.getState>) => g.completePoint(4, 120), (g: ReturnType<typeof useGameStore.getState>) => g.failAttempt(4, 'x')]) {
      fresh(4, 'android')
      const s: string[] = []
      const play = vi.spyOn(useAudioStore.getState(), 'play').mockImplementation((n: string) => { s.push(n) })
      act(() => { decide(useGameStore.getState()) })
      act(() => { vi.advanceTimersByTime(3000) })
      expect(useGameStore.getState().activeLayer).toBe('feedback')
      sounds.push(s)
      play.mockRestore()
    }
    expect(sounds[0]).toEqual(sounds[1])
  })
})

describe('sources', () => {
  const root = join(__dirname, '..', 'pages', 'Level1')
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : []
  })
  // The end screen and its review text are the only places a verdict may appear; the audio store defines cue names.
  const allowed = /CompletionScreen\.tsx$|config[\\/]reviews\.ts$|session[\\/]|stores[\\/]audioStore\.ts$/
  it('no verdict copy or verdict sounds in Level 1 play code', () => {
    const problems: string[] = []
    const re = /SECURITY FAILURE|UNSAFE CHOICE|HANDLED SAFELY|Correct[!.]|Threat neutralized|CORRECT DECISION|ATTACK EXECUTED|FALSE POSITIVE|SESSION DEBRIEF|handled correctly|REPORTED|Well judged|The tell|correct_sting|wrong_glitch|score_gain/
    for (const f of files(root).filter((x) => !allowed.test(x))) {
      const src = readFileSync(f, 'utf8')
      const m = src.match(re)
      if (m) problems.push(`${f.slice(root.length + 1)}: ${m[0]}`)
    }
    expect(problems).toEqual([])
  })
})
