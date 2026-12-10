"""Batch 1 work-app buttons (P5 batch 2 carry-over): every work.action gets a record with that button."""
import copy
W=lambda table,i,title,status,fields=None:{"app":"work","table":table,"id":i,"title":title,"status":status,"fields":fields or []}
CATALOG={"new-ticket":(W("tickets","new-ticket","New service desk ticket","Draft"),)*2,
         "INC-48302":(None,W("tickets","INC-48302","Mail flood in your mailbox","Open",[{"key":"assigned","value":"Service Desk queue"}]))}
TWIN_ONLY={"enrolment","PO-2291","INC-48302"}
def apply(recs):
    by={r['id']:r for r in recs}
    for r in recs:
        if not r['isAttack']: continue
        pair=(r,by[r['id']+'-twin'])
        btn={}
        for x in pair:
            for b in x['beats']:
                for a in b['actions']:
                    if a['control']=='work.action':
                        rid,verb=a['arg'].rsplit('.',1); btn.setdefault(rid,{}).setdefault(verb,a['label'])
        for rid,verbs in btn.items():
            for k,x in enumerate(pair):
                if rid in TWIN_ONLY and k==0: continue
                for b in x['beats']:
                    uses=any(a['control']=='work.action' and a['arg'].rsplit('.',1)[0]==rid for a in b['actions'])
                    if not uses and not (rid not in TWIN_ONLY and b is x['beats'][0]): continue
                    b['records']=b.get('records') or []
                    rec=next((q for q in b['records'] if q['id']==rid),None)
                    if rec is None:
                        v=CATALOG[rid][k]
                        if v is None: continue
                        rec=copy.deepcopy(v); b['records'].append(rec)
                    rec['actions']=[{"key":vb,"value":lb} for vb,lb in verbs.items()]
