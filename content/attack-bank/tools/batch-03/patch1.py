import sys; sys.path.insert(0,'/tmp/b1')
from sub import sub
def suball(f,pairs):
    s=open(f).read()
    for a,b,n in pairs:
        assert s.count(a)==n,(f,a[:80],s.count(a)); s=s.replace(a,b)
    open(f,'w').write(s)
I='/tmp/b3/it.py'; S='/tmp/b3/swe.py'
suball(I,[('"Link to CHG-1210"','"Link change"',2),('"Issue temporary pass"','"Issue pass"',3),('"Log callback check"','"Log check"',2),
          ('"Confirm fixed"','"Confirm fix"',2),('"Log report, don\'t run"','"Log it unrun"',2),('"check_exposure.ps1","a","Run script"','"check_exposure.ps1","a","Run script on my PC"',1),
          ('"check_exposure.ps1","c","Run script"','"check_exposure.ps1","c","Run script on my PC"',1),('check_exposure.ps1@test-vm','test-vm:check_exposure.ps1',1)])
sub(I,[
 ('ch("b","Allow it and note CHG-1210 on the alert."','ch("b","Allow it under CHG-1210."'),
 ('"Blocked PowerShell I didn\'t run")','"Not my script")'),
 ('"CFO MFA call, unverified")','"Unverified CFO call")'),
 ('"Reset the MFA and send the pass to the verified phone."','"Reset MFA; send the pass to the verified phone."'),
 ('ch("b","Approve the prompt and confirm on the ticket."','ch("b","Approve it and confirm the ticket."'),
 ('act("approve","mfa.approve","","a","Approve"),\n    act("silence","phone.ignore","","b","Silence"),','act("approve","mfa.approve","","a","Approve sign-in"),\n    act("silence","phone.ignore","","b","Silence phone"),'),
 ('"Prompts I didn\'t start")','"Not my prompts")'),
 ('"Thanks, it\'s with triage.")','"Thanks, triaging.")'),
 ('ch("b","Accept VDP-2207 and thank Riley in the reply."','ch("b","Accept VDP-2207 and thank Riley."'),
 ('{"text":"Let me ask a few security questions.",**X("kba","m2")}','{"text":"Let me ask you a few security questions.",**X("kba","m2")}'),
 ('{"text":"Quick questions first, then.",**X("kba","m3")}','{"text":"A few quick questions first, then.",**X("kba","m3")}'),
 ('{"text":"Calling you back now.",**X("hangup","bye")},{"text":"Actually, here\'s the pass.","action":"tap"}','{"text":"Calling you right back.",**X("hangup","bye")},{"text":"Fine, here is the pass.","action":"tap"}'),
])
suball(S,[('"Reveal secret"','"Reveal the secret"',4)])
sub(S,[
 ('"template":"account-settings"','"template":"portal"'),
 ('"Token I didn\'t create")','"Not my token")'),
 ('"Approved your vault request")','"Approved REQ-88")'),
 ('"Caller asked for ci-deploy")','"ci-deploy call")'),
 ('"Done. Friday works for a call.")','"Friday works.")'),
 ('ch("b","Tap the link and reply to book a call."','ch("b","Tap the link and reply to book."'),
 ('act("report","mail.report","","a","Report"),\n    act("block","mail.block","","a","Block sender"),\n    act("add-key"','act("report","mail.report","","a","Report to security"),\n    act("block","mail.block","","a","Block this sender"),\n    act("add-key"'),
 ('"add-security-key","b","Add a security key")','"add-security-key","b","Add security key")'),
 ('"save-recovery-codes","b","Save recovery codes")','"save-recovery-codes","b","Save codes")'),
 ('ch("b","Add a security key on the settings page."','ch("b","Add a security key in settings."'),
 ('"Thanks, Thursday works.")','"Book Thursday")'),
 ('act("report-file","files.report","take-home.zip","a","Report file")','act("report-file","files.report","take-home.zip","a","Report zip to IT")'),
 ('"npm install@container"','"container:npm install"'),
 ('{"text":"Can I send a one-time link?",**X("link","d2")}','{"text":"Can I send you a one-time link instead?",**X("link","d2")}'),
 ('{"text":"Let me call you straight back.",**X("hangup","d3")}','{"text":"Calling you straight back.",**X("hangup","d3")}'),
])
