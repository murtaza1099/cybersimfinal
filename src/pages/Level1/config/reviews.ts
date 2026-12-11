// Task C5: v1's reviews, moved off the play screens. Shown only on the end screen, after Correct/Wrong.
// (v2 gets its reviews from the server: finish() → events[].debrief.) Removed with v1 after E1.
import type { PcSubAttackId } from '../types'

export interface Review { title: string; right: string; wrong: string }

export const PC_REVIEWS: Record<PcSubAttackId, Review> = {
  email_phish: {
    title: 'Password reset email',
    right: 'You reported it. The sender was “micros0ft” with a zero, and neither the sender nor the Reply-To was microsoft.com. Check the domain character by character before clicking.',
    wrong: 'Credentials would be captured on a spoofed login page. The sender was “micros0ft” with a zero, not microsoft.com. Check the sender domain character by character before clicking.',
  },
  ceo_fraud: {
    title: 'Urgent transfer request from the CEO',
    right: 'You verified before acting. The domain was one letter off the company’s, and the message combined authority, extreme urgency and secrecy. Always confirm payments out of band.',
    wrong: 'The wire would go to the attacker. Business email compromise looks like this: authority, extreme urgency, secrecy and a near-miss domain. Always confirm payments out of band.',
  },
  clickfix: {
    title: 'Browser update page',
    right: 'You reported it. Real Chrome updates come through Chrome itself or google.com. A padlock only means the wrong site has HTTPS; it does not make ChromeSetup.exe safe.',
    wrong: 'ChromeSetup.exe was served from a non-Google domain. Fake update installers commonly drop remote access malware while pretending to repair a browser.',
  },
  macro_doc: {
    title: 'Recruiter attachment',
    right: 'You reported it. Recruiter messages can be real, but “Portfolio.pdf .exe” is an application hiding behind a document-looking name.',
    wrong: 'The “portfolio” was an executable disguised with spacing and a double extension. Opening it would install remote access malware under the cover of a recruiter attachment.',
  },
  fake_defender: {
    title: 'Security pop-up asking for payment',
    right: 'You closed it and checked the real Windows Security, which is built in, free, and found nothing. A “threat found, pay to clean” pop-up is scareware.',
    wrong: 'Your card details would be captured. Real Windows Security is built into Windows and free; it never asks for payment. A “threat found, pay to clean” pop-up is scareware.',
  },
}

export const POINT_REVIEWS: Record<number, Review> = {
  4: {
    title: 'Bank text message',
    right: 'You did not use the link. The shortened link expanded to national-bank-secure.com, not the bank’s real site, and a shortcode sender can be spoofed. Call the number on the back of your card.',
    wrong: 'The link led to a credential-harvesting site: bit.ly/nb-case-4831 expanded to national-bank-secure.com, not the bank’s real site. A shortcode sender can be spoofed. Call the number on the back of your card.',
  },
  5: {
    title: 'Call from “IT helpdesk”',
    right: 'You hung up. An unexpected call asking you to run commands, pressure to act fast and “do not call back” are the signs. Call IT back on a number you look up yourself.',
    wrong: 'Reading out the code would give the caller Remote Desktop access to your PC. IT never needs you to read codes over the phone, and “do not call back officially” was the tell.',
  },
  6: {
    title: 'USB stick found in the office',
    right: 'You did not open anything on it. Unknown drives can carry malicious shortcuts, macros or BadUSB payloads; hand them to IT so they can check for others.',
    wrong: 'Opening a file from an unknown USB can launch macros, shortcuts or firmware payloads before you see anything. Attackers label these drives to make you curious (“salary”, “payroll”).',
  },
  7: {
    title: 'Courier at the door',
    right: 'You kept them out and called security. Couriers deliver to reception; they never need access to server rooms or network equipment.',
    wrong: 'An unverified visitor reached the server room. A uniform is easy to buy; a “compatibility check” was cover for installing a network tap. Verify with reception or security first.',
  },
  8: {
    title: 'Unknown process on the admin PC',
    right: 'You disconnected the machine and called IT. Isolation stops the attacker moving further; every second a compromised machine stays connected counts.',
    wrong: 'Ignoring it or only killing processes lets malware persist (it restarts on reboot) and keep reaching out. Isolate the machine from the network and involve IT straight away.',
  },
}

/** v1's legitimate mails (OutlookApp `legit: true`): the right answer is not to report them. */
export const LEGIT_REVIEWS: Record<string, Review> = {
  manager: {
    title: '1:1 agenda from your manager',
    right: 'Correctly left alone: an ordinary note from a colleague on the company domain.',
    wrong: 'That was a genuine note from your manager on the company domain. Over-reporting buries the real threats; verify before you escalate.',
  },
  newsletter: {
    title: 'Company weekly digest',
    right: 'Correctly left alone: the internal digest, from the company domain, with nothing to act on.',
    wrong: 'That was the genuine internal digest. Over-reporting causes alert fatigue and buries the real threats.',
  },
  supplier: {
    title: 'Supplier remittance advice',
    right: 'Correctly left alone. It came from outside (hence the external-sender banner) but from the supplier’s own domain, asked for nothing and had no link.',
    wrong: 'The external-sender banner only says a message came from outside. This was a genuine remittance from the supplier’s own domain, with no link and no request.',
  },
  it_policy: {
    title: 'Password policy update from IT',
    right: 'Well judged: it looked urgent, but the domain was real, there was no link, and it pointed to the internal portal.',
    wrong: 'That was a genuine IT notice: real domain, no link, pointing to the internal portal. Over-reporting real alerts buries the actual threats; verify before you escalate.',
  },
}
