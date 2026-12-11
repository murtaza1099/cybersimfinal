// Task C3: the shared action model (docs/LEVEL2_ACTION_MODEL.md in UNITY). Same rules as Unity feat/level2-v2:
// CyberSimGame.ExecuteControl / ArgMatches and PackControls (NewUiRouter.cs). A control either decides the beat
// (it is bound to one of the beat's actions) or it is neutral: it shows something and may count as a tell.
import type { BeatView } from '../../supabase/functions/level1-session/handlers'

/** Unity PackControls.Decisive, verbatim. Everything else is neutral (mail.headers, files.properties, …). */
const DECISIVE = new Set(`mail.report mail.delete mail.junk mail.block mail.link.click mail.attachment.open mail.attachment.save mail.content.enable mail.reply.send mail.forward.send mail.consent.accept
chat.reply.send chat.report chat.block chat.link.click chat.file.open chat.call.accept assist.allow assist.decline
browser.submit browser.consent.accept browser.consent.cancel browser.download.run browser.download.discard browser.tab.close browser.bookmark.open browser.page.action browser.report run.execute run.cancel
files.open files.report files.delete files.eject calendar.accept calendar.tentative calendar.decline calendar.join calendar.report work.action
phone.dial phone.hangup phone.transfer phone.callback phone.ignore sms.link.tap sms.reply.send sms.report sms.block mfa.approve mfa.deny qr.open qr.cancel
world.door.hold world.door.close world.walk.reception world.visitlog.check world.walk.away world.takeTo.it world.hand.over world.plug.in world.parcel.sign world.parcel.open world.parcel.carryIt world.parcel.leaveReception`
  .split(/\s+/).map((c) => c.toLowerCase()))

export type ControlId = string

export const isDecisive = (control: string): boolean => DECISIVE.has(control.toLowerCase())
export const isNeutral = (control: string): boolean => !isDecisive(control)

export function lastSevenDigits(value: string | undefined | null): string {
  const digits = (value ?? '').replace(/\D/g, '')
  return digits.length >= 7 ? digits.slice(-7) : ''
}

/** The directory and official lines: last seven digits 555-0100 to 555-0149. */
export function isOfficialNumber(number: string | undefined | null): boolean {
  const last = lastSevenDigits(number)
  return last.length === 7 && last.startsWith('55501') && Number(last.slice(5)) <= 49
}

/** Decision A (bank): the bookmark, the visitor log and a dial to an official number show evidence; never decide. */
export function isNeutralCheck(control: string, arg: string | undefined | null): boolean {
  const c = control.toLowerCase()
  if (c === 'browser.bookmark.open' || c === 'world.visitlog.check') return true
  if (c === 'phone.dial') return isOfficialNumber(arg)
  return false
}

export function argMatches(control: string, expected: string | undefined | null, actual: string | undefined | null): boolean {
  if (!expected) return true
  if (control.toLowerCase() === 'phone.dial') {
    const e = lastSevenDigits(expected)
    return e.length === 7 && e === lastSevenDigits(actual)
  }
  return expected.toLowerCase() === (actual ?? '').toLowerCase()
}

export interface MatchResult { matched: boolean; actionId?: string; neutral?: true; check?: true }

/** Which of the beat's actions a control decides. `bank` (default true): Level 1 content is all bank content. */
export function matchAction(beat: BeatView, control: ControlId, arg?: string, opts: { bank?: boolean } = {}): MatchResult {
  if ((opts.bank ?? true) && isNeutralCheck(control, arg)) return { matched: false, neutral: true, check: true }
  if (!isDecisive(control)) return { matched: false, neutral: true }
  const action = beat.actions.find((a) => a.control.toLowerCase() === control.toLowerCase() && argMatches(control, a.arg, arg))
  return action ? { matched: true, actionId: action.id } : { matched: false }
}
