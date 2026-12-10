import sys; sys.path.insert(0,'/tmp/b1')
from sub import sub
sub('/tmp/b1/twins.py',[
 ('   records=[BK("my-account","My account","https://myaccount.{{org.domain}}/")],contacts=[DESK])],\n ["pc.mail","pc.browser"],["tycoon","elastic"]',
  '   page={"template":"portal","title":"My account · Recent activity","url":"https://myaccount.{{org.domain}}/activity","siteName":"My account",\n         "primaryButton":"This was me","secondaryButton":"This wasn\'t me, lock it","fields":[{"label":"Recent sign-ins","value":"This PC, {{org.office_city}}, 08:58"},{"key":"actionId","value":"this-was-me"}]},\n   records=[BK("my-account","My account","https://myaccount.{{org.domain}}/")],contacts=[DESK])],\n ["pc.mail","pc.browser"],["tycoon","elastic"]'),
])
s=open('/tmp/b1/twins.py').read()
a="Restart to finish updating. Your tabs will reopen.\\n\\n[Relaunch]   [Remind me next week]"
assert s.count(a)==1,s.count(a); s=s.replace(a,"Restart to finish updating. Your tabs will reopen.\\n\\n[Relaunch]   [Restore tabs]   [Remind me next week]"); open('/tmp/b1/twins.py','w').write(s)
