// Task C2: one world, one clock, no pre-decision hints (CLAUDE.md hard rules; WORLD_BIBLE "Time rules").
// Every Level 1 play screen, rendered with a fixture world, shows no "{{", "TechCorp", THREAT, INVESTIGATE, points,
// score or device time; the greeting and weekday follow the sim clock; HUD, taskbar, phone and logs show one hh:mm.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FIXTURE_WORLD, useWorldStore } from '@/world/useWorld'
import { useAuthStore } from '@/store/authStore'
import { useGameStore } from '@/pages/Level1/stores/gameStore'
import { usePcStore } from '@/pages/Level1/stores/pcStore'
import { ATTACK_POINTS } from '@/pages/Level1/config/attacks'
import { PC_TIMELINE } from '@/pages/Level1/config/pcTimeline'
import IntroSequence from '@/pages/Level1/components/IntroSequence'
import GameHUD from '@/pages/Level1/components/hud/GameHUD'
import SessionResumeToast from '@/pages/Level1/components/hud/SessionResumeToast'
import AttackPanel from '@/pages/Level1/components/AttackPanel'
import ScenarioContextCard from '@/pages/Level1/components/game/ScenarioContextCard'
import ScenarioFeedbackModal from '@/pages/Level1/components/game/ScenarioFeedbackModal'
import WindowsOS from '@/pages/Level1/components/windows/WindowsOS'
import OutlookApp from '@/pages/Level1/components/windows/apps/OutlookApp'
import BrowserApp from '@/pages/Level1/components/windows/apps/BrowserApp'
import FileExplorerApp from '@/pages/Level1/components/windows/apps/FileExplorerApp'
import AndroidOS from '@/pages/Level1/components/android/AndroidOS'
import MessagesApp from '@/pages/Level1/components/android/apps/MessagesApp'
import DialerApp from '@/pages/Level1/components/android/apps/DialerApp'

// Device clock: Friday 11 Dec 2026 12:56 UTC (17:56 in Karachi). The sim day is Monday 7 Dec, from 09:00.
const DEVICE = Date.parse('2026-12-11T12:56:00Z')
const deviceTimes = () => {
  const d = new Date()
  return [
    d.toLocaleTimeString(), d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
    d.toLocaleDateString('en-GB'), '17:56', '11/12/2026',
  ]
}

const BANNED: [string, RegExp][] = [
  ['unresolved token', /\{\{/], ['TechCorp', /TechCorp/i], ['THREAT', /THREAT/], ['INVESTIGATE', /INVESTIGATE/],
  ['points', /\bpts\b|\bpoints?\b|\bXP\b/i], ['verdict labels', /spoof|unverified|not verified|suspicious|lookalike|Warning: the padlock/i], ['score', /SCORE/i], ['+N toast', /\+\s?\d+(?!\d*[\s-]?\d{3})\b(?!\s*(min|%))/],
]

/** `afterDecision`: a debrief may explain the tells (verdict words), never show points or device time. */
function expectClean(label: string, afterDecision = false) {
  const text = document.body.textContent ?? ''
  for (const [name, re] of BANNED) if (!(afterDecision && name === 'verdict labels')) expect(text, `${label}: ${name}`).not.toMatch(re)
  for (const t of deviceTimes()) expect(text, `${label}: device time ${t}`).not.toContain(t)
}

function freshGame() {
  act(() => {
    useGameStore.getState().resetGame()
    usePcStore.getState().resetSession()
    useWorldStore.getState().reset()
    useWorldStore.setState({ world: FIXTURE_WORLD })
    useWorldStore.getState().startClock()
    useAuthStore.setState({ userName: 'Device User', orgId: null, userId: null })
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(DEVICE)
  freshGame()
})
afterEach(() => {
  usePcStore.getState().resetSession()
  vi.useRealTimers()
})

describe('intro', () => {
  it('has no platform header lines and no "simulation ready" line (L1-POLISH)', () => {
    render(<IntroSequence onComplete={() => {}} />)
    act(() => { vi.advanceTimersByTime(120_000) })
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/CYBERSIM PLATFORM|AGENT:|ORGANISATION:|simulation ready/)
    expect(text).toContain('All they need today is one yes.')
  })
  it('has no "SIMULATION: LEVEL 1" title and types each line once, however long it runs', () => {
    render(<IntroSequence onComplete={() => {}} />)
    act(() => { vi.advanceTimersByTime(180_000) })
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/SIMULATION: LEVEL 1/i)
    expect(text.split('All they need today is one yes.')).toHaveLength(2)
    expect(text.match(/Good morning, /g)).toHaveLength(1)
  })
  it('greets by the sim hour, names the sim weekday and time, and shows the world org', () => {
    render(<IntroSequence onComplete={() => {}} />)
    act(() => { vi.advanceTimersByTime(120_000) })
    const text = document.body.textContent ?? ''
    expect(text).toContain('Good morning, Sara.')
    expect(text).toContain('First day at Acme Test. Monday, 09:00.')
    expect(text).toContain('Acme Test')
    expect(text).not.toContain('Good afternoon')
    expectClean('intro')
  })
  it('never tells the player how many attacks there are (C3)', () => {
    render(<IntroSequence onComplete={() => {}} />)
    act(() => { vi.advanceTimersByTime(120_000) })
    const text = document.body.textContent ?? ''
    expect(text).toContain('BEGIN MISSION')
    expect(text).not.toMatch(/\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(threat|attack)/i)
    expect(text).not.toMatch(/threats? active|neutralised/i)
  })
})

describe('play screens', () => {
  it('HUD: the in-world clock at the current objective time, no score', () => {
    render(<GameHUD running anchor="t" />)
    expect(document.body.textContent).toContain('09:05') // point 1 (the PC) starts at 09:05
    act(() => { useGameStore.setState({ score: 340, completedPoints: [1] }) })
    expectClean('HUD')
  })

  it('session-resume toast shows no score', () => {
    act(() => { useGameStore.setState({ score: 340, completedPoints: [1], currentPointId: 4 }) })
    render(<SessionResumeToast />)
    expectClean('resume toast')
  })

  it.each(ATTACK_POINTS.map((a) => [a.id, a.label] as const))('briefing panel for point %i has a neutral title and no tag', (id, attackName) => {
    act(() => {
      useGameStore.setState({ activePoint: id, activeLayer: 'briefing', currentPointId: id, attempts: { [id]: 2 } })
      useGameStore.getState().logEvent({ type: 'attack_started', pointId: id })
    })
    render(<AttackPanel />)
    expect(document.body.textContent).not.toContain(attackName)
    expect(document.body.textContent).not.toMatch(/ATK_/)
    expectClean(`briefing ${id}`)
  })

  it.each(ATTACK_POINTS.filter((a) => a.contextHeader).map((a) => [a.id] as const))('context card for point %i', (id) => {
    render(<ScenarioContextCard attackId={id} onProceed={() => {}} onAbort={() => {}} />)
    expectClean(`context ${id}`)
  })

  it.each(ATTACK_POINTS.map((a) => [a.id] as const))('feedback after point %i (pass and fail)', (id) => {
    act(() => { useGameStore.setState({ activePoint: id, activeLayer: 'feedback', completedPoints: [id], failedPoints: [] }) })
    const ok = render(<ScenarioFeedbackModal />)
    expectClean(`feedback ok ${id}`, true)
    ok.unmount()
    act(() => { useGameStore.setState({ completedPoints: [], failedPoints: [id] }) })
    render(<ScenarioFeedbackModal />)
    expectClean(`feedback fail ${id}`, true)
  })

  it('the PC with every timeline item fired, and each app', () => {
    act(() => { useGameStore.setState({ currentPointId: 1, activePoint: 1, focusMode: 'windows', activeLayer: 'scenario' }) })
    const pc = render(<WindowsOS />)
    act(() => { vi.advanceTimersByTime(120_000) })
    expectClean('PC desktop')
    pc.unmount()
    act(() => { for (const e of PC_TIMELINE) usePcStore.getState().fireEvent(e.id) })
    for (const [name, App] of [['Outlook', OutlookApp], ['Browser', BrowserApp], ['Files', FileExplorerApp]] as const) {
      // Inspection controls (padlock, details, hover) reveal facts, never a verdict.
      const r = render(<App />)
      for (const b of Array.from(document.querySelectorAll('[data-mail-id], li, [role="button"]')).slice(0, 12)) fireEvent.click(b)
      expectClean(name)
      r.unmount()
    }
  })

  it('the phone apps', () => {
    for (const [id, App] of [[4, MessagesApp], [5, DialerApp]] as const) {
      act(() => { useGameStore.setState({ currentPointId: id, activePoint: id, focusMode: 'android', activeLayer: 'scenario' }) })
      const r = render(<App />)
      expectClean(`phone ${id}`)
      r.unmount()
    }
  })
})

describe('one clock', () => {
  it('HUD, PC taskbar, phone status bar and the briefing log show the same sim hh:mm', () => {
    act(() => {
      useWorldStore.getState().advanceTo('09:21')
      useGameStore.setState({ currentPointId: 4, activePoint: 4, focusMode: 'android', activeLayer: 'briefing' })
      useGameStore.getState().logEvent({ type: 'attack_started', pointId: 4 })
    })
    const hhmm = useWorldStore.getState().timeAt(Date.now())
    expect(hhmm).toBe('09:21')
    for (const [name, el] of [['HUD', <GameHUD running anchor="t" />], ['PC', <WindowsOS />], ['phone', <AndroidOS />], ['log', <AttackPanel />]] as const) {
      const r = render(el)
      expect(document.body.textContent, name).toContain(hhmm)
      for (const t of deviceTimes()) expect(document.body.textContent, `${name}: device time ${t}`).not.toContain(t)
      r.unmount()
    }
  })
})

describe('sources (screens the 3D scene renders)', () => {
  const root = join(__dirname, '..', 'pages', 'Level1')
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : []
  })
  // End screen (score at the end is allowed; C5 replaces it) and the v1 score store.
  const allowed = /CompletionScreen\.tsx$|stores[\\/]/
  it('no device clock, THREAT/INVESTIGATE, TechCorp or "+N pts" in Level 1 player-facing code', () => {
    const problems: string[] = []
    for (const f of files(root).filter((x) => !allowed.test(x))) {
      const src = readFileSync(f, 'utf8')
      for (const [name, re] of [
        ['device clock', /toLocale(Time|Date)String|new Date\(\)\.get(Hours|Day)/], ['THREAT', /THREAT/], ['INVESTIGATE', /INVESTIGATE/],
        ['TechCorp', /TechCorp/], ['points', /\d+\s*pts\b|SCORE:/],
      ] as const) if (re.test(src)) problems.push(`${f.slice(root.length + 1)}: ${name}`)
    }
    expect(problems).toEqual([])
  })
})
