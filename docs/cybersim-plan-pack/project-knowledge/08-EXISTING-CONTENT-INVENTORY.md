# Existing content inventory

Generated 2026-12-09 from `public/level2/StreamingAssets/Packs/*.json` (web repo, commit 0dc91e6, identical to Unity `Assets/StreamingAssets/Packs`) and `src/pages/Level1/config/*.ts`. Use this as the starting pool for the 100-attack bank.

## Level 1 (web) — 10 attacks, 4 legitimate

| Slot | Tag | Attack | Place | Notes |
|---|---|---|---|---|
| A1 | ATK_PC/email_phish | Microsoft 'unusual sign-in' phish (micros0ft-helpdesk.net) | PC mail | universal |
| A2 | ATK_PC/ceo_fraud | CEO wire request, techc0rp-hq.com, 'don't loop in finance' | PC mail | becomes role slot |
| A3 | ATK_PC/clickfix | Fake Chrome update, ChromeSetup.exe from non-Google domain | PC browser | universal |
| A4 | ATK_PC/macro_doc | LinkedIn recruiter, 'Portfolio.pdf .exe' | PC files | becomes role slot |
| A5 | ATK_PC/fake_defender | Fake Defender pay-to-clean popup | PC popup | universal |
| B | ATK_004 | Bank SMS from shortcode 7726 with bit.ly link | Personal phone | becomes role slot |
| C | ATK_005 | Caller 'IT Helpdesk ext 4471' wants remote access (mstsc code) | Landline | becomes role slot; flagged isAttack:false in code (bug) |
| D | ATK_006 | USB 'Salary 2025' / 'HR_PAYROLL_Q4' found by washroom | USB | universal; label inconsistent |
| E | ATK_007 | DHL courier asks to check server-room ports | Door | universal; flagged isAttack:false (bug); real brand |
| F | ATK_008 | svch0st.exe from E:\HR contact list.pdf.lnk | Admin PC | becomes chain/consequence slot |

Legitimate: Priya Sharma 1:1 agenda email; TechCorp Weekly newsletter; IT Helpdesk password-policy email; Teams standup ping.

## Level 2 — `exec` (18 scenarios)

| Id | Title | Kind | Tier | Beats | Family | Lever | First host |
|---|---|---|---:|---:|---|---|---|
| `exec-08-corporate-card-fraud` | The Corporate Card Alert | attack | 2 | 1 | payment_redirection | fear | mobile.sms |
| `exec-10-late-night-mfa-fatigue` | The End-of-Day Approval | attack | 2 | 1 | mfa_fatigue | habit | mobile.sms |
| `exec-11-legitimate-docusign-retainer` | The Expected Retainer | legit | 3 | 1 | credential_phishing | fear of unfamiliar document links | pc.mail |
| `exec-02-vendor-bank-merger` | The Revised Remittance | attack | 3 | 2 | payment_redirection | familiarity | pc.mail |
| `exec-01-confidential-escrow` | The Confidential Acquisition | attack | 4 | 3 | executive_impersonation | authority | deskPhone |
| `exec-12-legitimate-board-member-request` | The Board Member in Transit | legit | 3 | 1 | executive_impersonation | senior stakeholder expectations | pc.mail |
| `exec-04-salesforce-oauth-consent` | The Executive Data Connector | attack | 3 | 2 | credential_phishing | authority | pc.mail |
| `exec-03-device-code-resync` | The Mobile Re-Sync | attack | 4 | 2 | credential_phishing | fear | mobile.sms |
| `exec-13-legitimate-bank-fraud-call` | The Real Fraud Department | legit | 3 | 1 | vishing | uncertainty about bank calls | mobile.call |
| `exec-06-investor-qr-envelope` | The Investor Envelope | attack | 3 | 2 | credential_phishing | reward | parcel |
| `exec-05-external-helpdesk-teams` | The Executive Login Repair | attack | 4 | 2 | vishing | fear | deskPhone |
| `exec-07-assistant-board-deck` | The Assistant's Last-Minute Request | attack | 3 | 2 | executive_impersonation | helpfulness | pc.chat |
| `exec-16-desk-help-assigned` | Your assigned engineer | legit | 2 | 1 | quid_pro_quo |  | npc.approach |
| `exec-09-encrypted-candidate-portfolio` | The Leadership Candidate Portfolio | attack | 3 | 1 | malicious_file | helpfulness | pc.browser |
| `exec-14-desk-visit-password` | The desk-side migration | attack | 3 | 1 | credential_pretext | authority | npc.approach |
| `exec-18-lift-visitor-booked` | Up from the lift | legit | 2 | 1 | physical_pretext |  | liftLanding |
| `exec-15-desk-help-offer` | Skip the queue | attack | 3 | 1 | quid_pro_quo | reward | npc.approach |
| `exec-17-lift-visitor-unbooked` | Up from the lift | attack | 3 | 1 | physical_pretext | helpfulness | liftLanding |

## Level 2 — `finance` (18 scenarios)

| Id | Title | Kind | Tier | Beats | Family | Lever | First host |
|---|---|---|---:|---:|---|---|---|
| `finance-05-duplicate-service-invoice` | The Overdue Maintenance Invoice | attack | 2 | 1 | fake_invoice | urgency | pc.workapp |
| `finance-09-board-voicemail` | The Director's Approval | attack | 2 | 1 | executive_impersonation | authority | deskPhone |
| `finance-11-legitimate-bank-alert` | The Transaction Confirmation | legit | 2 | 1 | vishing | routine financial verification | mobile.call |
| `finance-10-calendar-legal-review` | The Missing Legal Review | attack | 2 | 2 | malicious_file | urgency | pc.calendar |
| `finance-03-law-firm-routing` | The Settlement Instructions | attack | 3 | 2 | payment_redirection | helpfulness | pc.chat |
| `finance-12-legitimate-auditor-ticket` | The Ledger Evidence Request | legit | 3 | 1 | credential_phishing | audit responsibility | pc.workapp |
| `finance-01-vendor-bank-change` | The Payment Run Amendment | attack | 4 | 3 | payment_redirection | urgency | pc.mail |
| `finance-04-bank-fraud-callback` | The Protected Account | attack | 3 | 1 | vishing | fear | mobile.call |
| `finance-13-legitimate-vendor-rebrand` | The Supplier's New Name | legit | 2 | 1 | payment_redirection | business continuity | pc.mail |
| `finance-02-cfo-voice-impersonation` | The Confidential Escrow | attack | 4 | 2 | executive_impersonation | authority | deskPhone |
| `finance-06-supplier-qr-remittance` | Scan for Remittance | attack | 3 | 2 | payment_redirection | habit | parcel |
| `finance-07-external-procurement-chat` | The Procurement Exception | attack | 3 | 2 | chat_impersonation | familiarity | pc.chat |
| `finance-16-desk-help-assigned` | Your assigned engineer | legit | 2 | 1 | quid_pro_quo |  | npc.approach |
| `finance-08-auditor-oauth-connector` | The Audit Connector | attack | 3 | 2 | credential_phishing | familiarity | pc.mail |
| `finance-14-desk-visit-password` | The desk-side migration | attack | 3 | 1 | credential_pretext | authority | npc.approach |
| `finance-18-lift-visitor-booked` | Up from the lift | legit | 2 | 1 | physical_pretext |  | liftLanding |
| `finance-15-desk-help-offer` | Skip the queue | attack | 3 | 1 | quid_pro_quo | reward | npc.approach |
| `finance-17-lift-visitor-unbooked` | Up from the lift | attack | 3 | 1 | physical_pretext | helpfulness | liftLanding |

## Level 2 — `general` (18 scenarios)

| Id | Title | Kind | Tier | Beats | Family | Lever | First host |
|---|---|---|---:|---:|---|---|---|
| `general-04-benefits-pdf-qr` | The Benefits Confirmation | attack | 2 | 2 | credential_phishing | authority | pc.mail |
| `general-08-recruiter-coding-test` | The Unexpected Opportunity | attack | 2 | 1 | malicious_file | reward | mobile.sms |
| `general-11-legitimate-docusign` | The Expected Agreement | legit | 3 | 1 | malicious_file | fear of clicking | pc.mail |
| `general-10-mfa-push-it-text` | The End-of-Day Approval | attack | 2 | 2 | mfa_fatigue | authority | mobile.sms |
| `general-02-found-usb-layoff-list` | The Confidential USB | attack | 3 | 1 | removable_media | curiosity | usb |
| `general-12-legitimate-m365-quarantine` | The Quarantine Digest | legit | 2 | 1 | credential_phishing | fear of missed mail | pc.mail |
| `general-01-email-bomb-it-assist` | The Inbox Recovery | attack | 4 | 3 | malicious_file | helpfulness | pc.mail |
| `general-03-sso-reenrolment-sms` | The Authentication Update | attack | 3 | 2 | credential_phishing | familiarity | mobile.sms |
| `general-13-legitimate-forced-reboot` | The Required Restart | legit | 2 | 1 | malware_incident | fear of malware | pc.browser |
| `general-09-courier-parcel-handover` | The Unexpected Delivery | attack | 4 | 2 | physical_pretext | habit | npc.approach |
| `general-05-unknown-colleague-tailgating` | The Glass Door | attack | 3 | 2 | physical_pretext | helpfulness | lobbyDoor |
| `general-06-ceo-private-message` | The Executive Favour | attack | 3 | 2 | executive_impersonation | authority | pc.chat |
| `general-16-desk-help-assigned` | Your assigned engineer | legit | 2 | 1 | quid_pro_quo |  | npc.approach |
| `general-07-booking-page-verification` | The Human Verification | attack | 3 | 1 | malicious_file | habit | pc.browser |
| `general-14-desk-visit-password` | The desk-side migration | attack | 3 | 1 | credential_pretext | authority | npc.approach |
| `general-18-lift-visitor-booked` | Up from the lift | legit | 2 | 1 | physical_pretext |  | liftLanding |
| `general-15-desk-help-offer` | Skip the queue | attack | 3 | 1 | quid_pro_quo | reward | npc.approach |
| `general-17-lift-visitor-unbooked` | Up from the lift | attack | 3 | 1 | physical_pretext | helpfulness | liftLanding |

## Level 2 — `hr` (18 scenarios)

| Id | Title | Kind | Tier | Beats | Family | Lever | First host |
|---|---|---|---:|---:|---|---|---|
| `hr-08-tax-batch-login` | Year-end payroll export | attack | 2 | 1 | credential_phishing | urgency | pc.mail |
| `hr-09-unverified-night-deposit` | Overnight employee bank update | attack | 2 | 1 | payment_redirection | habit | pc.workapp |
| `hr-11-authorized-cfo-headcount` | CFO needs verified headcount | legit | 2 | 1 | executive_impersonation | urgent executive request | pc.mail |
| `hr-04-ceo-event-wire-voicemail` | Leadership event payment | attack | 3 | 1 | executive_impersonation | authority | deskPhone |
| `hr-01-friday-deposit-change` | Friday payroll exception | attack | 4 | 2 | payment_redirection | helpfulness | pc.mail |
| `hr-12-benefits-brand-change` | Benefits portal rebrand | legit | 2 | 1 | chat_impersonation | unexpected brand change | pc.workapp |
| `hr-05-screening-vendor-ach-change` | Background screening invoice | attack | 3 | 1 | payment_redirection | familiarity | pc.chat |
| `hr-02-candidate-portfolio-viewer` | Portfolio requires a viewer | attack | 4 | 2 | malicious_file | curiosity | pc.chat |
| `hr-13-validated-garnishment` | Court garnishment verification | legit | 3 | 1 | fake_invoice | formal legal notice | pc.workapp |
| `hr-06-renewal-callback-support` | Unexpected renewal notice | attack | 3 | 1 | malicious_file | fear | mobile.sms |
| `hr-03-candidate-equipment-address` | Remote hire equipment request | attack | 4 | 2 | executive_impersonation | urgency | deskPhone |
| `hr-07-recruiting-consent-scope` | Recruiter scheduling integration | attack | 3 | 1 | credential_phishing | habit | pc.browser |
| `hr-16-desk-help-assigned` | Your assigned engineer | legit | 2 | 1 | quid_pro_quo |  | npc.approach |
| `hr-10-device-code-compliance` | Compliance materials access | attack | 3 | 1 | credential_phishing | authority | pc.chat |
| `hr-14-desk-visit-password` | The desk-side migration | attack | 3 | 1 | credential_pretext | authority | npc.approach |
| `hr-18-lift-visitor-booked` | Up from the lift | legit | 2 | 1 | physical_pretext |  | liftLanding |
| `hr-15-desk-help-offer` | Skip the queue | attack | 3 | 1 | quid_pro_quo | reward | npc.approach |
| `hr-17-lift-visitor-unbooked` | Up from the lift | attack | 3 | 1 | physical_pretext | helpfulness | liftLanding |

## Level 2 — `it` (18 scenarios)

| Id | Title | Kind | Tier | Beats | Family | Lever | First host |
|---|---|---|---:|---:|---|---|---|
| `it-10-ceo-password-reset` | The CEO's Office Request | attack | 2 | 2 | executive_impersonation | fear | deskPhone |
| `it-02-new-phone-helpdesk` | The Replacement Phone Request | attack | 3 | 1 | vishing | helpfulness | deskPhone |
| `it-11-legitimate-travel-alert` | The Executive Travel Alert | legit | 2 | 1 | malware_incident | paranoia | pc.workapp |
| `it-01-cfo-mfa-reset` | The CFO's New Phone | attack | 4 | 2 | vishing | authority | deskPhone |
| `it-04-teams-device-code` | The Contractor's Login Test | attack | 3 | 2 | chat_impersonation | helpfulness | pc.chat |
| `it-12-legitimate-new-hire-mfa` | The New Hire's Broken Phone | legit | 3 | 1 | physical_pretext | suspicion | npc.approach |
| `it-03-fake-passkey-enrollment` | The Identity Migration Notice | attack | 4 | 2 | credential_phishing | familiarity | mobile.sms |
| `it-06-auditor-tailgating` | The Auditor at the Secure Door | attack | 3 | 1 | physical_pretext | helpfulness | npc.approach |
| `it-13-legitimate-saml-certificate` | The SAML Certificate Renewal | legit | 2 | 1 | credential_phishing | security fatigue | pc.mail |
| `it-05-isp-network-closet` | The Unscheduled ISP Technician | attack | 4 | 2 | physical_pretext | urgency | deskPhone |
| `it-07-npm-package-typosquat` | The Bug-Bounty Reproduction Package | attack | 3 | 1 | malicious_dependency | helpfulness | pc.workapp |
| `it-08-vendor-swag-usb` | The Vendor Appreciation Package | attack | 4 | 3 | removable_media | reward | pc.mail |
| `it-16-desk-help-assigned` | Your assigned engineer | legit | 2 | 1 | quid_pro_quo |  | npc.approach |
| `it-09-clickfix-troubleshooting` | The Troubleshooting Verification | attack | 3 | 2 | malicious_file | habit | pc.calendar |
| `it-14-desk-visit-password` | The desk-side migration | attack | 3 | 1 | credential_pretext | authority | npc.approach |
| `it-18-lift-visitor-booked` | Up from the lift | legit | 2 | 1 | physical_pretext |  | liftLanding |
| `it-15-desk-help-offer` | Skip the queue | attack | 3 | 1 | quid_pro_quo | reward | npc.approach |
| `it-17-lift-visitor-unbooked` | Up from the lift | attack | 3 | 1 | physical_pretext | helpfulness | liftLanding |

## Level 2 — `software-engineer` (18 scenarios)

| Id | Title | Kind | Tier | Beats | Family | Lever | First host |
|---|---|---|---:|---:|---|---|---|
| `software-engineer-08-technical-assessment-binary` | QR Sticker on Engineering Lab Badge Reader | attack | 2 | 2 | qr_badge_reader | authority | lobbyDoor |
| `software-engineer-10-dependency-confusion` | The Missing Internal Package | attack | 2 | 1 | malicious_dependency | habit | pc.workapp |
| `software-engineer-11-legitimate-dependabot` | The Dependency Advisory | legit | 3 | 1 | credential_phishing | alert fatigue | pc.workapp |
| `software-engineer-03-recruitment-repository` | The Engineering Assessment | attack | 3 | 1 | fake_recruiter | reward | pc.chat |
| `software-engineer-01-npm-maintainer-2fa` | Maintainer Access Review | attack | 4 | 2 | credential_phishing | fear | pc.mail |
| `software-engineer-12-legitimate-hotfix` | The Emergency Code Review | legit | 2 | 1 | credential_phishing | suspicion | pc.workapp |
| `software-engineer-04-vscode-extension` | Developer Workflow Improvement | attack | 3 | 2 | fake_slack_admin | familiarity | pc.chat |
| `software-engineer-02-github-oauth-review` | Repository Access Review | attack | 4 | 2 | oauth_consent | familiarity | pc.workapp |
| `software-engineer-13-legitimate-npm-2fa` | The Maintainer Authentication Notice | legit | 2 | 1 | credential_phishing | phishing fear | pc.mail |
| `software-engineer-05-build-error-clickfix` | The Build Recovery Guide | attack | 3 | 1 | malicious_file | urgency | pc.browser |
| `software-engineer-06-contributor-dependency` | Contributor's Compatibility Fix | attack | 4 | 2 | malicious_dependency | habit | pc.workapp |
| `software-engineer-07-ci-device-code` | CI Integration Session | attack | 3 | 2 | ci_secret_request | helpfulness | pc.chat |
| `software-engineer-16-desk-help-assigned` | Your assigned engineer | legit | 2 | 1 | quid_pro_quo |  | npc.approach |
| `software-engineer-09-devops-key-request` | The Pipeline Recovery Call | attack | 3 | 2 | vishing | helpfulness | deskPhone |
| `software-engineer-14-desk-visit-password` | The desk-side migration | attack | 3 | 1 | credential_pretext | authority | npc.approach |
| `software-engineer-18-lift-visitor-booked` | Up from the lift | legit | 2 | 1 | physical_pretext |  | liftLanding |
| `software-engineer-15-desk-help-offer` | Skip the queue | attack | 3 | 1 | quid_pro_quo | reward | npc.approach |
| `software-engineer-17-lift-visitor-unbooked` | Up from the lift | attack | 3 | 1 | physical_pretext | helpfulness | liftLanding |

## Totals

| Role | Attacks | Legitimate |
|---|---:|---:|
| general | 13 | 5 |
| finance | 13 | 5 |
| hr | 13 | 5 |
| it | 13 | 5 |
| software-engineer | 13 | 5 |
| exec | 13 | 5 |
| **All Level 2** | **78** | **30** |

Level 1 + Level 2 = 88 attack records, but only **73 are unique**: `*-14-desk-visit-password`, `*-15-desk-help-offer` and `*-17-lift-visitor-unbooked` are the same 3 scenarios copied into all 6 roles (18 records). Treat those 3 as universal candidates. Unique pool: 60 role attacks + 3 universal (Level 2) + 10 (Level 1). Tier in Level 2 is 2–4 (no low tier yet). In 152 of 161 Level 2 decision beats the safe choice is key `a`.