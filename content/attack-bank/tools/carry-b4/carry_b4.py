"""Batch 4 review carry-overs on approved batches 1-3 (idempotent JSON post-pass).
Usage: python3 carry_b4.py /mnt/project-files/bank"""
import json,sys,os
root=sys.argv[1]
def load(b,i): p=f"{root}/batch-{b}/{i}.json"; return p,json.load(open(p))
def save(p,r): json.dump(r,open(p,"w"),indent=2,ensure_ascii=False)
ALLOW={
 "01":{"general-inbox-flood-it-call-twin":[("assist.allow","","adil's decision: the real desk session is the evidence-checked work")]},
 "02":{"finance-admin-pc-alert-twin":[("work.action","rule-stmt.keep","the twin's evidence makes the same act the right work")],
       "finance-cfo-voice-escrow-twin":[("work.action","PAY-7744.changeBeneficiary","the twin's evidence makes the same act the right work")],
       "hr-admin-pc-alert-twin":[("run.execute","PortfolioViewer-2.5.exe","the twin's evidence makes the same act the right work")],
       "hr-friday-deposit-change-twin":[("work.action","EMP-2214.updateBank","the twin's evidence makes the same act the right work")],
       "hr-new-hire-equipment-address-twin":[("work.action","ONB-552.updateAddress","the twin's evidence makes the same act the right work")]},
 "03":{"it-admin-pc-alert-twin":[("work.action","EDR-5531.allow","the twin's evidence makes the same act the right work")],
       "it-cfo-mfa-reset-call-twin":[("work.action","REQ-7040.issueTap","the twin's evidence makes the same act the right work")],
       "it-exec-mfa-reset-ticket-twin":[("work.action","REQ-7012.resetMfa","the twin's evidence makes the same act the right work")],
       "it-mfa-push-it-text-twin":[("mfa.approve","","the twin's evidence makes the same act the right work")],
       "software-engineer-admin-pc-alert-twin":[("work.action","token-ci-cache.keep","the twin's evidence makes the same act the right work")],
       "software-engineer-take-home-repo-twin":[("run.execute","npm install","the twin's evidence makes the same act the right work")]},
}
for b,recs in ALLOW.items():
    for rid,items in recs.items():
        p,r=load(b,rid); n=r['bank'].setdefault('reviewNotes',[])
        for c,a,why in items:
            tag=f"unsafe-in-attack by decision: {c} {a}".strip()
            if not any(tag in x for x in n): n.append(f"{tag} ({why})")
        save(p,r)
# sign-in alert twin: do the work from the account page, not the email link (rule 2)
ROW=lambda: {"app":"browser","table":"recent-sign-ins","id":"signin-0858","title":"This PC, {{org.office_city}}, 08:58","status":"Recent","fields":[{"key":"how","value":"Password + approval"}],"actions":[{"key":"confirm","value":"Confirm"}]}
for rid in ("universal-signin-alert-lookalike","universal-signin-alert-lookalike-twin"):
    p,r=load("01",rid); bt=r['beats'][0]
    if not any(q.get('id')=='signin-0858' for q in bt['records']): bt['records'].append(ROW())
    if rid.endswith('twin'):
        bt['actions']=[a for a in bt['actions'] if a['id']!='open-review']
        if not any(a['id']=='confirm-row' for a in bt['actions']):
            i=[a['id'] for a in bt['actions']].index('mine')
            bt['actions'].insert(i+1,{"id":"confirm-row","control":"work.action","arg":"signin-0858.confirm","choiceKey":"a","label":"Confirm","lines":[]})
        for c in bt['choices']:
            if c['key']=='a': c['text']="Open My account yourself and confirm it."
        r['explanation']="The alert comes from {{org.domain}} and the sign-in it describes is your own at 08:58 on this PC. Open My account from your bookmark and confirm it there."
        r['debrief']="Real: the alert came from {{org.domain}} and described your own 08:58 sign-in on this PC. Habit: confirm from your own account bookmark, not the alert's link, as you did. Reporting real alerts trains people to ignore them."
        n=r['bank'].setdefault('reviewNotes',[])
        t="Batch 4 carry-over (rule 2): the twin's work is done on the account page reached from the bookmark; the email link is unbound (neutral)."
        if t not in n: n.append(t)
    else:
        n=r['bank'].setdefault('reviewNotes',[])
        t="Batch 4 carry-over: a recent-sign-ins row (Confirm button) mirrors the twin; unbound (neutral) here."
        if t not in n: n.append(t)
    save(p,r)
print("done")
