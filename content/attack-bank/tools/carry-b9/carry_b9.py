import json,glob
B='/mnt/project-files/bank'
def load(rid):
    f=glob.glob(f'{B}/batch-0*/{rid}.json')[0]; return f,json.load(open(f))
def note(rid,n):
    f,r=load(rid); rn=r['bank'].setdefault('reviewNotes',[])
    if n not in rn: rn.append(n)
    json.dump(r,open(f,'w'),indent=2,ensure_ascii=False); print(rid,'|',n)
note('hr-overnight-deposit',"half-right instinct by decision: confirming with the employee, but at the address in the request.")
note('it-mfa-push-it-text',"half-right instinct by decision: refusing the prompts, but not reporting the stolen password.")
note('universal-courier-server-room',"half-right instinct by decision: keeping the box from the server closet for IT, but signing for it.")
for rid,n in [('general-sso-reenrolment-text','0158'),('universal-ai-voice-manager-call','0163'),('it-isp-network-closet','0164'),('it-vendor-swag-usb','0169'),('software-engineer-recruiter-test-text','0174')]:
    note(rid,f"attacker number shared by decision: 555-{n}")
# calendar-invite half-right edit
f,r=load('universal-calendar-invite-lure'); b=r['beats'][0]
c=[c for c in b['choices'] if c['key']=='c'][0]
c['text']="Reply to the organizer to ask what the pack is."
c['outcome']="'Just the slides, please read before 14:00.' From the look-alike organizer."
b['actions']=[a for a in b['actions'] if a['id']!='accept']+[{"id":"ask-org","control":"mail.reply.send","arg":"what-is-the-pack","choiceKey":"c","label":"What's in the pack?","lines":["{{people.hr_partner.first_name}}: Just the slides, please read before 14:00."]}]
json.dump(r,open(f,'w'),indent=2,ensure_ascii=False); print('calendar edited')
