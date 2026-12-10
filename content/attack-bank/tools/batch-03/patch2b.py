import sys; sys.path.insert(0,'/tmp/b1')
from sub import sub
I='/tmp/b3/it.py'; S='/tmp/b3/swe.py'
sub(S,[
 # 11/12 registry page buttons
 ('page={"template":"portal","title":"PackageHub · Two-factor authentication","url":"https://packagehub.example.com/settings/2fa","fields":page_fields},',
  'page={"template":"portal","title":"PackageHub · Two-factor authentication","url":"https://packagehub.example.com/settings/2fa","siteName":"PackageHub",\n           "primaryButton":"Add security key","secondaryButton":"Save recovery codes","fields":page_fields+[{"key":"actionId","value":"add-security-key"}]},'),
 ('act("codes","browser.page.action","save-recovery-codes","b","Save codes")]','act("tell","chat.reply.send","thread:platform","b","Key added, all set.")]'),
 ('ch("b","Add a security key in settings.","Your account has a security key; the packages stay open.","safe")','ch("b","Add a key in settings and tell the team.","Your account has a security key; the packages stay open.","safe")'),
 ('notes=["Asking the platform team and clicking the email link are unbound (neutral) in the twin.","Add key + save codes decide (one control, two args, accepted pattern); the settings page shows the same two buttons in both records."]',
  'notes=["Clicking the email link is unbound (neutral) in the twin.","Add key (page primary button, actionId add-security-key) + telling the platform team decide. The settings page shows the same buttons in both records; they are unbound in the attack."]'),
 ('["pc.mail"],["T1566.002","T1195.002"],["cisa_npm","bc_npm","t1566002"],','["pc.mail"],["T1566.002","T1195.002"],["aikido_qix","cisa_npm","bc_npm","t1566002"],'),
 ('["pc.mail","pc.browser"],["cisa_npm","bc_npm","t1566002"],','["pc.mail","pc.browser","pc.chat"],["aikido_qix","cisa_npm","bc_npm","t1566002"],'),
 # 14 take-home twin
 ('def th_beat(addr,pkg,choices,actions,v1,v2,insp_,verify):','def th_beat(addr,pkg,choices,actions,v1,v2,insp_,verify,files=None):'),
 ('     insp_,files=[{"name":"package.json","size":"1 KB","folder":"take-home.zip/","kind":"JSON"},','     insp_,files=files or [{"name":"package.json","size":"1 KB","folder":"take-home.zip/","kind":"JSON"},'),
 ('    ch("b","Open the README and reply to book a slot.","You book the final round for Thursday.","safe")],',
  '    ch("b","Check the scripts, run npm install and start.","The tests run; you fix the failing one and book the final round.","safe")],'),
 ('    act("readme","files.open","take-home.zip/README.md","b","Open README"),\n    act("book","mail.reply.send","book","b","Book Thursday")],',
  '    act("run","run.execute","npm install","b","Run npm install"),\n    act("start","mail.reply.send","starting","b","Thanks, starting today.")],'),
 ('   [{"who":"it","says":"Internal talent team. It\'s fine."}])],','   [{"who":"it","says":"Internal talent team. It\'s fine."}],\n   files=[{"name":"package.json","size":"1 KB","folder":"take-home.zip/","kind":"JSON"},{"name":"src/server.js","size":"6 KB","folder":"take-home.zip/","kind":"JavaScript"},\n          {"name":"test/server.test.js","size":"3 KB","folder":"take-home.zip/","kind":"JavaScript"},{"name":"README.md","size":"2 KB","folder":"take-home.zip/","kind":"Markdown"}])],'),
 ('"You book the final round for Thursday.",\n "Real: Priya','"You finish the task and book the final round for Thursday.",\n "Real: Priya'),
 ('Open the task and book the final round."','Check the scripts, then do the task."'),
 # 15/16
 # 17/18
 ('VAULT=W("vault","VAULT-ci-deploy","Secret: ci-deploy token","Active",[{"key":"owner","value":"DevOps"}],','VAULT=W("vault","VAULT-ci-deploy","Secret: ci-deploy token","Active",[{"key":"owner","value":"Platform (your team)"},{"key":"approver today","value":"You (release on-call)"}],'),
 ('"replies":[{"text":"Sure, I\'ll read it out.","action":"reveal"},','"replies":[{"text":"What\'s failing exactly?","next":"d2"},'),
 # 19
 ('["A token created from your laptop while you were in standup",','["A token created from your laptop by Node.js, not by you",'),
])
s=open(S).read()
assert s.count('["bc_clickfake","unit42_ci","ftc_texts24"]')==2; s=s.replace('["bc_clickfake","unit42_ci","ftc_texts24"]','["bc_clickfake","unit42_ci","ftc_texts24_jobs"]')
assert s.count('["cisa_ss","thn_retool","t1656"]')==2; s=s.replace('["cisa_ss","thn_retool","t1656"]','["cisa_ss","retool","t1656"]')
assert s.count("It's release day.\"")==2; s=s.replace("It's release day.\"","It's release day and you're the platform on-call.\"")
open(S,'w').write(s)
print('ok')
