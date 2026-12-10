import json,os,sys
sys.path.insert(0,'/tmp/b1'); sys.path.insert(0,'/tmp/b4'); sys.path.insert(0,'/tmp/b5'); sys.path.insert(0,'/tmp/b6')
import g6a,g6b
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
A2A={'a':'b','b':'c','c':'a'}; C2B={'a':'a','b':'c','c':'b'}
REKEY={'finance-procurement-chat':[(0,C2B)],'hr-overnight-deposit':[(0,A2A)],'hr-tax-batch-login':[(0,A2A)]}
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
SPOOF={'it-isp-network-closet'}
STATUS=os.environ.get('STATUS','approved')
for r in g6a.L+g6b.L:
    r['bank']['status']=STATUS
    for (bi,m) in REKEY.get(r['id'],[]): rekey(r,m,bi)
    prune(r)
    if r['id'] in SPOOF: r['bank']['spoofedCallerId']=True
    json.dump(r,open(f"{out}/{r['id']}.json","w"),indent=2,ensure_ascii=False)
print(len(g6a.L+g6b.L))
