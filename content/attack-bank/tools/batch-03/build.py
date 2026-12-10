import json,os,sys
sys.path.insert(0,'/tmp/b1'); sys.path.insert(0,'/tmp/b3')
import it,swe
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
REKEY={'it-repro-admin-script':{'a':'b','b':'c','c':'a'},'it-mfa-push-it-text':{'a':'a','b':'c','c':'b'},
 'it-admin-pc-alert':{'a':'a','b':'c','c':'b'},'software-engineer-registry-maintainer-2fa':{'a':'b','b':'c','c':'a'},
 'software-engineer-take-home-repo':{'a':'a','b':'c','c':'b'},'software-engineer-devops-key-call':{'a':'a','b':'c','c':'b'}}
def rekey(r,m):
    b=r['beats'][0]
    for c in b['choices']: c['key']=m[c['key']]
    for a in b['actions']: a['choiceKey']=m[a['choiceKey']]
    b['choices'].sort(key=lambda c:c['key'])
SPOOF={'it-mfa-push-it-text','it-cfo-mfa-reset-call','software-engineer-devops-key-call'}
for r in it.L+swe.L:
    r['bank']['status']='approved'
    if r['id'] in REKEY: rekey(r,REKEY[r['id']])
    if r['id'] in SPOOF: r['bank']['spoofedCallerId']=True
    json.dump(r,open(f"{out}/{r['id']}.json","w"),indent=2,ensure_ascii=False)
print(len(it.L+swe.L))
