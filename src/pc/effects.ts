// Task C4 (user, 12 Dec): every button does what it does in real Windows, whether or not the beat uses it. Delete
// moves a mail to Deleted Items, Junk/Report/Block to Junk Email, a reply goes to Sent Items, a deleted file to the
// Recycle Bin, and so on. Whether it counts as the player's decision is matchAction's business, not the UI's: the
// same effect happens either way, so the screen never tells the player which button "mattered".
import type { EmitResult } from './pcContext'

export const EFFECT_TEXT: Record<string, string> = {
  'mail.delete': 'Moved to Deleted Items.',
  'mail.junk': 'Moved to Junk Email.',
  'mail.report': 'Thanks for reporting. The message was moved to Junk Email.',
  'mail.block': 'Sender blocked. Their messages will go to Junk Email.',
  'mail.reply.send': 'Sent.',
  'mail.forward.send': 'Sent.',
  'mail.attachment.open': 'Opening the attachment…',
  'mail.link.click': 'Opening the link…',
  'calendar.accept': 'Accepted. Added to your calendar.',
  'calendar.tentative': 'Tentatively accepted.',
  'calendar.decline': 'Declined. The organiser has been told.',
  'calendar.join': 'Joining the meeting…',
  'calendar.report': 'Thanks for reporting. The invitation was removed.',
  'qr.open': 'Opened on your phone.',
  'browser.report': 'Thanks. This site has been reported as unsafe.',
  'browser.tab.close': '',
  'browser.download.run': 'Opening the file…',
  'browser.download.discard': 'Download deleted.',
  'browser.submit': 'Submitted.',
  'browser.consent.accept': 'Access granted.',
  'browser.consent.cancel': 'Cancelled. No access was granted.',
  'browser.page.action': 'Done.',
  'files.open': 'Opening…',
  'files.delete': 'Moved to the Recycle Bin.',
  'files.eject': 'Safe to remove hardware.',
  'files.report': 'Sent to IT.',
  'chat.reply.send': 'Sent.',
  'work.action': 'Saved.',
  'run.execute': 'Running…',
  'run.cancel': '',
}

/** Did the control take effect on screen? Everything except a neutral look or a check (those show their own result). */
export const tookEffect = (r: EmitResult) => r === 'decided' || r === 'unbound' || r === 'closed'
