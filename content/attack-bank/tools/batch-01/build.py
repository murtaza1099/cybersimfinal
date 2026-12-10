import json,os,sys
sys.path.insert(0,'/tmp/b1')
import att1,att2,att3,twins,fix_b1_buttons
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
fix_b1_buttons.apply(att1.L+att2.L+att3.L+twins.L)
for r in att1.L+att2.L+att3.L+twins.L:
    r['bank']['status']='approved'
    if r['id']=='general-inbox-flood-it-call': r['bank']['spoofedCallerId']=True
    json.dump(r,open(f"{out}/{r['id']}.json","w"),indent=2,ensure_ascii=False)
print(len(att1.L+att2.L+att3.L+twins.L))
