"""Post-build pass: work-app buttons (record.actions) shared by attack and twin, plus evidence records (P5 batch 2, X1)."""
import copy
BK=lambda i,t,u:{"app":"browser","table":"bookmarks","id":i,"title":t,"status":"Company","fields":[{"key":"url","value":u}]}
W=lambda table,i,title,status,fields=None:{"app":"work","table":table,"id":i,"title":title,"status":status,"fields":fields or []}
# record id -> (attack variant, twin variant); None = not present in that record
CATALOG={
 "new-payment":(W("payments","new-payment","New payment","Draft"),)*2,
 "card-8820":(W("cards","card-8820","Corporate card ending 8820","Active"),)*2,
 "rule-notice":(W("notices","rule-notice","New inbox rule notice","Unread"),)*2,
 "REQ-311":(W("candidates","REQ-311","Jordan Ellis · Design Lead","Applied",[{"key":"files","value":"None uploaded"}]),
            W("candidates","REQ-311","Jordan Ellis · Design Lead","Applied",[{"key":"files","value":"Portfolio requested"}])),
 "SUB-HRSUITE":(W("subscriptions","SUB-HRSUITE","HR Suite annual subscription","Renews 1 March",[{"key":"amount","value":"$1,249.99"}]),
                W("subscriptions","SUB-HRSUITE","HR Suite annual subscription","Renews today",[{"key":"amount","value":"$1,249.99"}])),
 "EXP-5531":(None,W("expenses","EXP-5531","HR Suite renewal","To log")),
 "CHG-1201":(None,W("changes","CHG-1201","Portfolio Viewer 2.5 for HR PCs","Deploying")),
 "INV-20417":(W("invoices","INV-20417","Harborstone Advisory invoice","Open",[{"key":"amount","value":"$12,840"}]),None),
}
TWIN_ONLY={"EXP-5520","EXP-5531","CHG-1201","PAY-7731"}
EXTRA={  # evidence records so every verify line can be reached: id -> (beat, attack rec, twin rec)
 "finance-cfo-voice-escrow":[(0,W("documents","deal-room","Deal room: acquisition closing","Open",[{"key":"latest upload","value":"No bank-change letter"}]),
                               W("documents","deal-room","Deal room: acquisition closing","Open",[{"key":"latest upload","value":"Escrow agent bank-change letter, 10:50"}]))],
 "hr-friday-deposit-change":[(0,)+(BK("it-tickets","IT tickets","https://support.{{org.domain}}/tickets"),)*2],
 "hr-renewal-callback-text":[(0,)+(BK("hrsuite-admin","HR Suite admin portal","https://hrsuite.example.com/admin"),)*2],
 "finance-card-fraud-text":[(0,W("expenses","exp-app","My expenses","Open",[{"key":"recent","value":"No purchase at Hall & Hearth Venues"}]),None)],
}
def _wa(r):
    for bi,b in enumerate(r['beats']):
        for a in b['actions']:
            if a['control']=='work.action':
                rid,verb=a['arg'].rsplit('.',1); yield bi,rid,verb,a['label']
def apply(recs):
    by={r['id']:r for r in recs}
    for r in recs:
        if not r['isAttack']: continue
        t=by[r['id']+'-twin']; pair=(r,t)
        btn={}; where={}
        for x in pair:
            for bi,rid,verb,label in _wa(x):
                btn.setdefault(rid,{}).setdefault(verb,label); where.setdefault(rid,bi)
        for rid,verbs in btn.items():
            for k,x in enumerate(pair):
                if rid in TWIN_ONLY and k==0: continue
                bi=where[rid]
                if bi>=len(x['beats']): continue
                b=x['beats'][bi]; b.setdefault('records',[]); b['records']=b['records'] or []
                rec=next((q for q in b['records'] if q['id']==rid),None)
                if rec is None:
                    v=CATALOG[rid][k]
                    if v is None: continue
                    rec=copy.deepcopy(v); b['records'].append(rec)
                rec['actions']=[{"key":vb,"value":lb} for vb,lb in verbs.items()]
        for bi,ra,rt in EXTRA.get(r['id'],[]):
            for x,v in ((r,ra),(t,rt)):
                if v is None: continue
                b=x['beats'][bi]; b['records']=(b.get('records') or [])+[copy.deepcopy(v)]
