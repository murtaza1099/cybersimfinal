import csv
ALLOC={r['id']:r for r in csv.DictReader(open('/mnt/project-files/plans/bank-allocation.csv'))}
MED={"pc.mail":("PC_EMAIL","Computer"),"pc.browser":("PC_BROWSER","Computer"),"pc.popup":("PC_POPUP","Computer"),
"pc.chat":("PC_CHAT","Computer"),"pc.files":("PC_FILES","Computer"),"usb":("USB","Usb"),"lobbyDoor":("DOOR_VISITOR","Door"),
"npc.approach":("NPC_DIALOGUE","Meeting"),"mobile.sms":("SMS","Phone"),"deskPhone":("PHONE_CALL","Phone"),"mobile.call":("MOBILE_CALL","Phone")}
TIER={"low":1,"medium":2,"high":4}
REF={
"tycoon":{"label":"Microsoft Threat Intelligence: Inside Tycoon2FA","url":"https://microsoft.com/en-us/security/blog/2026/03/04/inside-tycoon2fa-how-a-leading-aitm-phishing-kit-operated-at-scale","primary":True,"date":"2026-03-04"},
"elastic":{"label":"Elastic Security Labs: Tycoon 2FA detection engineering","url":"https://www.elastic.co/security-labs/tycoon-2fa-aitm-detection-engineering","primary":False,"date":"2026"},
"clickfix":{"label":"Microsoft Threat Intelligence: Think before you ClickFix","url":"https://www.microsoft.com/en-us/security/blog/2025/08/21/think-before-you-clickfix-analyzing-the-clickfix-social-engineering-technique","primary":True,"date":"2025-08-21"},
"cis":{"label":"CIS: ClickFix, an adaptive social engineering technique","url":"https://www.cisecurity.org/insights/blog/clickfix-an-adaptive-social-engineering-technique","primary":False,"date":"2025-10"},
"ftc_ts":{"label":"FTC: How to spot, avoid and report tech support scams","url":"https://consumer.ftc.gov/articles/how-spot-avoid-and-report-tech-support-scams","primary":True},
"ftc_ts25":{"label":"FTC consumer alert: Seemingly urgent security messages could lead to tech support scams","url":"https://consumer.ftc.gov/consumer-alerts/2025/04/seemingly-urgent-security-messages-could-lead-tech-support-scams","primary":True,"date":"2025-04"},
"tischer":{"label":"Tischer et al., Users really do plug in USB drives they find (IEEE S&P 2016)","url":"https://research.google/pubs/users-really-do-plug-in-usb-drives-they-find/","primary":True,"date":"2016-05"},
"elie":{"label":"Elie Bursztein: 48 percent of people do plug in USB drives found in parking lots","url":"https://elie.net/blog/security/concerns-about-usb-security-are-real-48-percent-of-people-do-plug-in-usb-drives-found-in-parking-lots","primary":False},
"srg":{"label":"FBI flash: Silent Ransom Group in-person data theft","url":"https://www.ic3.gov/CSA/2026/260526.pdf","primary":True,"date":"2026-05"},
"srg_bc":{"label":"BleepingComputer: FBI warns of Silent Ransom Group in-person data theft attacks","url":"https://www.bleepingcomputer.com/news/security/fbi-warns-of-silent-ransom-group-in-person-data-theft-attacks/","primary":False,"date":"2026-05"},
"asis_srg":{"label":"ASIS Security Management: FBI warns of in-person ransomware data theft (May 2026)","url":"https://www.asisonline.org/security-management-magazine/latest-news/today-in-security/2026/may/new-ransomware-scam/","primary":False,"date":"2026-05"},
"t1200":{"label":"MITRE ATT&CK T1200 Hardware Additions","url":"https://attack.mitre.org/techniques/T1200/","primary":True},
"ftc_gc":{"label":"FTC consumer alert: No, that's not your boss asking you to buy gift cards","url":"https://consumer.ftc.gov/consumer-alerts/2026/01/no-thats-not-your-boss-asking-you-buy-gift-cards","primary":True,"date":"2026-01"},
"ftc_checkout":{"label":"FTC consumer alert: In the check-out line buying gift cards? Read on to avoid a scam","url":"https://consumer.ftc.gov/consumer-alerts/2024/02/check-out-line-buying-gift-cards-read-avoid-scam","primary":True,"date":"2024-02"},
"sophos_q":{"label":"Sophos X-Ops: From QR to compromise, the growing quishing threat","url":"https://www.sophos.com/en-gb/blog/quishing","primary":True,"date":"2024-11"},
"fbi_ess":{"label":"FBI PSA I-042425: fake employee self-service portals","url":"https://www.ic3.gov/PSA/2025/PSA250424","primary":True,"date":"2025-04-24"},
"cisa_ss":{"label":"CISA AA23-320A: Scattered Spider (updated July 2025)","url":"https://www.cisa.gov/news-events/cybersecurity-advisories/aa23-320a","primary":True,"date":"2025-07"},
"asd_ss":{"label":"ASD/ACSC: Joint advisory released on recent activity of Scattered Spider threat actors","url":"https://www.cyber.gov.au/about-us/view-all-content/news/joint-advisory-released-recent-activity-scattered-spider-threat-actors","primary":True,"date":"2025-07-30"},
"storm1811":{"label":"Microsoft: Threat actors misusing Quick Assist (Storm-1811)","url":"https://microsoft.com/en-us/security/blog/2024/05/15/threat-actors-misusing-quick-assist-in-social-engineering-attacks-leading-to-ransomware","primary":True,"date":"2024-05-15"},
"sophos_mdr":{"label":"Sophos MDR: email bombing and Teams vishing campaigns","url":"https://www.sophos.com/en-us/blog/sophos-mdr-tracks-two-ransomware-campaigns-using-email-bombing-microsoft-teams-vishing","primary":True,"date":"2025-01"},
"g1046":{"label":"MITRE ATT&CK G1046 Storm-1811","url":"https://attack.mitre.org/groups/G1046","primary":True},
"t1621":{"label":"MITRE ATT&CK T1621 Multi-Factor Authentication Request Generation","url":"https://attack.mitre.org/techniques/T1621/","primary":True},
"t1091":{"label":"MITRE ATT&CK T1091 Replication Through Removable Media","url":"https://attack.mitre.org/techniques/T1091/","primary":True},
"uber":{"label":"Dark Reading: Uber breach began with MFA bombing of a contractor","url":"https://www.darkreading.com/cyberattacks-data-breaches/uber-breach-external-contractor-mfa-bombing-attack","primary":False,"date":"2022-09"},
"t1656":{"label":"MITRE ATT&CK T1656 Impersonation","url":"https://attack.mitre.org/techniques/T1656/","primary":True},
"nacha_bec":{"label":"Nacha: FBI IC3 finds almost $8.5 billion lost to business email compromise in three years","url":"https://www.nacha.org/news/fbis-ic3-finds-almost-85-billion-lost-business-email-compromise-last-three-years","primary":False,"date":"2025-04-24"},
"pp_bec":{"label":"Proofpoint: Email attacks drive record cybercrime losses in 2024","url":"https://www.proofpoint.com/us/blog/email-and-cloud-threats/email-attacks-drive-record-cybercrime-losses-2024","primary":False,"date":"2025-04"},
"eset_q":{"label":"ESET WeLiveSecurity: How QR code phishing can slip past corporate security measures","url":"https://www.welivesecurity.com/en/business-security/qr-code-phishing-slip-past-corporate-security-measures/","primary":False,"date":"2026"},
"ftc_texts":{"label":"FTC Data Spotlight: IYKYK, the top text scams of 2022 (bank impersonation first)","url":"https://www.ftc.gov/system/files/ftc_gov/pdf/texts-spotlight-final.pdf","primary":True,"date":"2023-06"},
"secmag_texts":{"label":"Security Magazine: Bank fraud warnings are the most common text scam","url":"https://www.securitymagazine.com/articles/99491-bank-fraud-warnings-are-the-most-common-text-scam","primary":False,"date":"2023-06"},
"ic3_genai":{"label":"FBI PSA I-120324: Criminals use generative AI to facilitate financial fraud","url":"https://www.ic3.gov/PSA/2024/PSA241203","primary":True,"date":"2024-12-03"},
"arup":{"label":"TechRadar: Deepfake CFO tricks employee into handing over $25m (Arup)","url":"https://techradar.com/pro/security/this-could-be-the-most-expensive-video-call-ever-deepfake-cfo-tricks-employee-into-handing-over-dollar25m-to-scammers","primary":False,"date":"2024-05"},
"t1564008":{"label":"MITRE ATT&CK T1564.008 Hide Artifacts: Email Hiding Rules","url":"https://attack.mitre.org/techniques/T1564/008","primary":True},
"huntress_bec":{"label":"Huntress: Thwarting financial fraud, shutting down hackers in Microsoft 365","url":"https://huntress.com/blog/thwarting-financial-fraud-shutting-down-hackers-in-microsoft-365","primary":False},
"ic3_payroll":{"label":"FBI PSA I-091818: Social engineering to obtain employee credentials for payroll diversion","url":"https://ic3.gov/PSA/2018/PSA180918","primary":True,"date":"2018-09-18"},
"sw_payroll":{"label":"SecurityWeek: FBI warns of cyber thieves targeting payroll accounts","url":"https://www.securityweek.com/fbi-alerts-warns-cyber-thieves-targeting-payroll-accounts","primary":False,"date":"2018-09"},
"ta4557":{"label":"Proofpoint: Security brief, TA4557 targets recruiters directly via email (More_Eggs)","url":"https://www.proofpoint.com/us/blog/threat-insight/security-brief-ta4557-targets-recruiters-directly-email","primary":True,"date":"2023-11"},
"cso_ta4557":{"label":"CSO Online: New malware is using direct emails to hunt the head hunters","url":"https://www.csoonline.com/article/1257289/new-malware-is-using-direct-emails-to-hunt-the-head-hunters.html","primary":False,"date":"2023-11"},
"t1204002":{"label":"MITRE ATT&CK T1204.002 User Execution: Malicious File","url":"https://attack.mitre.org/techniques/T1204/002/","primary":True},
"t1566004":{"label":"MITRE ATT&CK T1566.004 Phishing: Spearphishing Voice","url":"https://attack.mitre.org/techniques/T1566/004/","primary":True},
"secaff_srg":{"label":"Security Affairs: Silent Ransom Group targeting law firms, the FBI warns (callback phishing)","url":"https://securityaffairs.com/178239/uncategorized/silent-ransom-group-targeting-law-firms-the-fbi-warns.html","primary":False,"date":"2025-05-24"},
"ic3_dprk":{"label":"FBI PSA I-012325: North Korean IT workers conducting data extortion","url":"https://www.ic3.gov/PSA/2025/PSA250123","primary":True,"date":"2025-01-23"},
"doj_dprk":{"label":"US DOJ: Coordinated actions to combat North Korean remote IT worker schemes (laptop farms)","url":"https://justice.gov/opa/pr/justice-department-announces-coordinated-actions-combat-north-korean-remote-it-worker","primary":True,"date":"2025-06-30"},
"t1219":{"label":"MITRE ATT&CK T1219 Remote Access Tools","url":"https://attack.mitre.org/techniques/T1219/","primary":True},

}
def npc(name="",title="",look="",dialogue=None):
    return {"name":name,"jobTitle":title,"appearance":look,"dialogue":dialogue or [],"participants":[]}
def art(**k):
    a={"from":"","replyTo":"","subject":"","body":"","finePrint":"","attachment":"","senderPhoneOrHandle":"","senderBadge":"","transcript":[]}
    a.update(k); return a
def sd(*rows): return [{"key":k,"label":l,"value":v} for k,l,v in rows]
def insp(*rows): return [{"field":f,"find":x,"note":n} for f,x,n in rows]
def ch(key,text,outcome,grade,half=False,ends=True,reaction=""):
    return {"key":key,"text":text,"outcome":outcome,"grade":grade,"halfRight":half,"endsChain":ends,"reaction":reaction}
def act(id,control,arg,key,label,lines=None):
    return {"id":id,"control":control,"arg":arg,"choiceKey":key,"label":label,"lines":lines or []}
def beat(when,host,notification,artifact,choices,actions,supporting,inspect,npc_=None,dialogue=None,page=None,files=None,records=None,contacts=None,verify=None):
    m,t=MED[host]
    b={"when":when,"host":host,"medium":m,"trigger":t,"notification":notification,"artifact":artifact,"npc":npc_ or npc(),
       "supportingData":supporting,"inspect":inspect,"choices":choices,"actions":actions}
    if dialogue: b["dialogue"]=dialogue
    if page: b["page"]=page
    if files: b["files"]=files
    b["records"]=records or []; b["contacts"]=contacts or []; b["verify"]=verify or []
    return b
def record(id,isAttack,family,familyLabel,lever_phrase,leverLine,category,title,setting,message,explanation,teaching,goal,redflags,playout,debrief,recovery,beats,channels,mitre,refs,why,twin_of=None,notes=None):
    base=twin_of or id
    a=ALLOC[base]; diff=a['difficulty']
    r={"id":id,"familyId":family,"familyLabel":familyLabel,"isAttack":isAttack,"tier":TIER[diff],"difficulty":diff,
       "psychologyLever":lever_phrase,"leverTag":a['lever'] if isAttack else "none","leverLine":leverLine,"category":category,"title":title,
       "setting":setting,"message":message,"explanation":explanation,"teachingPoint":teaching,"attackerGoal":goal,"redFlags":redflags,
       "consequencePlayout":playout,"debrief":debrief,"recovery":recovery,"beats":beats}
    bank={"status":"review","scope":a['scope'] if a['scope']=="universal" else "role","difficulty":diff,"lever":a['lever'] if isAttack else "none",
          "family":a['family'],"channels":channels,"mitre":mitre,"references":[REF[x] for x in refs],"whyThisRole":why,
          "level1Slot":(a['level1Slot'] or None) if isAttack else None,
          "twinId":(id+"-twin") if isAttack else None,"twinOf":None if isAttack else base,
          "onWrong":a['onWrong'] if isAttack else None,"onRight":a['onRight'] if isAttack else None,
          "onWrongFallback":a['onWrongFallback'] if isAttack else None,"onRightFallback":a['onRightFallback'] if isAttack else None,
          "importedFrom":a['source'],"reviewNotes":notes or []}
    if bank["scope"]=="role": bank["roles"]=[a['scope']]
    r["bank"]=bank
    return r

# batch 2 P5 reference updates
REF.update({
"ftc_texts24":{"label":"FTC Data Spotlight: Top text scams of 2024 (fake fraud alerts)","url":"https://www.ftc.gov/system/files/ftc_gov/pdf/spotlight-top-text-scams.pdf","primary":True,"date":"2025-04"},
"t1566001":{"label":"MITRE ATT&CK T1566.001 Phishing: Spearphishing Attachment","url":"https://attack.mitre.org/techniques/T1566/001/","primary":True},
"cnn_arup":{"label":"CNN: Arup revealed as victim of $25 million deepfake scam","url":"https://edition.cnn.com/2024/05/16/tech/arup-deepfake-scam-loss-hong-kong-intl-hnk","primary":False,"date":"2024-05-16"},
"domaintools_fin6":{"label":"DomainTools: Skeleton Spider's trusted cloud malware delivery (FIN6, fake job seekers, More_eggs)","url":"https://dti.domaintools.com/research/skeleton-spider-trusted-cloud-malware-delivery","primary":True,"date":"2025-06-10"},
"fbi_srg_pin":{"label":"FBI PIN 20250523-001: Silent Ransom Group targeting law firms (callback phishing)","url":"https://ic3.gov/CSA/2025/250523.pdf","primary":True,"date":"2025-05-23"},
"doj_dprk":{"label":"US DOJ: Coordinated nationwide actions to combat North Korean remote IT worker schemes (29 laptop farms, 16 states)","url":"https://www.justice.gov/opa/pr/justice-department-announces-coordinated-nationwide-actions-combat-north-korean-remote","primary":True,"date":"2025-06-30"},
})

# batch 3 references
REF.update({
"hc3_helpdesk":{"label":"HHS HC3 Sector Alert: Social engineering attacks targeting IT help desks","url":"https://www.hhs.gov/sites/default/files/help-desk-social-engineering-sector-alert-tlpclear.pdf","primary":True,"date":"2024-04-03"},
"okta_xtenant":{"label":"Okta: Cross-tenant impersonation, prevention and detection (help desk MFA resets for admins)","url":"https://sec.okta.com/articles/2023/08/cross-tenant-impersonation-prevention-and-detection","primary":True,"date":"2023-08-31"},
"cisa_npm":{"label":"CISA: Widespread supply chain compromise impacting npm ecosystem","url":"https://www.cisa.gov/news-events/alerts/2025/09/23/widespread-supply-chain-compromise-impacting-npm-ecosystem","primary":True,"date":"2025-09-23"},
"bc_npm":{"label":"BleepingComputer: Hackers hijack npm packages with 2 billion weekly downloads in supply chain attack","url":"https://bleepingcomputer.com/news/security/hackers-hijack-npm-packages-with-2-billion-weekly-downloads-in-supply-chain-attack","primary":False,"date":"2025-09-08"},
"trend_ldap":{"label":"Trend Micro: Information stealer masquerades as LDAPNightmare (CVE-2024-49113) PoC exploit","url":"https://www.trendmicro.com/en_us/research/25/a/information-stealer-masquerades-as-ldapnightmare-poc-exploit.html","primary":True,"date":"2025-01"},
"t1059001":{"label":"MITRE ATT&CK T1059.001 Command and Scripting Interpreter: PowerShell","url":"https://attack.mitre.org/techniques/T1059/001/","primary":True},
"unit42_ci":{"label":"Unit 42: Two campaigns by North Korea bad actors target job hunters (Contagious Interview)","url":"https://unit42.paloaltonetworks.com/two-campaigns-by-north-korea-bad-actors-target-job-hunters/","primary":True,"date":"2023-11"},
"socket_ci":{"label":"Socket: North Korea's Contagious Interview campaign, 338 malicious npm packages","url":"https://socket.dev/blog/north-korea-contagious-interview-campaign-338-malicious-npm-packages","primary":False,"date":"2025"},
"bc_clickfake":{"label":"BleepingComputer: North Korean hackers adopt ClickFix attacks to target crypto firms (fake interviews)","url":"https://bleepingcomputer.com/news/security/north-korean-hackers-adopt-clickfix-attacks-to-target-crypto-firms","primary":False,"date":"2025-04"},
"cisa_nm":{"label":"CISA fact sheet: Implementing number matching in MFA applications (push bombing)","url":"https://www.cisa.gov/sites/default/files/publications/fact-sheet-implement-number-matching-in-mfa-applications-508c.pdf","primary":True,"date":"2022-10"},
"t1528":{"label":"MITRE ATT&CK T1528 Steal Application Access Token","url":"https://attack.mitre.org/techniques/T1528/","primary":True},
"t1552001":{"label":"MITRE ATT&CK T1552.001 Unsecured Credentials: Credentials In Files","url":"https://attack.mitre.org/techniques/T1552/001/","primary":True},
"thn_retool":{"label":"The Hacker News: Retool falls victim to SMS-based phishing attack (cloned IT voice)","url":"https://thehackernews.com/2023/09/retool-falls-victim-to-sms-based.html","primary":False,"date":"2023-09"},
})
REF.update({"t1566002":{"label":"MITRE ATT&CK T1566.002 Phishing: Spearphishing Link","url":"https://attack.mitre.org/techniques/T1566/002/","primary":True}})
# batch 3 P5 reference updates
REF.update({
"aikido_qix":{"label":"Aikido: We got lucky, the supply chain disaster that almost happened (npm 2FA-update phishing, Sept 2025)","url":"https://www.aikido.dev/blog/we-got-lucky-the-supply-chain-disaster-that-almost-happened","primary":True,"date":"2025-09"},
"retool":{"label":"Retool: When MFA isn't actually MFA (deepfaked colleague's voice)","url":"https://retool.com/blog/mfa-isnt-mfa","primary":True,"date":"2023-09"},
"ftc_texts24_jobs":{"label":"FTC Data Spotlight: Top text scams of 2024 (fake job offers)","url":"https://www.ftc.gov/system/files/ftc_gov/pdf/spotlight-top-text-scams.pdf","primary":True,"date":"2025-04"},
})
REF["socket_ci"]=dict(REF["socket_ci"],primary=True,date="2025-10")
