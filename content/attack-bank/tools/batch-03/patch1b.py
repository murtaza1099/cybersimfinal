import sys; sys.path.insert(0,'/tmp/b1')
from sub import sub
def suball(f,pairs):
    s=open(f).read()
    for a,b,n in pairs:
        assert s.count(a)==n,(f,a[:80],s.count(a)); s=s.replace(a,b)
    open(f,'w').write(s)
I='/tmp/b3/it.py'; S='/tmp/b3/swe.py'
suball(S,[('"Reveal secret"','"Reveal the secret"',3)])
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
