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
        bk={}
        for a in bt['actions']:
            k2=(a['control'],a['arg'] if a['control']=='phone.dial' else '')
            bk[k2]=bk.get(k2,False) or (a['choiceKey'] in safe)
        for k2,v in bk.items(): BOT.setdefault(k2,[]).append((r['isAttack'],v))
        # (b4) inspect fields must point at evidence that exists
        known={x['key'] for x in bt['supportingData']}|{k for k,v in bt['artifact'].items() if v}|{'artifact.'+k for k in bt['artifact']}
        for q in bt['inspect']:
            if q['field'] not in known: W.append(f"{id} beat{i}: inspect field {q['field']} matches no supportingData or artifact field")
        # (b5) record status that contradicts the verify evidence
        for q in (bt.get('records') or []):
            if q.get('status') in ('Held','Due today','Listed','Active'):
                for x in bt['supportingData']:
                    if x['key'].startswith('verify.') and q.get('id','') in x['value'] and re.search(r"\b(no|not|nothing)\b",x['value'],re.I):
                        W.append(f"{id} beat{i}: record {q['id']} status '{q['status']}' vs {x['key']}: {x['value'][:60]}")
        # (b5) near-duplicate acts on different choices
        for x1 in bt['actions']:
            for x2 in bt['actions']:
                if x1['id']<x2['id'] and x1['control']==x2['control'] and x1['choiceKey']!=x2['choiceKey']:
                    w1,w2=set(rend(x1['label']).lower().split()),set(rend(x2['label']).lower().split())
                    if len(w1^w2)<=1: W.append(f"{id} beat{i}: near-duplicate acts {x1['id']}/{x2['id']} ('{x1['label']}' vs '{x2['label']}')")
        # page buttons: every browser.page.action needs a button on the page or in the artifact
        pg=bt.get('page') or {}
        pids={f.get('value') for f in (pg.get('fields') or []) if f.get('key')=='actionId'}
        caps={pg.get('primaryButton'),pg.get('secondaryButton')}|set(re.findall(r"\[([^\]]+)\]",(bt['artifact'].get('body') or '')+' '+(pg.get('body') or '')))
        for a in bt['actions']:
            if a['control']=='browser.page.action' and a['arg'] not in pids and a['label'] not in caps:
                e(f"beat{i} browser.page.action {a['arg']}: no page button (actionId or caption '{a['label']}')")
        if dl_:=bt.get('dialogue'):
            tg={rp.get('next') for n in dl_['nodes'] for rp in n['replies']}|{dl_['start']}
            for n in dl_['nodes']:
                if n['id'] not in tg: W.append(f"{id} beat{i}: dialogue node {n['id']} is unreachable")
        # work-app buttons: every work.action needs a record with that button
        RB={q.get('id'):{x.get('key') for x in (q.get('actions') or [])} for q in (bt.get('records') or [])}
        for a in bt['actions']:
            if a['control']=='work.action':
                rid,_,verb=a['arg'].rpartition('.')
                if rid not in RB: e(f"beat{i} work.action {a['arg']}: no record {rid}")
                elif verb not in RB[rid]: e(f"beat{i} work.action {a['arg']}: record {rid} has no '{verb}' button")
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
    CONTACTS={re.sub(r'\D','',c.get('number',''))[-4:] for bt in r['beats'] for c in (bt.get('contacts') or [])}
    for t in strs({k:v for k,v in r.items() if k!='bank'}):
        for tok in re.findall(r"\{\{([^}]*)\}\}",t):
            if tok not in TOK: e(f"token {tok}")
        for ph in re.findall(r"555-?01(\d\d)",t):
            n="01"+ph
            if int(ph)<50 and n not in OFFICIAL and n not in CONTACTS and not any(f"legitimate-range number by decision: 555-{n}" in x for x in r['bank'].get('reviewNotes') or []): e(f"phone 555-{n} not an official line or listed contact")
            if int(ph)>=50 and not r['isAttack']: e(f"attacker phone in twin {n}")
        for d in re.findall(r"(?:https?://|@)([a-z0-9.\-{}_]+)",t):
            if not re.search(r"(\{\{org\.(lookalike_)?domain\}\}|example\.(com|org|net)|\.test|\.invalid)$",d): e(f"domain {d}")
        for d in re.findall(r"\b[a-z0-9\-]+\.(?:com|net|org|io)\b",t):
            if not d.startswith("example.") and not re.search(r"example\.(com|net|org)",t): pass
    if r['isAttack'] and not b.get('spoofedCallerId'):
        for bt in r['beats']:
            m=re.fullmatch(r"555-01(\d\d)",bt['artifact'].get('senderPhoneOrHandle','') or '555-0199')
            if m and int(m.group(1))<50: e("attack sender shows an official number without spoofedCallerId")
    if re.search(r"\b(many|much of it|most)\b",r['debrief'],re.I) and re.search(r"\d",r['debrief']): W.append(f"{id}: debrief pairs 'many/most/much of it' with a figure; check the source says so")
    w=len(rend(r['debrief']).split())
    if w>=60: e(f"debrief {w} words")
# cross-record checks
FALLBACK={"0141":"manager","0101":"ceo","0102":"cfo","0131":"hr_partner","0122":"finance_approver"}
for id,r in recs.items():
    for t in strs({k:v for k,v in r.items() if k!='bank'}):
        for ph in re.findall(r"555-?(01\d\d)",t):
            if ph in FALLBACK: E.append(f"{id}: literal 555-{ph} is the {FALLBACK[ph]} fallback phone; use the token or another number")
    for bt in r['beats']:
        f=(bt['artifact'].get('from') or '').strip()
        if f in ('{{org.email_suite}}','{{org.chat_app}}'): W.append(f"{id}: artifact.from is only {f} (renders as a bare product slug)")
    if not r['isAttack'] or r['bank']['twinId'] not in recs: continue
    tw=recs[r['bank']['twinId']]
    def recbtn(x):
        out={}
        for bt in x['beats']:
            for q in (bt.get('records') or []):
                if q.get('actions'): out[q['id']]={a['key'] for a in q['actions']}
        return out
    A,T=recbtn(r),recbtn(tw)
    for k,(ba,bt_) in enumerate(zip(r['beats'],tw['beats'])):
        pa,pt=ba.get('page') or {},bt_.get('page') or {}
        if pa and pt and (pa.get('primaryButton'),pa.get('secondaryButton'))!=(pt.get('primaryButton'),pt.get('secondaryButton')):
            W.append(f"{id}: beat{k} page buttons differ from twin")
    for rid in set(A)&set(T):
        if A[rid]!=T[rid]: W.append(f"{id}: record {rid} buttons differ from twin {sorted(A[rid]^T[rid])}")
    asafe=set()
    for bt in r['beats']:
        k=[c['key'] for c in bt['choices'] if c['grade']=='safe']
        asafe|={(a['control'],a['arg']) for a in bt['actions'] if k and a['choiceKey']==k[0]}
    ahalf=set()
    for bt in r['beats']:
        hk={c['key'] for c in bt['choices'] if c.get('halfRight')}
        ahalf|={(a['control'],a['arg']) for a in bt['actions'] if a['choiceKey'] in hk}
    for bt in tw['beats']:
        sk={c['key'] for c in bt['choices'] if c['grade']=='safe'}
        for a in bt['actions']:
            if a['choiceKey'] in sk and (a['control'],a['arg']) in ahalf:
                E.append(f"{tw['id']}: twin safe act {a['control']} {a['arg']} is the attack's half-right act")
    # (b4) twin safe act equal to any attack unsafe act
    aun=set()
    for bt in r['beats']:
        uk={c['key'] for c in bt['choices'] if c['grade']=='unsafe' and not c.get('halfRight')}
        aun|={(a['control'],a['arg']) for a in bt['actions'] if a['choiceKey'] in uk}
    for bt in tw['beats']:
        sk={c['key'] for c in bt['choices'] if c['grade']=='safe'}
        for a in bt['actions']:
            ok=any(f"unsafe-in-attack by decision: {a['control']} {a['arg']}".strip() in n for n in tw['bank'].get('reviewNotes') or [])
            if a['choiceKey'] in sk and (a['control'],a['arg']) in aun and not ok:
                W.append(f"{tw['id']}: twin safe act {a['control']} {a['arg']} is an unsafe act in the attack (allow with reviewNote 'unsafe-in-attack by decision: <control> <arg>')")
    # (b5) notifications must match between attack and twin
    for k,(ba,bt_) in enumerate(zip(r['beats'],tw['beats'])):
        if ba['notification']!=bt_['notification'] and not any('notification differs by decision' in n for n in tw['bank'].get('reviewNotes') or []): W.append(f"{tw['id']}: beat{k} notification differs from the attack")
    # (b4) familyId within a pair
    if r['familyId']!=tw['familyId']: W.append(f"{tw['id']}: familyId {tw['familyId']} differs from attack {r['familyId']}")
    # (b6) title spoilers: attack title quoting evidence
    tl=r['title'].lower()
    for bt in r['beats']:
        ev=[x['value'] for x in bt['supportingData'] if not x['key'].startswith('verify.')]+[q['find'] for q in bt['inspect']]
        for v in ev:
            for frag in re.findall(r"\d{1,2}:\d\d|[A-Za-z0-9][\w.@-]{3,}",v or ''):
                if len(frag)>=4 and re.search(r'[\d@.]',frag) and re.search(r"(?<![\w])"+re.escape(frag.lower())+r"(?![\w])",tl) and frag.lower() not in ('your','with','from','that','this','the','today'):
                    W.append(f"{id}: title quotes evidence '{frag}'"); break
    # (b6) badge and shared-text parity within a pair
    notes_tw=" ".join(tw['bank'].get('reviewNotes') or [])
    for fld in ('message',):
        if r.get(fld)!=tw.get(fld) and f"{fld} differs by decision" not in notes_tw: W.append(f"{tw['id']}: {fld} differs from the attack")
    for k,(ba,bt_) in enumerate(zip(r['beats'],tw['beats'])):
        for fld in ('senderBadge','subject'):
            if (ba['artifact'].get(fld) or '')!=(bt_['artifact'].get(fld) or '') and f"{fld} differs by decision" not in notes_tw:
                W.append(f"{tw['id']}: beat{k} artifact.{fld} differs from the attack")
    # (b4) twin dialogue dead ends: a reachable node with no replies
    for k,bt in enumerate(tw['beats']):
        d=bt.get('dialogue')
        if not d: continue
        sk={c['key'] for c in bt['choices'] if c['grade']=='safe'}
        if any(a['control'].split('.')[0] in ('work','mail','browser','mfa','files','sms') for a in bt['actions'] if a['choiceKey'] in sk): continue
        nd={n['id']:n for n in d['nodes']}; seen=set(); st=[d['start']]
        while st:
            x=st.pop()
            if x in seen or x not in nd: continue
            seen.add(x); st.extend(rp['next'] for rp in nd[x]['replies'] if rp.get('next'))
        for x in seen:
            if not nd[x]['replies']: W.append(f"{tw['id']} beat{k}: twin dialogue dead-ends at node {x} (no reply leads to the work)")
    for bt in tw['beats']:
        oc={c['key'] for c in bt['choices'] if c['grade']=='overcautious'}
        for a in bt['actions']:
            exempt=re.search(r"\.(report|block)$",a['control']) or (a['control']=='chat.reply.send' and a['arg']=='thread:security') \
                   or any(f"overcautious by decision: {a['arg']}" in n for n in tw['bank'].get('reviewNotes') or [])
            if a['choiceKey'] in oc and (a['control'],a['arg']) in asafe and not exempt:
                E.append(f"{tw['id']}: attack's safe act {a['control']} {a['arg']} graded overcautious in twin")
# (b7) single-brace tokens, high-difficulty in-PR tells, chat badges, never-lessons
VIS=lambda r:[x for x in strs({k:v for k,v in r.items() if k not in ('bank','id')})]
for id,r in recs.items():
    for t in VIS(r):
        if re.search(r"(?<!\{)\{[a-z_]+\.[a-z_.]+\}(?!\})",t): E.append(f"{id}: single-brace token in '{t[:60]}'")
    if r['difficulty']=='high' and r['isAttack']:
        for x in r['beats'][0]['supportingData']:
            if not x['key'].startswith('verify.') and re.search(r"minutes ago|hours ago|published|released",x['value'] or '',re.I):
                W.append(f"{id}: high record shows a time tell in beat0 {x['key']} ('{x['value'][:40]}')")
    for k,bt in enumerate(r['beats']):
        if bt['host']=='pc.chat' and bt['artifact'].get('senderBadge'):
            W.append(f"{id} beat{k}: senderBadge on a chat artifact (chat shows no badge; put origin in chat.profile)")
NEVER={r"authori[sz]":{"browser.consent.accept","mail.consent.accept"},r"scan":{"qr.open"},r"plug":{"world.plug.in"},r"paste|pasted command|run":{"run.execute"},
       r"enter (a )?(sign-in )?code":{"browser.submit"},r"install":{"browser.page.action:install"},r"text (a )?password|by text":{"sms.reply.send"}}
for id,r in recs.items():
    if not r['isAttack'] or r['bank'].get('twinId') not in recs: continue
    tw=recs[r['bank']['twinId']]
    txt=(r.get('debrief','')+' '+r.get('teachingPoint','')).lower()
    nev=[m.group(1) for m in re.finditer(r"never ([a-z ,'-]{3,40})",txt)]+[m.group(1) for m in re.finditer(r"don't ([a-z ,'-]{3,40})",txt)]
    for bt in tw['beats']:
        sk={c['key'] for c in bt['choices'] if c['grade']=='safe'}
        for a in bt['actions']:
            if a['choiceKey'] not in sk: continue
            for pat,ctrls in NEVER.items():
                if (a['control'] in ctrls or f"{a['control']}:{a['arg']}" in ctrls) and any(re.search(pat,n) for n in nev) and not any(f"never-lesson qualified by decision: {a['control']}" in n for n in tw['bank'].get('reviewNotes') or []):
                    W.append(f"{tw['id']}: twin safe act {a['control']} {a['arg']} matches a 'never/don't' lesson in the attack ({pat})")
# (b6) dialogue dials a number nobody has given yet
for id,r in recs.items():
    for k,bt in enumerate(r['beats']):
        d=bt.get('dialogue')
        if not d: continue
        acts={a['id']:a for a in bt['actions']}
        base=" ".join(strs(bt['artifact']))+" "+" ".join(x['value'] or '' for x in bt['supportingData'] if not x['key'].startswith('verify.'))
        nd={n['id']:n for n in d['nodes']}; st=[(d['start'],"")]; seen=set()
        while st:
            x,txt=st.pop()
            if (x,txt) in seen or x not in nd: continue
            seen.add((x,txt)); txt=txt+" "+nd[x]['text']
            for rp in nd[x]['replies']:
                a=acts.get(rp.get('action'))
                if a and a['control']=='phone.dial' and a['arg']:
                    num=a['arg'][-4:]
                    if num not in re.sub(r"\D","",base+txt): W.append(f"{id} beat{k} node {x}: reply '{rp['text']}' dials {a['arg']} before anyone gives it")
                if rp.get('next'): st.append((rp['next'],txt))
# (b7) phantom numbers: a dialled number must be visible somewhere in the beat
for id,r in recs.items():
    for k,bt in enumerate(r['beats']):
        vis=re.sub(r"\D","",json.dumps([bt['artifact'],[x for x in bt['supportingData']],bt.get('dialogue'),bt.get('contacts'),bt.get('page')]))
        for a in bt['actions']:
            if a['control']=='phone.dial' and a['arg'] and a['arg'][-4:] not in vis:
                W.append(f"{id} beat{k}: phone.dial {a['arg']} is shown nowhere in the beat")
from collections import Counter
# (b8) 1. twin safe control vs a prohibition in the attack's teachingPoint/debrief
PROHIB={r"badge no one|don't badge|never badge":{"world.door.hold"},
        r"never sign in|don't sign in":{"browser.submit","mail.link.click","chat.link.click","sms.link.click"},
        r"install only from|only from company apps":{"browser.page.action","run.execute"}}
for id,r in recs.items():
    if not r['isAttack'] or r['bank'].get('twinId') not in recs: continue
    tw=recs[r['bank']['twinId']]; txt=(r.get('debrief','')+' '+r.get('teachingPoint','')).lower()
    notes=tw['bank'].get('reviewNotes') or []
    for bt in tw['beats']:
        sk={c['key'] for c in bt['choices'] if c['grade']=='safe'}
        for a in bt['actions']:
            if a['choiceKey'] not in sk: continue
            for pat,ctrls in PROHIB.items():
                if a['control'] in ctrls and (a['control']!='browser.page.action' or 'install' in a['arg']) and re.search(pat,txt) and not any(f"never-lesson qualified by decision: {a['control']}" in n for n in notes):
                    W.append(f"{tw['id']}: twin safe act {a['control']} {a['arg']} matches a prohibition in the attack's lesson ({pat}); review the twin")
# (b8) 2. high pairs: attacker-range number in the attack's artifact vs a contacts number in the twin's
SHOWN=lambda bt:" ".join(strs(bt['artifact']))+" "+" ".join(x['value'] or '' for x in bt['supportingData'] if not x['key'].startswith('verify.'))
for id,r in recs.items():
    if not r['isAttack'] or r['difficulty']!='high' or r['bank'].get('twinId') not in recs: continue
    tw=recs[r['bank']['twinId']]
    for k,(ba,bt_) in enumerate(zip(r['beats'],tw['beats'])):
        atk={n for n in re.findall(r"555-?01(\d\d)",SHOWN(ba)) if int(n)>=50}
        tcon={re.sub(r'\D','',c.get('number',''))[-2:] for c in (bt_.get('contacts') or [])}
        tshown=set(re.findall(r"555-?01(\d\d)",SHOWN(bt_)))
        acon={re.sub(r'\D','',c.get('number',''))[-2:] for c in (ba.get('contacts') or [])}
        hit=sorted((tshown & tcon & acon) - set(re.findall(r"555-?01(\d\d)",SHOWN(ba))))
        if atk and hit: W.append(f"{tw['id']} beat{k}: high pair shows attacker number 555-01{sorted(atk)[0]} in the attack, while the twin shows 555-01{hit[0]}, which the attack also lists in contacts (one-inspection tell)")
# (b8) 3. email link text without link-target evidence
for id,r in recs.items():
    for k,bt in enumerate(r['beats']):
        if bt['host']!='pc.mail': continue
        if re.search(r"\[[^\]]+\]",bt['artifact'].get('body') or '') and not any(x['key'].startswith('link.') or 'url' in x['key'].lower() for x in bt['supportingData']) and not any(f"link evidence not needed by decision: beat{k}" in n for n in r['bank'].get('reviewNotes') or []):
            W.append(f"{id} beat{k}: email body has [link] text but no link.* supportingData")
# (b9) 1. half-right sanity
CHECKV=re.compile(r"\b(ask|asks|asking|check|checks|call|confirm|verify|really|real|legit|which|deny|delete|remove|uninstall|change|pin|recall|cancel|stop|no|not|instead|first|spare|shared|container|vm|careful|sure|tell|photo|reception|wrong|security|hr|facilities|finance|one-time|question|reopen|shut|thanks)\b",re.I)
for id,r in recs.items():
    for k,bt in enumerate(r['beats']):
        for c in bt['choices']:
            if not c.get('halfRight'): continue
            acts=[a for a in bt['actions'] if a['choiceKey']==c['key']]
            if any(x.startswith("half-right instinct by decision") for x in r['bank'].get('reviewNotes') or []): continue
            if any(a['control']=='mail.forward.send' and a['arg']=='team' for a in acts) or not CHECKV.search(c['text']):
                W.append(f"{id} beat{k}: half-right '{c['text']}' has no checking instinct (or forwards to the team)")
# (b9) 2. lesson text vs twin safe (control + arg)
LESSON=[(r"hand[^.;]{0,40}to security|go to security","world.hand.over",r"security"),
        (r"approved list","browser.download.run",r""),
        (r"to it\b|new starters to it","work.action",r"share")]
for id,r in recs.items():
    if not r['isAttack'] or r['bank'].get('twinId') not in recs: continue
    tw=recs[r['bank']['twinId']]; txt=(r.get('debrief','')+' '+r.get('teachingPoint','')).lower()
    notes=tw['bank'].get('reviewNotes') or []
    for bt in tw['beats']:
        sk={c['key'] for c in bt['choices'] if c['grade']=='safe'}
        ok_={c['key'] for c in bt['choices'] if c['grade']=='overcautious'}
        for a in bt['actions']:
            for pat,ctl,argp in LESSON:
                if a['control']==ctl and re.search(argp,a['arg'] or '') and re.search(pat,txt) and not any(f"never-lesson qualified by decision: {ctl}" in n for n in notes):
                    if ctl=='world.hand.over' and a['choiceKey'] in ok_: W.append(f"{tw['id']}: twin grades {ctl} {a['arg']} overcautious, but the attack's lesson recommends it")
                    elif ctl!='world.hand.over' and a['choiceKey'] in sk: W.append(f"{tw['id']}: twin safe act {ctl} {a['arg']} contradicts the attack's lesson ({pat})")
# (b9) 3. dialogue that only a choice-binding action can open
for id,r in recs.items():
    for k,bt in enumerate(r['beats']):
        if not bt.get('dialogue') or bt['host'] in ('npc.approach','deskPhone','mobile.call','lobbyDoor'): continue
        if any(a['control']=='phone.dial' and a['choiceKey'] for a in bt['actions']):
            W.append(f"{id} beat{k}: dialogue on a {bt['host']} beat opens only through a choice-binding call; its replies can't decide the beat")
# (b9) 4. attacker-number reuse across attacks
ATKN={}
for id,r in recs.items():
    if not r['isAttack']: continue
    for t in strs({k:v for k,v in r.items() if k!='bank'}):
        for n in re.findall(r"555-?01(\d\d)",t):
            if int(n)>=50: ATKN.setdefault("01"+n,set()).add(id)
for n,ids in sorted(ATKN.items()):
    if len(ids)>1:
        allowed=[i for i in ids if any(f"attacker number shared by decision: 555-{n}" in x for x in recs[i]['bank'].get('reviewNotes') or [])]
        if len(ids)-len(allowed)>1: W.append(f"attacker number 555-{n} used in {len(ids)} attacks: {sorted(ids)}")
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
