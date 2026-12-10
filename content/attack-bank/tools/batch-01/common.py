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
