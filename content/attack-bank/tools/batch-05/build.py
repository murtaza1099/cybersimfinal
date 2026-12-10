import json,os,sys
sys.path.insert(0,'/tmp/b1'); sys.path.insert(0,'/tmp/b4'); sys.path.insert(0,'/tmp/b5')
import univ5,fin5
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
A2A={'a':'b','b':'c','c':'a'}; C2B={'a':'a','b':'c','c':'b'}
REKEY={'universal-verify-human-page':[(0,A2A)],'universal-calendar-invite-lure':[(0,A2A)],'finance-vendor-bank-change-thread':[(0,A2A)],'finance-board-voicemail':[(0,A2A)],
 'universal-device-code-compliance':[(0,C2B)],'universal-bank-fraud-callback':[(0,C2B)],'universal-passkey-enrolment-vishing':[(1,C2B)],'finance-law-firm-settlement':[(0,C2B)]}
def rekey(r,m,bi=0):
    b=r['beats'][bi]
    for c in b['choices']: c['key']=m[c['key']]
    for a in b['actions']: a['choiceKey']=m[a['choiceKey']]
    b['choices'].sort(key=lambda c:c['key'])
def prune(r):
    for b in r['beats']:
        d=b.get('dialogue')
        if not d: continue
        while True:
            tg={rp.get('next') for n in d['nodes'] for rp in n['replies']}|{d['start']}
            keep=[n for n in d['nodes'] if n['id'] in tg]
            if len(keep)==len(d['nodes']): break
            d['nodes']=keep
SPOOF={'universal-passkey-enrolment-vishing'}
STATUS=os.environ.get('STATUS','approved')
for r in univ5.L+fin5.L:
    r['bank']['status']=STATUS
    for (bi,m) in REKEY.get(r['id'],[]): rekey(r,m,bi)
    prune(r)
    if r['id'] in SPOOF: r['bank']['spoofedCallerId']=True
    json.dump(r,open(f"{out}/{r['id']}.json","w"),indent=2,ensure_ascii=False)
print(len(univ5.L+fin5.L))
