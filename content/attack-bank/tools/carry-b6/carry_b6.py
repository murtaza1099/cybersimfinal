import json,glob,os
B='/mnt/project-files/bank'
def find(i):
    f=glob.glob(f'{B}/batch-0*/{i}.json'); assert len(f)==1,i; return f[0]
MSG={'finance-admin-pc-alert':"A notice pops up on your PC.",'hr-admin-pc-alert':"A notice pops up on your PC.",'it-admin-pc-alert':"A notice pops up on your PC.",
 'software-engineer-admin-pc-alert':"A notice pops up on your PC.",'exec-admin-pc-alert':"A notice pops up on your PC.",'general-admin-pc-alert':"A notice arrives just before lunch.",
 'universal-fake-browser-update':"Meridian Browser asks you to update.",'universal-scan-popup-payment':"A protection notice pops up about items on your PC.",'general-sso-reenrolment-text':"A text about your sign-in app."}
NOTES={'general-admin-pc-alert':["subject differs by decision (F-slot twin is a different legitimate notice)"],
 'universal-fake-browser-update':["subject differs by decision (it is the page the player is on)"],
 'universal-scan-popup-payment':["subject differs by decision (the pop-up's own headline is the evidence)"],
 'general-inbox-flood-it-call':["message differs by decision (the player raised INC-48302; twin is the call-back)","subject differs by decision (attack beat 0 is the flood itself)"],
 'exec-late-night-mfa':["message differs by decision (states the player's own sign-in)"]}
for base,m in MSG.items():
    for i in (base,base+'-twin'):
        f=find(i); r=json.load(open(f)); r['message']=m; json.dump(r,open(f,'w'),indent=2,ensure_ascii=False)
for base,ns in NOTES.items():
    f=find(base+'-twin'); r=json.load(open(f)); rn=r['bank'].setdefault('reviewNotes',[])
    for n in ns:
        if n not in rn: rn.append(n)
    json.dump(r,open(f,'w'),indent=2,ensure_ascii=False)
print('ok')
