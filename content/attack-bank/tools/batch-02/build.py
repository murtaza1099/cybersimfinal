import json,os,sys
sys.path.insert(0,'/tmp/b1'); sys.path.insert(0,'/tmp/b2')
import fin,hr,fix2
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
fix2.apply(fin.L+hr.L)
for r in fin.L+hr.L:
    r['bank']['status']='approved'
    if r['id'] in ('finance-cfo-voice-escrow','finance-card-fraud-text','hr-renewal-callback-text'): r['bank']['spoofedCallerId']=True
    json.dump(r,open(f"{out}/{r['id']}.json","w"),indent=2,ensure_ascii=False)
print(len(fin.L+hr.L))
