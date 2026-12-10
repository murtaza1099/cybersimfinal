import json,re,sys,glob,jsonschema
sys.path.insert(0,'/tmp/b1')
from common import ALLOC
S=json.load(open('/mnt/project-files/05-attack-bank.schema.json'))
V=jsonschema.Draft202012Validator(S)
VOCAB=set("""mail.report mail.delete mail.junk mail.block mail.link.click mail.attachment.open mail.attachment.save mail.content.enable mail.reply.send mail.forward.send mail.consent.accept
chat.reply.send chat.report chat.block chat.link.click chat.file.open chat.call.accept assist.allow assist.decline
browser.submit browser.consent.accept browser.consent.cancel browser.download.run browser.download.discard browser.tab.close browser.bookmark.open browser.page.action browser.report run.execute run.cancel
files.open files.report files.delete files.eject calendar.accept calendar.tentative calendar.decline calendar.join calendar.report work.action
phone.dial phone.hangup phone.transfer phone.callback phone.ignore sms.link.tap sms.reply.send sms.report sms.block mfa.approve mfa.deny qr.open qr.cancel
world.door.hold world.door.close world.walk.reception world.visitlog.check world.walk.away world.takeTo.it world.hand.over world.plug.in world.parcel.sign world.parcel.open world.parcel.carryIt world.parcel.leaveReception""".split())
TOK=set("now.date now.fiscal_quarter now.local_time now.weekday org.chat_app org.domain org.email_suite org.lookalike_domain org.name org.office_city player.department player.display_name player.first_name player.role vendor.primary.contact vendor.primary.name".split())
for s in "manager ceo cfo hr_partner it_service_desk finance_approver".split():
    for f in "full_name first_name email_local phone".split(): TOK.add(f"people.{s}.{f}")
NEUTRAL=set('mail.open mail.headers mail.sender mail.link.hover mail.attachment.preview chat.profile browser.padlock browser.link.hover files.properties calendar.open work.open phone.answer phone.hold phone.resume phone.mute phone.directory phone.calllog phone.voicemail.play world.inspect browser.bookmark.open world.visitlog.check'.split())
OFFICIAL={"0100","0101","0102","0110","0122","0131","0141"}
REND={"org.name":"Harborline","org.domain":"harborline.example","org.lookalike_domain":"harb0rline.example","player.first_name":"Alex",
 "people.manager.full_name":"Sam Carter","people.manager.first_name":"Sam","people.hr_partner.first_name":"Nadia","now.fiscal_quarter":"Q3 FY27"}
def rend(t): return re.sub(r"\{\{([a-z_.]+)\}\}",lambda m:REND.get(m.group(1),"xxxxxxxx"),t)
SPOIL=re.compile(r"\bURGENT\b|suspicious|phishing|scam|threat|dear customer|\bfake\b|malicious|attacker|malware",re.I)
def strs(o):
    if isinstance(o,str): yield o
    elif isinstance(o,dict):
        for v in o.values(): yield from strs(v)
    elif isinstance(o,list):
        for v in o: yield from strs(v)
recs={}
for f in sorted(glob.glob(sys.argv[1]+'/*.json')): r=json.load(open(f)); recs[r['id']]=r
E=[];W=[];safekeys=[];BOT={};BEATS={True:0,False:0};POS=[]
for id,r in recs.items():
    e=lambda m:E.append(f"{id}: {m}")
    for err in V.iter_errors(r): e("schema "+err.message[:120]+" @ "+"/".join(map(str,err.path)))
    b=r['bank']
    if len(b['references'])<2 or not any(x['primary'] for x in b['references']): e("refs")
    if r['isAttack']:
        if b['twinId'] not in recs: e("twin missing")
        t=[b[k] for k in ('onWrong','onRight','onWrongFallback','onRightFallback')]
        if None in t or len(set(t))<4: e("callbacks "+str(t))
    pre=[r.get('setting',''),r.get('message','')]
    for i,bt in enumerate(r['beats']):
        keys=[c['key'] for c in bt['choices']]; safe=[c['key'] for c in bt['choices'] if c['grade']=='safe']
        if len(safe)!=1: e(f"beat{i} safe count {safe}")
        if r['isAttack'] and safe: safekeys.append(safe[0])
        ids={a['id']:a for a in bt['actions']}
        bound={a['choiceKey'] for a in bt['actions']}
        for k in keys:
            if k not in bound: e(f"beat{i} key {k} unbound")
        for a in bt['actions']:
            if a['control'] not in VOCAB: e(f"beat{i} control {a['control']}")
            if a['choiceKey'] not in keys: e(f"beat{i} action {a['id']} key not a choice")
            if len(rend(a['label']))>90: e("label long")
        for a in bt['actions']:
            if a['control'] in NEUTRAL or (a['control']=='phone.dial' and re.fullmatch(r'5550(1[0-4]\d)',a['arg'] or '')):
                e(f"beat{i} neutral control bound: {a['control']} {a['arg']}")
            BOT.setdefault((a['control'],a['arg'] if a['control']=='phone.dial' else ''),[]).append((r['isAttack'],a['choiceKey'] in safe))
        if safe:
            BEATS[r['isAttack']]+=1
            ctr={(a['control'],a['arg']) for a in bt['actions'] if a['choiceKey']==safe[0]}
            if len(ctr)<2: e(f"beat{i} safe path {ctr}")
            if len({c for c,_ in ctr})<2: W.append(f"{id} beat{i}: safe path uses one control with two args {ctr}")
            L={k:max([len(rend(a['label'])) for a in bt['actions'] if a['choiceKey']==k]+[0]) for k in keys}
            if L[safe[0]]>max(v for k,v in L.items() if k!=safe[0]): e(f"beat{i} safe label longest {L}")
            C={c['key']:len(rend(c['text'])) for c in bt['choices']}
            if C[safe[0]]>max(v for k,v in C.items() if k!=safe[0]): e(f"beat{i} safe choice text longest {C}")
        dl=bt.get('dialogue')
        if dl:
            for n in dl['nodes']:
                pre.append(n['text'])
                reps=[]
                for rp in n['replies']:
                    pre.append(rp['text']); reps.append(len(rp['text']))
                    if len(rp['text'])>90: e("reply long")
                    if 'action' in rp and rp['action'] not in ids: e(f"dialogue action {rp['action']} missing")
                    if 'next' in rp and rp['next'] not in {x['id'] for x in dl['nodes']}: e("dialogue next missing")
                if r['isAttack']:
                    for pi,rp in enumerate(n['replies']):
                        if rp.get('action') in ids and ids[rp['action']]['choiceKey'] in safe: POS.append((id,n['id'],pi+1,len(n['replies'])))
                safe_rep=[len(rp['text']) for rp in n['replies'] if rp.get('action') and ids[rp['action']]['choiceKey'] in safe]
                if safe_rep and len(reps)>1 and max(safe_rep)==max(reps) and reps.count(max(reps))==1: W.append(f"{id} node {n['id']}: safe reply longest {reps}")
        for k in ('notification','artifact','npc','supportingData','page','files','records','contacts'):
            pre.extend(strs(bt.get(k)))
        for a in bt['actions']: pre.append(a['label']); pre.extend(a['lines'])
    for t in pre:
        m=SPOIL.search(t)
        if m: e(f"spoiler '{m.group(0)}' in: {t[:70]}")
    for t in strs({k:v for k,v in r.items() if k!='bank'}):
        for tok in re.findall(r"\{\{([^}]*)\}\}",t):
            if tok not in TOK: e(f"token {tok}")
        for ph in re.findall(r"555-?01(\d\d)",t):
            n="01"+ph
            if int(ph)<50 and n not in OFFICIAL: e(f"phone 555-{n} not an official line")
            if int(ph)>=50 and not r['isAttack']: e(f"attacker phone in twin {n}")
        for d in re.findall(r"(?:https?://|@)([a-z0-9.\-{}_]+)",t):
            if not re.search(r"(\{\{org\.(lookalike_)?domain\}\}|example\.(com|org|net)|\.test|\.invalid)$",d): e(f"domain {d}")
        for d in re.findall(r"\b[a-z0-9\-]+\.(?:com|net|org|io)\b",t):
            if not d.startswith("example.") and not re.search(r"example\.(com|net|org)",t): pass
    if r['isAttack'] and not b.get('spoofedCallerId'):
        for bt in r['beats']:
            m=re.fullmatch(r"555-01(\d\d)",bt['artifact'].get('senderPhoneOrHandle','') or '555-0199')
            if m and int(m.group(1))<50: e("attack sender shows an official number without spoofedCallerId")
    w=len(rend(r['debrief']).split())
    if w>=60: e(f"debrief {w} words")
from collections import Counter
print("records",len(recs),"| errors",len(E));print("\n".join(E));print("warnings:\n"+"\n".join(W))
print("safe keys (attack beats):",safekeys,Counter(safekeys))

print("evidence-blind bots (one control, always): safe beats in attacks / twins")
worst=0
for k,v in sorted(BOT.items(),key=lambda kv:-sum(x[1] for x in kv[1])):
    a=sum(1 for isA,sf in v if isA and sf); t=sum(1 for isA,sf in v if not isA and sf)
    if a+t: print(f"  {k[0]} {k[1]}: {a}/{BEATS[True]} attacks, {t}/{BEATS[False]} twins")
    if a>BEATS[True]/2 and t>BEATS[False]/2: print("  ERROR: bot passes both")
last=sum(1 for p in POS if p[2]==p[3]); print(f"safe reply position in attack nodes: {[p[2] for p in POS]} (last in {last} of {len(POS)})")

print("shared safe acts, attack vs its twin (an evidence-blind replay of the attack's safe path):")
shared=0
for id,r in recs.items():
    if not r['isAttack'] or r['bank']['twinId'] not in recs: continue
    def sp(x):
        out=set()
        for bt in x['beats']:
            k=[c['key'] for c in bt['choices'] if c['grade']=='safe']
            out|={(a['control'],a['arg']) for a in bt['actions'] if k and a['choiceKey']==k[0]}
        return out
    tw=recs[r['bank']['twinId']]
    common=sp(r)&sp(tw)
    if common:
        shared+=1; print(f"  {id}: {sorted(common)}")
print(f"  pairs with shared safe acts: {shared} of {sum(1 for r in recs.values() if r['isAttack'])}")
