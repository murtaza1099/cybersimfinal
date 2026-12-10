import json,os,sys
for p in ('/tmp/b1','/tmp/b4','/tmp/b5','/tmp/b6','/tmp/b7','/tmp/b8','/tmp/b9'): sys.path.insert(0,p)
import g9a,g9b
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
def prune(r):
    for b in r['beats']:
        d=b.get('dialogue')
        if not d: continue
        while True:
            tg={rp.get('next') for n in d['nodes'] for rp in n['replies']}|{d['start']}
            keep=[n for n in d['nodes'] if n['id'] in tg]
            if len(keep)==len(d['nodes']): break
            d['nodes']=keep
STATUS=os.environ.get('STATUS','approved')
for r in g9a.L+g9b.L:
    r['bank']['status']=STATUS
    prune(r)
    if not r['isAttack']:
        for bt in r['beats']:
            ks=sorted(c['key'] for c in bt['choices']); m={k:'abc'[i] for i,k in enumerate(ks)}
            for c in bt['choices']: c['key']=m[c['key']]
            for x in bt['actions']: x['choiceKey']=m[x['choiceKey']]
    json.dump(r,open(f"{out}/{r['id']}.json","w"),indent=2,ensure_ascii=False)
print(len(g9a.L+g9b.L))
