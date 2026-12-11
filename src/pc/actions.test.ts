// Task C3: the PC action model. Parity with UNITY (feat/level2-v2): CyberSimActionTests.cs, CyberSimGame.ArgMatches,
// PackControls.IsDecisive / IsNeutralCheck (NewUiRouter.cs). Same inputs → same matched / actionId.
import { describe, expect, it } from 'vitest'
import type { BeatView } from '../../supabase/functions/level1-session/handlers'
import { argMatches, isDecisive, isNeutral, isNeutralCheck, isOfficialNumber, lastSevenDigits, matchAction } from './actions'

const beat = (actions: [id: string, control: string, arg: string][]): BeatView => ({
  actions: actions.map(([id, control, arg]) => ({ id, control, arg, label: id, lines: ['Caller: Understood.'] })),
})

describe('matchAction (Unity ControlsMatchAndNeutralControlsDoNotResolve; legacy, non-bank)', () => {
  const b = beat([['dial', 'phone.dial', '(415) 555-0102'], ['ignore', 'phone.ignore', ''], ['hang', 'phone.hangup', '']])
  it('a neutral control does not match', () => {
    expect(matchAction(b, 'phone.answer', undefined, { bank: false })).toEqual({ matched: false, neutral: true })
  })
  it('a dial to another number does not match', () => {
    expect(matchAction(b, 'phone.dial', '5550999', { bank: false }).matched).toBe(false)
  })
  it('a dial to the authored number in another format matches', () => {
    expect(matchAction(b, 'phone.dial', '415-555-0102', { bank: false })).toEqual({ matched: true, actionId: 'dial' })
  })
  it('an empty authored arg matches any arg', () => {
    expect(matchAction(b, 'phone.hangup', 'whatever', { bank: false })).toEqual({ matched: true, actionId: 'hang' })
  })
})

describe('bank scenarios (decision A): checks never resolve', () => {
  const b = beat([['dial', 'phone.dial', '5550102'], ['call-them', 'phone.dial', '5550163'], ['bm', 'browser.bookmark.open', '']])
  it('a dial to a directory/official number (555-0100..0149) is a neutral check', () => {
    expect(matchAction(b, 'phone.dial', '555-0102')).toEqual({ matched: false, neutral: true, check: true })
  })
  it('a dial to another number still resolves', () => {
    expect(matchAction(b, 'phone.dial', '(415) 555-0163')).toEqual({ matched: true, actionId: 'call-them' })
  })
  it('the bookmark and the visitor log are checks', () => {
    expect(matchAction(b, 'browser.bookmark.open', '')).toMatchObject({ matched: false, check: true })
    expect(isNeutralCheck('world.visitlog.check', '')).toBe(true)
  })
})

describe('rules', () => {
  it('PhoneDialMatchesLastSevenDigits', () => {
    for (const actual of ['5550102', '415-555-0102', '(415) 555-0102']) expect(argMatches('phone.dial', '(415) 555-0102', actual), actual).toBe(true)
    expect(argMatches('phone.dial', '(415) 555-0102', '5550199')).toBe(false)
    expect(lastSevenDigits('12-34')).toBe('')
  })
  it('other args compare case-insensitively; empty authored arg matches anything', () => {
    expect(argMatches('files.open', 'Invoice.PDF.lnk', 'invoice.pdf.lnk')).toBe(true)
    expect(argMatches('files.open', 'a.pdf', 'b.pdf')).toBe(false)
    expect(argMatches('mail.report', '', undefined)).toBe(true)
  })
  it('official numbers are 555-0100 to 555-0149', () => {
    expect([isOfficialNumber('555-0100'), isOfficialNumber('5550149'), isOfficialNumber('555-0150'), isOfficialNumber('')]).toEqual([true, true, false, false])
  })
  it('the decisive vocabulary equals Unity PackControls.Decisive; neutral controls are never decisive', () => {
    for (const c of ['mail.report', 'run.execute', 'files.eject', 'world.parcel.leaveReception', 'browser.bookmark.open']) expect(isDecisive(c)).toBe(true)
    for (const c of ['mail.headers', 'files.properties', 'browser.padlock', 'mail.link.hover', 'phone.answer']) {
      expect(isDecisive(c)).toBe(false)
      expect(isNeutral(c)).toBe(true)
    }
  })
  it('an unknown or unbound decisive control matches nothing', () => {
    expect(matchAction(beat([['r', 'mail.report', '']]), 'mail.delete', '')).toEqual({ matched: false })
    expect(matchAction(beat([]), 'nonsense.control', '')).toEqual({ matched: false, neutral: true }) // Unity: not decisive → neutral
  })
})
