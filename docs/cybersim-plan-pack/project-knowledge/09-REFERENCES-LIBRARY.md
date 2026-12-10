# References library (starting set, collected 9 Dec 2026)

Use these first. Every attack still needs ≥ 2 references with ≥ 1 primary. Before approving a batch, open each link
and confirm it supports the scenario (links found by search; a few may move). Add new sources here as you use them.

## Big picture (for framing, not as an attack's only source)

| Source | Primary? | Use for |
|---|---|---|
| [Verizon 2025 DBIR (news release)](https://www.verizon.com/about/news/feed/2025-data-breach-investigations-report-emea) | yes | Human element in ~60 % of breaches |
| [FBI IC3 2024 report — BEC losses (Nacha summary)](https://www.nacha.org/news/fbis-ic3-finds-almost-85-billion-lost-business-email-compromise-last-three-years) | summary of primary | BEC ≈ $2.77 bn in 2024 |

## By attack family

| Family | Sources (P = primary) | MITRE |
|---|---|---|
| Session-stealing (AiTM) phishing | [Microsoft: Inside Tycoon2FA](https://microsoft.com/en-us/security/blog/2026/03/04/inside-tycoon2fa-how-a-leading-aitm-phishing-kit-operated-at-scale) (P) · [Elastic Security Labs](https://www.elastic.co/security-labs/tycoon-2fa-aitm-detection-engineering) | T1566.002, T1557 |
| USB drop | [Tischer et al., IEEE S&P 2016](https://research.google/pubs/users-really-do-plug-in-usb-drives-they-find/) (P) · [author summary](https://elie.net/blog/security/concerns-about-usb-security-are-real-48-percent-of-people-do-plug-in-usb-drives-found-in-parking-lots) | T1091 |
| ClickFix / fake fix pages | [Microsoft Threat Intelligence, Aug 2025](https://www.microsoft.com/en-us/security/blog/2025/08/21/think-before-you-clickfix-analyzing-the-clickfix-social-engineering-technique) (P) · [CIS, Oct 2025](https://www.cisecurity.org/insights/blog/clickfix-an-adaptive-social-engineering-technique) | T1204 |
| Executive impersonation / BEC | [MITRE T1656 Impersonation](https://attack.mitre.org/techniques/T1656) (P) · [FBI IC3 2024 via Nacha](https://www.nacha.org/news/fbis-ic3-finds-almost-85-billion-lost-business-email-compromise-last-three-years) | T1656 |
| Supplier bank-detail change | [Proofpoint: invoice fraud](https://www.proofpoint.com/us/blog/threat-insight/bec-taxonomy-invoice-fraud) (P, vendor research) · [Proofpoint: supply-chain impersonation](https://www.proofpoint.com/us/blog/email-and-cloud-threats/impersonation-attacks-target-supply-chain) | T1656, T1534 |
| Deepfake video/voice approval | [Fortune on Arup case](https://fortune.com/europe/2024/05/17/arup-deepfake-fraud-scam-victim-hong-kong-25-million-cfo/) · [CFO Dive](https://www.cfodive.com/news/scammers-siphon-25m-from-engineering-firm-arup-via-ai-deepfake-cfo/716501/) — add a primary (police/regulator) before approval | T1656 |
| Payroll diversion | [FBI PSA I-091818](https://ic3.gov/PSA/2018/PSA180918) (P) · [SecurityWeek](https://www.securityweek.com/fbi-alerts-warns-cyber-thieves-targeting-payroll-accounts) | T1566, T1656 |
| Malicious CV / recruiter lures | [Proofpoint: TA4557 targets recruiters](https://www.proofpoint.com/us/blog/threat-insight/security-brief-ta4557-targets-recruiters-directly-email) (P) · [CSO Online](https://www.csoonline.com/article/3977803/fake-resumes-targeting-hr-managers-now-come-with-updated-backdoor.html) | T1566.002, T1204.002 |
| Fake employee self-service / benefits portal | [FBI PSA I-042425 (2025)](https://www.ic3.gov/PSA/2025/PSA250424) (P) | T1566.002 |
| Help-desk password/MFA reset impersonation | [CISA AA23-320A, updated Jul 2025](https://www.cisa.gov/news-events/cybersecurity-advisories/aa23-320a) (P) · [ASD/ACSC Scattered Spider](https://www.cyber.gov.au/about-us/view-all-content/alerts-and-advisories/scattered-spider) (P) | T1656 |
| Device-code phishing | [Microsoft: Storm-2372, Feb 2025](https://www.microsoft.com/en-us/security/blog/2025/02/13/storm-2372-conducts-device-code-phishing-campaign) (P) · [Microsoft: AI-enabled device-code campaign, Apr 2026](https://www.microsoft.com/en-us/security/blog/2026/04/06/ai-enabled-device-code-phishing-campaign/) (P) | T1528 |
| Fake boss gift-card request | [FTC alert, Jan 2026](https://consumer.ftc.gov/consumer-alerts/2026/01/no-thats-not-your-boss-asking-you-buy-gift-cards) (P) · [FTC business guidance](https://www.ftc.gov/node/88582) (P) | T1656 |
| MFA push bombing | [MITRE T1621](https://attack.mitre.org/techniques/T1621/) (P) · [Dark Reading on Uber 2022](https://www.darkreading.com/cyberattacks-data-breaches/uber-breach-external-contractor-mfa-bombing-attack) | T1621 |
| In-person "contractor"/IT visit | [FBI flash on Silent Ransom Group, 2026](https://www.ic3.gov/CSA/2026/260526.pdf) (P) · [BleepingComputer](https://www.bleepingcomputer.com/news/security/fbi-warns-of-silent-ransom-group-in-person-data-theft-attacks/amp/) | T1656 |
| Fake job interview / coding test | [MITRE G1052 Contagious Interview](https://attack.mitre.org/groups/G1052) (P) · [ESET DeceptiveDevelopment, Sep 2025](https://www.eset.com/us/about/newsroom/research/eset-research-deep-dive-deceptivedevelopment-virusbulletin/) (P) · [Unit 42](https://unit42.paloaltonetworks.com/two-campaigns-by-north-korea-bad-actors-target-job-hunters/) | T1566.003 |
| Callback phishing (fake renewal) | [FBI PIN on Luna Moth/SRG, May 2025](https://ic3.gov/CSA/2025/250523.pdf) (P) · [BleepingComputer](https://www.bleepingcomputer.com/news/security/fbi-warns-of-luna-moth-extortion-attacks-targeting-law-firms/amp/) | T1566 |
| QR-code phishing | [Sophos: quishing](https://www.sophos.com/en-us/blog/quishing) (P, vendor research) · [ESET H1 2026](https://www.welivesecurity.com/en/business-security/qr-code-phishing-slip-past-corporate-security-measures/) · [TechRadar on Microsoft Q1 2026](https://www.techradar.com/pro/security/qr-code-phishing-surges-146-percent-as-microsoft-detects-and-analyzes-8-3-billion-phishing-threats-in-q1-2026-attackers-are-changing-tactics-to-bypass-security) | T1566.001 |
| Email bombing + fake help desk on Teams + remote tool | [Microsoft on Storm-1811 / Quick Assist](https://microsoft.com/en-us/security/blog/2024/05/15/threat-actors-misusing-quick-assist-in-social-engineering-attacks-leading-to-ransomware) (P) · [Sophos MDR](https://www.sophos.com/en-us/blog/sophos-mdr-tracks-two-ransomware-campaigns-using-email-bombing-microsoft-teams-vishing) (P) · [MITRE G1046](https://attack.mitre.org/groups/G1046) | T1656, T1219 |

## Gaps to research before writing (no source yet)

Malicious/typosquatted package in a support task (supply-chain primary source) · "exec" requests all-staff salary/tax
data (W-2 style alert) · unexpected parcel with a device or QR activation card · tailgating (a general physical-security
primary source).
