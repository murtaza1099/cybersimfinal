"""Batch 5 review carry-overs on approved batches 1-3 (idempotent JSON post-pass).
Usage: python3 carry_b5.py /mnt/project-files/bank"""
import json,sys
root=sys.argv[1]
def upd(b,i,fn):
    p=f"{root}/batch-{b}/{i}.json"; r=json.load(open(p)); fn(r); json.dump(r,open(p,"w"),indent=2,ensure_ascii=False)
def note(r,t):
    n=r['bank'].setdefault('reviewNotes',[])
    if t not in n: n.append(t)
# mirror notifications (number moves to the sender details)
for s in ("","-twin"):
    def f(r):
        r['beats'][0]['notification']="{{org.name}} IT — Text about your sign-in app"
        note(r,"Batch 5 carry-over: notification mirrored; the sender number is in the message details.")
    upd("01","general-sso-reenrolment-text"+s,f)
    def g(r):
        r['beats'][0]['notification']="Incoming call: Kai Morgan (new hire)"
        note(r,"Batch 5 carry-over: notification mirrored; the number is in the caller details.")
    upd("02","hr-new-hire-equipment-address"+s,g)
# allowlist by design
for b,i,why in [("03","software-engineer-recruiter-test-text-twin","accepted in batch 3 review"),
                ("01","general-admin-pc-alert-twin","F-slot twin is a different legitimate notice"),
                ("01","general-inbox-flood-it-call-twin","the pair's first event differs by design")]:
    upd(b,i,lambda r,why=why: note(r,f"notification differs by decision ({why})"))
print("done")
# batch 5 re-check: mirror the last two batch 1 notifications
for i,t in [("universal-fake-browser-update","Meridian Browser — Update needed to continue"),
            ("universal-scan-popup-payment","{{org.name}} Endpoint Protection — Scan complete: items found")]:
    for s in ("","-twin"):
        def h(r,t=t):
            r['beats'][0]['notification']=t
            note(r,"Batch 5 re-check: notification mirrored between attack and twin.")
        upd("01",i+s,h)
print("done 2")
