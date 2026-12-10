import json,os,sys
sys.path.insert(0,'/tmp/b1'); sys.path.insert(0,'/tmp/b4')
import exec as ex, univ
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
A2A={'a':'b','b':'c','c':'a'}; C2B={'a':'a','b':'c','c':'b'}
REKEY={'exec-crm-connector-consent':[(0,A2A)],'exec-candidate-portfolio':[(0,A2A)],'exec-late-night-mfa':[(0,C2B)],
 'exec-acquisition-escrow-call':[(0,A2A)],'universal-lift-visitor-unbooked':[(0,A2A)],'universal-desk-visit-password':[(0,C2B)],
 'universal-glass-door-tailgate':[(0,A2A)]}
def prune(r):
    for b in r['beats']:
        d=b.get('dialogue')
        if not d: continue
        while True:
            tg={rp.get('next') for n in d['nodes'] for rp in n['replies']}|{d['start']}
            keep=[n for n in d['nodes'] if n['id'] in tg]
            if len(keep)==len(d['nodes']): break
            d['nodes']=keep
def rekey(r,m,bi=0):
    b=r['beats'][bi]
    for c in b['choices']: c['key']=m[c['key']]
    for a in b['actions']: a['choiceKey']=m[a['choiceKey']]
    b['choices'].sort(key=lambda c:c['key'])
SPOOF={'exec-acquisition-escrow-call'}
STATUS=os.environ.get('STATUS','approved')
for r in ex.L+univ.L:
    r['bank']['status']=STATUS
    for (bi,m) in REKEY.get(r['id'],[]): rekey(r,m,bi)
    prune(r)
    if r['id'] in SPOOF: r['bank']['spoofedCallerId']=True
    json.dump(r,open(f"{out}/{r['id']}.json","w"),indent=2,ensure_ascii=False)
print(len(ex.L+univ.L))
