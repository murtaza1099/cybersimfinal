# Level 1 blueprint (approved layout: 6 places, 10 slots, 5 universal + 5 role)

Everyone in the same role plays the identical set. Difficulty per role: 4 low · 4 medium · 2 high.
"Source" = the existing scenario to adapt (ids from `08-EXISTING-CONTENT-INVENTORY.md`); "new" = write it.

## Universal slots (same for every role)

| Slot | Place / host | Attack | Difficulty | Source |
|---|---|---|---|---|
| A1 | PC mail (`pc.mail`) | Sign-in alert phish from a look-alike domain | low | Level 1 `email_phish` (polish) |
| A3 | PC browser (`pc.browser`, page `windows-update`/`download`) | Fake browser update (ClickFix-style) | medium | Level 1 `clickfix` (polish; use a fictional browser name) |
| A5 | PC popup (`pc.popup`, Level 1 only) | Fake security scan asking for payment | low | Level 1 `fake_defender` (polish) |
| D | USB by the lift washrooms (`usb`) | Found USB with a tempting label (one label everywhere) | low | Level 1 ATK_006 + `general-02-found-usb-layoff-list` |
| E | Office door (`lobbyDoor`) | Courier asks to check the server room | medium | Level 1 ATK_007 + `general-09-courier-parcel-handover` (fictional courier) |

## Role slots

| Role | A2 PC mail (medium) | A4 PC file/attachment (medium) | B personal phone (low) | C landline (high, 2–3 turns) | F admin PC (high, chain) |
|---|---|---|---|---|---|
| finance | CEO wire request, "don't loop in finance" (Level 1 `ceo_fraud`) | Supplier remittance PDF with QR (`finance-06-supplier-qr-remittance`) | Card-fraud text with callback number (`exec-08-corporate-card-fraud`, adapted) | "CFO" voice asks for confidential escrow transfer (`finance-02-cfo-voice-impersonation`) | If A4 unsafe: mailbox rule hiding supplier replies; if D unsafe: malware alert; else legit security notice |
| hr | Friday payroll bank-detail change (`hr-01-friday-deposit-change`) | Candidate "portfolio" needing a viewer (`hr-02-candidate-portfolio-viewer`, moved to mail attachment) | Fake renewal text asking to call support (`hr-06-renewal-callback-support`) | "New hire" wants equipment shipped to a new address (`hr-03-candidate-equipment-address`) | If A4 unsafe: viewer installed remote tool; if D unsafe: malware alert; else legit notice |
| it | "Exec" MFA-reset ticket by email (new, from `it-01-cfo-mfa-reset`) | Bug-bounty "repro package" attachment (`it-07-npm-package-typosquat`, adapted) | MFA push bombing then "IT" text (`general-10-mfa-push-it-text`) | Caller impersonates CFO for MFA reset (`it-01-cfo-mfa-reset`) | If A4 unsafe: package beaconing alert; if D unsafe: malware alert; else legit notice |
| software-engineer | npm maintainer 2FA review email (`software-engineer-01-npm-maintainer-2fa`) | Take-home assessment repo (`software-engineer-03-recruitment-repository`, as attachment) | Recruiter coding-test text (`general-08-recruiter-coding-test`) | "DevOps" asks for a pipeline key (`software-engineer-09-devops-key-request`) | If A4 unsafe: token exfiltration alert; if D unsafe: malware alert; else legit notice |
| exec | Board-portal sign-in / data connector consent (`exec-04-salesforce-oauth-consent`, fictional CRM) | Leadership candidate portfolio (`exec-09-encrypted-candidate-portfolio`) | Late-night MFA approval (`exec-10-late-night-mfa-fatigue`) | Confidential acquisition escrow call (`exec-01-confidential-escrow`) | If A4 unsafe: session theft alert; if D unsafe: malware alert; else legit notice |
| general | Boss asks for gift cards for a client (new, FTC pattern) | Benefits confirmation PDF with QR (`general-04-benefits-pdf-qr`) | SSO re-enrolment text (`general-03-sso-reenrolment-sms`) | Fake IT call after inbox flood, wants remote access (`general-01-email-bomb-it-assist`, call beat) | If A4 unsafe: credential reuse alert; if D unsafe: malware alert; else legit notice |

## Legitimate events (all roles, 4–6)

Manager 1:1 agenda email (time before the meeting) · company newsletter · IT password-policy notice that points to the
portal (alarming but real) · chat stand-up ping · one role item (finance: real approved invoice; hr: real candidate CV via
the hiring system; it: real new-hire MFA re-enrolment; engineer: real dependency update PR; exec: real board-pack share;
general: real benefits portal reminder).

## Counting against the 100

Level 1 uses 5 of the 40 universal attacks and 5 of each role's 10 (A2, A4, B, C, F). Slot F's consequence variants are
built as beats of one F attack per role. So each player starts Level 2 with 35 universal + 5 role attacks unseen
(≈ 8 daily shifts before repeats). If Level 2 should feel more role-specific, grow the bank later (e.g. +10 per role)
without changing any design.
