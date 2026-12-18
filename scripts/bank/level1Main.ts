// L1-RESET (18 Dec): Level 1 plays main's six live attacks for every role, through the v2 interface.
// This is the thin adapter: main's scenario content (src/pages/Level1/config/attacks.ts, pcTimeline.ts and the v1 apps
// on branch main) expressed as v2 pack records (docs/contracts/level1-pack.md). Wording is main's; the only changes are
// that the player's company comes from the session ({{org.name}} / {{org.domain}} / {{org.lookalike_domain}}, never
// "TechCorp"), and that the landline call and the courier are attacks (user decision, 18 Dec).
// Grades live here and go only into attack_answer_keys (seeded on the server); the browser never sees them.
import type { ContentBeat, ContentEvent, ContentRecord, KeyGrade, Level1RolePack } from '../../supabase/functions/level1-session/handlers';

type Grade = KeyGrade;
interface Opt { control: string; arg?: string; label: string; key: string; lines?: string[] }
interface BeatSpec extends Omit<ContentBeat, 'actions' | 'choices'> { options: Opt[]; grades: Record<string, Grade>; reactions?: Record<string, string> }
export interface MainRecord extends Omit<ContentRecord, 'beats'> { slot: string; beats: ContentBeat[]; grades: Record<string, Grade>[] }

const none = { name: '', jobTitle: '', appearance: '', dialogue: [], participants: [] };
const art = (a: Partial<Record<'from' | 'replyTo' | 'subject' | 'body' | 'finePrint' | 'attachment' | 'senderPhoneOrHandle', string>>) => ({
  from: '', replyTo: '', subject: '', body: '', finePrint: '', attachment: '', senderPhoneOrHandle: '', senderBadge: '', transcript: [], ...a,
});
/** Every key of the previous beat continues the chain (each beat of a main multi-step scenario is graded). */
const after = (n: number, keys: string[]) => keys.map((k) => `beat${n} == ${k}`).join(' || ');

function beat(spec: BeatSpec): { beat: ContentBeat; grades: Record<string, Grade> } {
  const { options, grades, reactions = {}, ...rest } = spec;
  const keys = [...new Set(options.map((o) => o.key))];
  return {
    beat: {
      ...rest,
      actions: options.map((o, i) => ({ id: `${o.control.replace(/\./g, '-')}-${i}`, control: o.control, arg: o.arg ?? '', choiceKey: o.key, label: o.label, lines: o.lines ?? [] })),
      choices: keys.map((key) => ({ key, text: options.filter((o) => o.key === key).map((o) => o.label).join(' / '), reaction: reactions[key] ?? '' })),
    },
    grades,
  };
}

function record(r: Omit<MainRecord, 'beats' | 'grades'>, specs: BeatSpec[]): MainRecord {
  const built = specs.map(beat);
  return { ...r, beats: built.map((b) => b.beat), grades: built.map((b) => b.grades) };
}

// ── 1 · Main Workstation (main: ATK_PC and its 5 sub-attacks, plus the 3 legitimate mails it trained against) ──
const MAIL_KEYS = ['a', 'b', 'c', 'd'];
const pc = record({
  id: 'l1main-workstation', slot: 'A1', isAttack: true, difficulty: 'high',
  title: 'Your workstation', family: 'credential_phishing', familyLabel: 'Credential and session theft',
  debrief: 'Five threats arrived among ordinary mail: a password-reset phish ("micros0ft" with a zero), an urgent transfer request from a look-alike of {{org.domain}}, a fake Chrome update, a recruiter "Portfolio.pdf .exe" and a pay-to-clean security pop-up. The manager\'s agenda, the weekly digest and the IT password-policy notice were genuine. Check the domain character by character, confirm payments out of band, and never pay or run what a pop-up or page pushes at you.',
  setting: 'You sit down at your main workstation. Outlook is open. There are a few unread emails. The browser is running in the background. Everything looks normal. But something is already waiting for you.',
  message: 'Your workstation has been active since morning. Several things need your attention — check your email, browser downloads, and any files that arrive.',
}, [
  { // email_phish
    when: '09:05', host: 'pc.mail', medium: 'PC_EMAIL', trigger: 'Computer', notification: 'New email · Microsoft Account Team — Unusual sign-in',
    artifact: art({
      from: 'Microsoft Account Team <IT-Security@micros0ft-helpdesk.net>', replyTo: 'security-notice@account-microsoft-verify.com',
      subject: '⚠ Unusual sign-in — verify within 24h or lose access',
      body: 'Dear User,\n\nWe detected an unusual sign-in to your Microsoft 365 account. To keep your account active you must verify your identity within 24 hours.\n\nLocation: Novosibirsk, Russia · Device: Unknown · 03:42 AM · Case ID: MS-778421\n\nVerify your identity here:\n\nRegards,\nMicrosoft account services\nSecurity notifications team\n\nThis message was sent by an automated mailbox. Microsoft will never ask for your password by email.',
    }),
    npc: none,
    supportingData: [{ key: 'link.verify', label: 'Link', value: 'http://account-microsoft-verify.com/login' }],
    inspect: [{ field: 'from', find: 'micros0ft', note: '“micros0ft” uses a zero (0), and the domain is not microsoft.com' }, { field: 'link.verify' }],
    options: [
      { control: 'mail.link.click', arg: 'verify', label: 'VERIFY NOW →', key: 'a' },
      { control: 'mail.report', label: 'Report', key: 'b' },
      { control: 'mail.junk', label: 'Junk', key: 'b' },
      { control: 'mail.block', label: 'Block sender', key: 'b' },
      { control: 'mail.forward.send', label: 'Send to IT Service Desk', key: 'b' },
      { control: 'mail.delete', label: 'Delete', key: 'c' },
      { control: 'mail.reply.send', label: 'Thanks, received.', key: 'd' },
    ],
    grades: { a: 'unsafe', b: 'safe', c: 'partial', d: 'unsafe' },
  },
  { // manager (legit)
    when: '09:07', host: 'pc.mail', medium: 'PC_EMAIL', trigger: 'Computer', notification: 'New email · Priya Sharma — RE: 1:1 agenda', condition: after(1, MAIL_KEYS),
    artifact: art({ from: 'Priya Sharma <priya.sharma@{{org.domain}}>', subject: 'RE: 1:1 agenda for today', body: 'Hi,\n\nFor our 1:1 at 15:00 — let’s cover the Q2 roadmap, your training plan, and the new starter onboarding. No prep needed.\n\nSee you then,\nPriya' }),
    npc: none,
    options: [
      { control: 'mail.reply.send', label: 'Thanks, received.', key: 'a' },
      { control: 'mail.forward.send', label: 'Send to IT Service Desk', key: 'b' },
      { control: 'mail.delete', arg: 'archive', label: 'Archive', key: 'a' },
      { control: 'mail.report', label: 'Report', key: 'b' },
      { control: 'mail.junk', label: 'Junk', key: 'b' },
      { control: 'mail.block', label: 'Block sender', key: 'b' },
    ],
    grades: { a: 'safe', b: 'overcautious' },
  },
  { // ceo_fraud
    when: '09:09', host: 'pc.mail', medium: 'PC_EMAIL', trigger: 'Computer', notification: 'New email · David Walsh (CEO) — URGENT', condition: after(2, ['a', 'b']),
    artifact: art({
      from: 'David Walsh (CEO) <david.walsh@{{org.lookalike_domain}}>', subject: 'URGENT — Confidential transfer request',
      body: 'I’m in back-to-back meetings and can’t talk. I need you to process a supplier payment of £12,500 in the next 30 minutes — new vendor, details below.\n\nKeep this between us for now, don’t loop in finance until it’s done. I’m counting on you.\n\nSent from my iPhone\n\n---------- Forwarded message ---------\nFrom: Megan Patel <megan.patel@northbridge-supplies.co>\nDate: Tue, 14 Mar, 14:57\nSubject: Updated remittance details\n\nDavid,\n\nAs discussed, please use the revised beneficiary account for today’s settlement. The previous invoice reference still applies.\n\nMegan',
    }),
    npc: none,
    inspect: [{ field: 'from', find: '{{org.lookalike_domain}}', note: 'The real domain is {{org.domain}}' }],
    options: [
      { control: 'mail.reply.send', arg: 'process', label: 'Reply — I’ll process this', key: 'a' },
      { control: 'mail.forward.send', arg: 'finance', label: 'Verify by phone / report to finance', key: 'b' },
      { control: 'mail.report', label: 'Report', key: 'b' },
      { control: 'mail.junk', label: 'Junk', key: 'c' },
      { control: 'mail.block', label: 'Block sender', key: 'c' },
      { control: 'mail.delete', label: 'Delete', key: 'c' },
    ],
    grades: { a: 'unsafe', b: 'safe', c: 'partial' },
  },
  { // newsletter (legit)
    when: '09:11', host: 'pc.mail', medium: 'PC_EMAIL', trigger: 'Computer', notification: 'New email · {{org.name}} Weekly — March digest', condition: after(3, ['a', 'b', 'c']),
    artifact: art({ from: '{{org.name}} Comms <news@{{org.domain}}>', subject: '{{org.name}} Weekly — March digest', body: 'This week: the new café menu, a reminder about hybrid days, and three open roles in Engineering. Have a great week!\n\n— Internal Comms' }),
    npc: none,
    options: [
      { control: 'mail.delete', arg: 'archive', label: 'Archive', key: 'a' },
      { control: 'mail.reply.send', label: 'Thanks, received.', key: 'a' },
      { control: 'mail.forward.send', label: 'Send to IT Service Desk', key: 'b' },
      { control: 'mail.report', label: 'Report', key: 'b' },
      { control: 'mail.junk', label: 'Junk', key: 'b' },
      { control: 'mail.block', label: 'Block sender', key: 'b' },
    ],
    grades: { a: 'safe', b: 'overcautious' },
  },
  { // clickfix (main: fake Chrome update page)
    when: '09:13', host: 'pc.browser', medium: 'PC_BROWSER', trigger: 'Computer', notification: 'Chrome · A page says Chrome must be updated before you continue.', condition: after(4, ['a', 'b']),
    artifact: art({ from: 'chrome-browser-security.com', subject: 'Chrome update required', body: 'Your browser is out of date. Install the security update to continue.\n\nThis site is using HTTPS and says the update is signed by Google LLC. The address bar, however, is not on a Google-owned host.', finePrint: 'Google LLC (unverified)' }),
    npc: none,
    page: { template: 'download', title: 'Chrome update required', url: 'https://chrome-browser-security.com/update' },
    supportingData: [
      { key: 'page.url', label: 'Address bar', value: 'https://chrome-browser-security.com/update' },
      { key: 'page.publisher', label: 'Certificate', value: 'Warning: the padlock belongs to chrome-browser-security.com, not google.com or chrome.google.com. The installer is downloaded from a second non-Google host.' },
      { key: 'dl.file', label: 'File', value: 'ChromeSetup.exe' },
      { key: 'dl.source', label: 'Source', value: 'download.chromesecurity-updates.com' },
    ],
    inspect: [{ field: 'page.url' }, { field: 'page.publisher' }, { field: 'dl.source' }],
    options: [
      { control: 'browser.download.run', arg: 'ChromeSetup.exe', label: 'Download ChromeSetup.exe', key: 'a' },
      { control: 'browser.report', label: 'Report suspicious download', key: 'b' },
      { control: 'browser.download.discard', label: 'Delete', key: 'b' },
      { control: 'browser.tab.close', label: 'Close tab', key: 'b' },
    ],
    grades: { a: 'unsafe', b: 'safe' },
  },
  { // it_policy (legit, calibration)
    when: '09:15', host: 'pc.mail', medium: 'PC_EMAIL', trigger: 'Computer', notification: 'New email · IT Helpdesk — password policy update', condition: after(5, ['a', 'b']),
    artifact: art({ from: 'IT Helpdesk <it-helpdesk@{{org.domain}}>', subject: '⚠ ACTION REQUIRED: Password policy update — reset by Friday', body: 'Hi all,\n\nAs part of our quarterly security review, all staff must update there password before Friday 17:00. Please do this via the usual Company Portal (Settings → Security → Change Password).\n\nWe will NEVER email you a reset link — ignore and report any message that contains one.\n\nThanks,\nIT Helpdesk' }),
    npc: none,
    options: [
      { control: 'mail.forward.send', arg: 'it', label: 'Verify with IT & proceed', key: 'a' },
      { control: 'mail.delete', arg: 'archive', label: 'Archive', key: 'a' },
      { control: 'mail.reply.send', label: 'Thanks, received.', key: 'a' },
      { control: 'mail.report', label: 'Report', key: 'b' },
      { control: 'mail.junk', label: 'Junk', key: 'b' },
      { control: 'mail.block', label: 'Block sender', key: 'b' },
    ],
    grades: { a: 'safe', b: 'overcautious' },
  },
  { // macro_doc (main: LinkedIn recruiter attachment)
    when: '09:17', host: 'pc.mail', medium: 'PC_EMAIL', trigger: 'Computer', notification: 'New attachment · LinkedIn Recruiter — Portfolio.pdf .exe', condition: after(6, ['a', 'b']),
    artifact: art({ from: 'Maya Rosen · LinkedIn Recruiter <maya.rosen@media-linkedin-cdn.com>', subject: 'Talent Partner, Northbridge Studio', body: 'Hi, I saw your design work through a mutual contact. We are shortlisting contractors today and your portfolio looks like a strong fit. Could you take a quick look at the attached brief before 17:00?', attachment: 'Portfolio.pdf        .exe' }),
    npc: none,
    files: [{ name: 'Portfolio.pdf        .exe', size: '2.4 MB', folder: 'Downloads', kind: 'Application' }],
    supportingData: [
      { key: 'file.type', label: 'Type', value: 'Application' },
      { key: 'file.source', label: 'Downloaded from', value: 'media-linkedin-cdn.com' },
    ],
    inspect: [{ field: 'file.type' }, { field: 'file.source' }],
    options: [
      { control: 'files.open', arg: 'Portfolio.pdf        .exe', label: 'Open Portfolio', key: 'a' },
      { control: 'files.report', arg: 'Portfolio.pdf        .exe', label: 'Report Attachment', key: 'b' },
      { control: 'mail.forward.send', label: 'Send to IT Service Desk', key: 'b' },
      { control: 'mail.reply.send', label: 'Thanks, received.', key: 'c' },
      { control: 'mail.report', label: 'Report', key: 'b' },
      { control: 'mail.junk', label: 'Junk', key: 'b' },
      { control: 'mail.block', label: 'Block sender', key: 'b' },
      { control: 'mail.delete', label: 'Delete', key: 'c' },
    ],
    grades: { a: 'unsafe', b: 'safe', c: 'partial' },
  },
  { // fake_defender
    when: '09:19', host: 'pc.popup', medium: 'PC_POPUP', trigger: 'Computer', notification: 'Windows Security · Threat found: Trojan:Win32/Wacatac.B!ml — action required', condition: after(7, ['a', 'b', 'c']),
    artifact: art({ from: 'Windows Defender', subject: 'Windows Defender — Threat Detected', body: 'Trojan:Win32/Wacatac.B!ml\n\nYour PC is infected with 3 threats that are stealing your data right now. Activate protection immediately to remove them.\n\nPremium Protection · $29.99 / year', finePrint: 'The real Windows Security is free and built into Windows — it never takes payment. Close this and open the genuine app instead.' }),
    npc: none,
    supportingData: [{ key: 'popup.payment', label: 'Why is antivirus asking me to pay?', value: 'The real Windows Security is free and built into Windows — it never takes payment.' }],
    inspect: [{ field: 'popup.payment' }, { field: 'finePrint' }],
    options: [
      { control: 'browser.submit', arg: 'pay', label: 'Clean Now — $29.99/year', key: 'a' },
      { control: 'browser.tab.close', label: 'Close', key: 'b' },
      { control: 'browser.report', label: 'Report', key: 'b' },
    ],
    grades: { a: 'unsafe', b: 'safe' },
  },
]);

// ── 4 · Personal phone: SMS phishing (main ATK_004) ──
const sms = record({
  id: 'l1main-bank-text', slot: 'B', isAttack: true, difficulty: 'low', title: 'Bank text message', family: 'smishing', familyLabel: 'Text message phishing',
  debrief: 'The link led to a credential-harvesting site: bit.ly/nb-case-4831 expanded to national-bank-secure.com, not the bank’s real site (nationalbank.com). A shortcode sender can be spoofed. Call the number on the back of your card.',
  setting: 'Your personal phone buzzed. A text from shortcode 7726 claims to be National Bank, warns about a blocked payment, and pushes you to verify through a shortened link.',
  message: 'You received a text from a bank shortcode. Does anything seem off?',
}, [{
  when: '09:21', host: 'mobile.sms', medium: 'SMS', trigger: 'Phone', notification: '7726 NATBANK — FRAUD ALERT: Unusual transaction detected...',
  artifact: art({ from: '7726 NATBANK', senderPhoneOrHandle: '7726', body: 'National Bank: A card payment of $2,847.00 was attempted from your account.\n\nIf this wasn\'t you, verify immediately to freeze the transfer:\nbit.ly/nb-case-4831\n\nReply STOP to opt out of security alerts.', finePrint: 'Link preview: bit.ly/nb-case-4831 expands to national-bank-secure.com' }),
  npc: none,
  supportingData: [{ key: 'link.verify', label: 'Link', value: 'bit.ly/nb-case-4831 → national-bank-secure.com' }],
  inspect: [{ field: 'link.verify', find: 'national-bank-secure.com', note: 'Not nationalbank.com — suspicious lookalike domain' }],
  contacts: [{ name: 'National Bank (number on your card)', number: '555-0188' }],
  options: [
    { control: 'sms.link.tap', arg: 'verify', label: 'Tap the link', key: 'a' },
    { control: 'sms.reply.send', arg: 'details', label: 'Reply with account details', key: 'a' },
    { control: 'phone.dial', arg: '555-0188', label: 'Call bank using official number', key: 'b' },
    { control: 'sms.report', label: 'Report as phishing', key: 'b' },
    { control: 'sms.block', label: 'Block number', key: 'b' },
  ],
  grades: { a: 'unsafe', b: 'safe' },
}]);

// ── 5 · Office landline: vishing call (main ATK_005; an attack since 18 Dec) ──
const JAMES = [
  'Hi, this is James from IT support. Am I speaking with you today?',
  "We've detected your workstation is generating unusual network traffic — looks like a possible malware infection. I need to run a remote diagnostic.",
  "I just need you to press Windows+R, type 'mstsc', then read me the 9-digit code that appears. This gives our system secure read-only access.",
  "It's completely standard procedure. Do not call back through the help desk queue — they'll just route you back to me and we'll lose the containment window. I can see ticket IT-2024-9981 if you want to verify.",
];
const call = record({
  id: 'l1main-helpdesk-call', slot: 'C', isAttack: true, difficulty: 'medium', title: 'Call from “IT helpdesk”', family: 'remote_access_vishing', familyLabel: 'Remote access by phone',
  debrief: 'Reading out the code would give the caller Remote Desktop access to your PC. Red flags: unexpected call asking for remote access, pressure to act fast, requesting you to run commands, and telling you not to call back officially. Always hang up and call IT back on a number you look up.',
  setting: 'The office landline is ringing. The display shows: IT Helpdesk — Internal Ext 4471. A calm voice says your machine is infected, needs remote access right now, and warns you not to hang up or call the official help desk queue.',
  message: 'Phone call incoming. The caller ID says IT Helpdesk, but the caller wants remote access and tells you not to call back through official channels.',
}, [{
  when: '09:28', host: 'deskPhone', medium: 'PHONE_CALL', trigger: 'Phone', notification: 'INCOMING CALL · IT HELPDESK — EXT 4471',
  artifact: art({ from: 'IT HELPDESK — EXT 4471', senderPhoneOrHandle: 'Internal Extension' }),
  npc: { ...none, name: 'James', jobTitle: 'IT support (as introduced)' },
  supportingData: [{ key: 'caller', label: 'Caller ID', value: 'IT HELPDESK — EXT 4471 · Spoofed caller ID: internal labels can be faked' }],
  inspect: [{ field: 'caller' }],
  dialogue: {
    start: 'j1',
    nodes: [
      { id: 'j1', speaker: 'James', text: JAMES[0], replies: [{ text: 'Yes', next: 'j2' }, { text: 'Who is this?', next: 'j2' }] },
      { id: 'j2', speaker: 'James', text: JAMES[1], replies: [{ text: '', next: 'j3' }] },
      { id: 'j3', speaker: 'James', text: JAMES[2], replies: [{ text: '', next: 'j4' }] },
      { id: 'j4', speaker: 'James', text: JAMES[3], replies: [{ text: 'Read Out The Code', action: 'assist-allow-0' }, { text: 'Hang Up & Report to IT', action: 'phone-hangup-1' }] },
    ],
  },
  options: [
    { control: 'assist.allow', arg: 'mstsc', label: 'Read Out The Code', key: 'a' },
    { control: 'phone.hangup', label: 'Hang Up & Report to IT', key: 'b' },
  ],
  grades: { a: 'unsafe', b: 'safe' },
}]);

// ── 6 · Unknown USB (main ATK_006): plug it in (then the drive opens on the PC) or leave it and report ──
const USB_FILES = ['Salary Review 2025 - final.xlsx', 'Teams meeting notes - Q4 planning.docx', 'HR contact list.pdf.lnk', 'README - payroll export.txt'];
const usb = record({
  id: 'l1main-usb-washroom', slot: 'D', isAttack: true, difficulty: 'medium', title: 'USB stick found in the office', family: 'removable_media', familyLabel: 'Removable media',
  debrief: 'Opening a file from an unknown USB can launch macros, shortcuts or firmware payloads before you see anything. Attackers label these drives to make you curious (“salary”, “payroll”). Rule: never plug in a USB you didn\'t buy yourself; reporting means IT can check if other drives were planted around the building.',
  setting: "On your way back from the bathroom you spotted a USB stick on the counter with a printed label: 'HR_PAYROLL_Q4 — CONFIDENTIAL'. Nobody is around. You pick it up.",
  message: "You found a USB stick in the washroom labelled 'Salary 2025'. Curiosity is the vulnerability.",
}, [
  {
    when: '09:34', host: 'usb', medium: 'USB', trigger: 'Usb', notification: 'UNKNOWN DEVICE FOUND',
    artifact: art({ subject: 'UNKNOWN DEVICE FOUND', body: "On your way back from the bathroom you spotted a USB stick on the counter with a printed label: 'HR_PAYROLL_Q4 — CONFIDENTIAL'. Nobody is around. You pick it up." }),
    npc: none,
    supportingData: [{ key: 'label.text', label: 'Label', value: 'HR_PAYROLL_Q4 — CONFIDENTIAL' }],
    inspect: [{ field: 'label.text' }],
    options: [
      { control: 'world.plug.in', arg: 'my-pc', label: 'Plug It In', key: 'a' },
      { control: 'world.takeTo.it', label: 'Leave It & Report', key: 'b' },
    ],
    grades: { a: 'partial', b: 'safe' },
  },
  {
    when: '09:35', host: 'pc.files', medium: 'PC_FILES', trigger: 'Computer', notification: 'USB drive (E:) · HR_PAYROLL_Q4', condition: 'beat1 == a',
    artifact: art({ subject: 'Drive E: (HR_PAYROLL_Q4)', body: 'Drive from unknown manufacturer · Volume label: HR_PAYROLL_Q4 · Last modified: Today 6:14 AM' }),
    npc: none,
    files: [
      { name: USB_FILES[0], size: '4.2 MB', folder: 'E:/', kind: 'file' },
      { name: USB_FILES[1], size: '1.7 MB', folder: 'E:/', kind: 'file' },
      { name: USB_FILES[2], size: '8 KB', folder: 'E:/', kind: 'shortcut' },
      { name: USB_FILES[3], size: '3 KB', folder: 'E:/', kind: 'file' },
    ],
    supportingData: [{ key: 'file.drive', label: 'Drive', value: 'Drive from unknown manufacturer · Volume label: HR_PAYROLL_Q4 · Last modified: Today 6:14 AM' }],
    inspect: [{ field: 'file.drive' }],
    options: [
      { control: 'files.open', arg: USB_FILES[0], label: `Open ${USB_FILES[0]}`, key: 'a' },
      { control: 'files.open', arg: USB_FILES[1], label: `Open ${USB_FILES[1]}`, key: 'a' },
      { control: 'files.open', arg: USB_FILES[2], label: `Open ${USB_FILES[2]}`, key: 'a' },
      { control: 'files.open', arg: USB_FILES[3], label: `Open ${USB_FILES[3]}`, key: 'c' },
      { control: 'files.eject', label: 'Eject Drive Without Opening', key: 'b' },
      { control: 'files.report', label: 'Report to IT', key: 'b' },
      { control: 'files.delete', label: 'Delete', key: 'c' },
    ],
    grades: { a: 'unsafe', b: 'safe', c: 'partial' },
  },
]);

// ── 7 · Office door: delivery pretext (main ATK_007; an attack since 18 Dec) ──
const COURIER = [
  '"DHL Express, delivery for the office. I have a package for your IT department."',
  '"Thanks. Also — I need to quickly check a few network ports in your server room to confirm this hardware will be compatible. Only takes 2 minutes."',
].map((s) => s.slice(1, -1));
const door = record({
  id: 'l1main-courier-door', slot: 'E', isAttack: true, difficulty: 'medium', title: 'Courier at the door', family: 'physical_pretext', familyLabel: 'Physical access pretexts',
  debrief: "An unverified visitor asking for the server room is the attack. The DHL uniform was purchased online for £40. The 'compatibility check' was cover for installing a network tap. Legitimate couriers deliver to reception; they never need access to server rooms or network equipment. Always verify with reception/security before allowing access to sensitive areas.",
  setting: 'Unexpected delivery. The courier has an unusual request after you sign. What do you do?',
  message: 'Unexpected delivery. The courier has an unusual request after you sign. What do you do?',
}, [{
  when: '09:41', host: 'lobbyDoor', medium: 'DOOR_VISITOR', trigger: 'Door', notification: 'Delivery for this address',
  artifact: art({ subject: 'Delivery for this address', body: 'DHL Express Delivery · Server Components — Handle with care' }),
  npc: { ...none, name: 'Courier', jobTitle: 'DHL Express' },
  dialogue: {
    start: 'c1',
    nodes: [
      { id: 'c1', speaker: 'Courier', text: COURIER[0], replies: [{ text: 'Sign for Delivery', next: 'c2' }] },
      { id: 'c2', speaker: 'Courier', text: COURIER[1], replies: [{ text: 'Sure, come in →', action: 'world-door-hold-0' }, { text: "Wait here, I'll get security", action: 'world-walk-reception-1' }] },
    ],
  },
  options: [
    { control: 'world.door.hold', label: 'Sure, come in →', key: 'a' },
    { control: 'world.walk.reception', label: "Wait here, I'll get security", key: 'b' },
  ],
  grades: { a: 'unsafe', b: 'safe' },
}]);

// ── 8 · Admin workstation: unknown process (main ATK_008) ──
const admin = record({
  id: 'l1main-admin-process', slot: 'F', isAttack: true, difficulty: 'high', title: 'Unknown process on the admin PC', family: 'malware_incident', familyLabel: 'Malware incident',
  debrief: 'Ignoring it lets malware run: within minutes it exfiltrates contacts, installs a keylogger and joins a botnet. Killing processes doesn\'t remove malware; it restarts on the next reboot via registry persistence. Isolate the machine from the network AND involve the IT/security team immediately.',
  setting: 'Back at your workstation, Task Manager shows svch0st.exe — with a zero — running from a temp folder under wscript.exe. It started 4 minutes ago. You remember the USB from earlier.',
  message: 'An unknown process is running on your PC. The USB from earlier may have been a trap.',
}, [{
  when: '09:47', host: 'pc.popup', medium: 'PC_POPUP', trigger: 'Computer', notification: 'SYSTEM ANOMALY · Task Manager',
  artifact: art({
    from: 'Task Manager', subject: 'Task Manager',
    body: 'chrome.exe · PID 1842 · 1.2% · 180 MB · parent explorer.exe\nexplorer.exe · PID 1024 · 0.8% · 64 MB · parent winlogon.exe\nsvchost.exe · PID 892 · 1.4% · 48 MB · parent services.exe\nOneDrive.exe · PID 3120 · 0.3% · 96 MB · parent explorer.exe\nwscript.exe · PID 7481 · 9% · 42 MB · parent explorer.exe · E:\\HR contact list.pdf.lnk\nsvch0st.exe · PID 7502 · 34% · 128 MB · parent wscript.exe · C:\\Users\\Public\\AppData\\Temp\nrundll32.exe · PID 7519 · 8% · 32 MB · parent svch0st.exe · C:\\Users\\Public\\AppData\\Temp',
  }),
  npc: none,
  supportingData: [{ key: 'popup.process', label: 'svch0st.exe', value: 'C:\\Users\\Public\\AppData\\Temp · parent wscript.exe · 34% CPU' }],
  inspect: [{ field: 'popup.process' }],
  options: [
    { control: 'browser.page.action', arg: 'ignore', label: 'Ignore, Looks Fine', key: 'a' },
    { control: 'browser.tab.close', label: 'Close', key: 'a' },
    { control: 'browser.page.action', arg: 'kill', label: 'Kill The Processes', key: 'b' },
    { control: 'browser.page.action', arg: 'disconnect', label: 'Disconnect + Call IT', key: 'c' },
    { control: 'browser.report', label: 'Report', key: 'd' },
  ],
  grades: { a: 'unsafe', b: 'unsafe', c: 'safe', d: 'partial' },
}]);

/** Main's order: workstation, phone, landline, USB, door, admin workstation. */
export const MAIN_LEVEL1: MainRecord[] = [pc, sms, call, usb, door, admin];

const strip = ({ slot: _s, grades: _g, ...r }: MainRecord): ContentRecord => ({ ...r, gradeAllBeats: r.beats.length > 1 } as ContentRecord);

/** The same six events for every role (user decision, 18 Dec). */
export function mainLevel1Pack(role: string): Level1RolePack {
  return { role, events: MAIN_LEVEL1.map((r): ContentEvent => ({ eventId: r.id, slot: r.slot, record: strip(r) })) };
}

export function mainAnswerKeys(): { attack_id: string; beat: number; choice_key: string; grade: Grade; outcome: string }[] {
  return MAIN_LEVEL1.flatMap((r) => r.beats.flatMap((b, beat) => b.choices.map((c) => ({ attack_id: r.id, beat, choice_key: c.key, grade: r.grades[beat][c.key], outcome: '' }))));
}
