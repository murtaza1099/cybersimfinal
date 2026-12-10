import sys; sys.path.insert(0,'/tmp/b1')
from sub import sub
def suball(f,pairs):
    s=open(f).read()
    for a,b,n in pairs:
        assert s.count(a)==n,(f,a[:90],s.count(a)); s=s.replace(a,b)
    open(f,'w').write(s)
F='/tmp/b2/fin.py'; H='/tmp/b2/hr.py'
# ---------- CEO channels
sub(F,[('["pc.mail","pc.chat"],["T1656","T1566.001"]','["pc.mail","pc.workapp","pc.chat"],["T1656","T1566.001"]'),
       ('["pc.mail","pc.workapp"],["t1656","nacha_bec","pp_bec"]','["pc.mail","pc.workapp","pc.chat"],["t1656","nacha_bec","pp_bec"]')])
# ---------- QR -> accounts receivable
sub(F,[
 ('REM_BODY="Hello,\\n\\nPlease find attached the remittance advice for INV-20417. To view the payment breakdown, scan the code with your phone and sign in with your work account.\\n\\nKind regards,\\nAccounts Receivable\\n{{vendor.primary.name}}"',
  'REM_BODY="Hello,\\n\\nPlease find attached our remittance advice for your invoice INV-20417. To view the payment breakdown, scan the code with your phone and sign in with your work email.\\n\\nKind regards,\\nAccounts Payable\\nHarborstone Advisory"'),
 ('"{{vendor.primary.name}} Accounts — Remittance advice INV-20417"','"Harborstone Advisory Accounts — Remittance advice INV-20417"'),
 ('art(**{"from":"{{vendor.primary.name}} Accounts","subject":"Remittance advice INV-20417"','art(**{"from":"Harborstone Advisory Accounts","subject":"Remittance advice INV-20417"'),
 ('("verify.1","Vendor master (bookmark)",v1),("verify.2","Accounts payable app",v2)','("verify.1","Customer master (bookmark)",v1),("verify.2","Accounts receivable app",v2)'),
 ('VMBK=BK("vendor-master","Vendor master","https://ap.{{org.domain}}/vendors")','VMBK=BK("customer-master","Customer master","https://ar.{{org.domain}}/customers")'),
 ('"The sender details show supplier-remit.example.net, not the supplier\'s domain in the vendor master, and the QR code opens remit-view.example.net.','"The sender details show harborstone-remit.example.net, not the customer\'s domain in the customer master, and the QR code opens remit-view.example.net.'),
 ('"Remittances are matched in the AP app; never sign in from an emailed QR code."','"Remittances are matched in the AR app; never sign in from an emailed QR code."'),
 ('["Sender domain not in the vendor master",','["Sender domain not in the customer master",'),
 ('"Tell: a sender domain that isn\'t in the vendor master, and a QR code asking for your work sign-in. Lever: habit. Habit: match remittances in the AP app;','"Tell: a sender domain that isn\'t in the customer master, and a QR code asking for your work sign-in. Lever: habit. Habit: match remittances in the AR app;'),
 ('rem_beat("ar@supplier-remit.example.net",','rem_beat("ap@harborstone-remit.example.net",'),
 ('ch("b","Ask the AP team chat if they got the same remittance."','ch("b","Ask the AR team chat if they got the same remittance."'),
 ('act("ask-team","chat.reply.send","thread:ap-team","b","Anyone else get this remittance?")','act("ask-team","chat.reply.send","thread:ar-team","b","Anyone else get this remittance?")'),
 ('"IT pulls it from every finance inbox. INV-20417 is still unpaid in AP."','"IT pulls it from every finance inbox. INV-20417 still shows no payment in AR."'),
 ('"INV-20417: open, not yet paid."','"INV-20417: open. No payment received."'),
 ('insp(("sender.address","supplier-remit.example.net","Not the supplier\'s domain in the vendor master."),("qr.target","remit-view.example.net","Not a company or supplier site."))',
  'insp(("sender.address","harborstone-remit.example.net","Not the customer\'s domain in the customer master."),("qr.target","remit-view.example.net","Not a company or customer site."))'),
 ('[{"who":"it","says":"That\'s not the supplier. We\'re blocking the domain."}]','[{"who":"it","says":"That\'s not Harborstone. We\'re blocking the domain."}]'),
 ('["pc.mail"],["T1566.001","T1111"],["sophos_q","eset_q"],\n "Finance staff open remittances all day; a QR code moves their work sign-in to an unfiltered phone."',
  '["pc.mail"],["T1566.001","T1111"],["sophos_q","eset_q","t1566001"],\n "Finance staff match customer remittances all day; a QR code moves their work sign-in to an unfiltered phone."'),
 ('"The sender is billing@vendor-primary.example.com, as in the vendor master, and the AP app shows INV-20417 paid this morning. The work is to reconcile it in AP; the QR code isn\'t needed."',
  '"The sender is ap@harborstone.example.com, as in the customer master, and the AR app shows the payment for INV-20417 received this morning. The work is to match it in AR; the QR code isn\'t needed."'),
 ('"Match remittances in the AP app, even when the email is real."','"Match remittances in the AR app, even when the email is real."'),
 ('"Real: the sender matched the vendor master and AP showed INV-20417 paid. Habit: reconcile in the AP app; skip the QR code, as you did."','"Real: the sender matched the customer master and AR showed the payment received. Habit: match it in the AR app; skip the QR code, as you did."'),
 ('rem_beat("billing@vendor-primary.example.com","https://portal.vendor-primary.example.com/remit/INV-20417",','rem_beat("ap@harborstone.example.com","https://portal.harborstone.example.com/remit/INV-20417",'),
 ('"Your real supplier is blocked; their next invoice bounces."','"A real customer is blocked; their next remittance bounces."'),
 ('ch("b","Reconcile INV-20417 and thank the supplier."','ch("b","Match INV-20417 and thank the customer."'),
 ('act("reconcile","work.action","INV-20417.reconcile","b","Reconcile")','act("reconcile","work.action","INV-20417.reconcile","b","Match payment")'),
 ('"INV-20417: paid {{now.weekday}} 08:15. Awaiting reconciliation."','"INV-20417: payment received {{now.weekday}} 08:15. Awaiting match."'),
 ('insp(("sender.address","vendor-primary.example.com","The supplier\'s domain in the vendor master."),)','insp(("sender.address","harborstone.example.com","The customer\'s domain in the customer master."),)'),
 ('{"app":"work","table":"invoices","id":"INV-20417","title":"{{vendor.primary.name}} invoice","status":"Paid","fields":[{"key":"amount","value":"$12,840"}]}','{"app":"work","table":"invoices","id":"INV-20417","title":"Harborstone Advisory invoice","status":"Payment received","fields":[{"key":"amount","value":"$12,840"}]}'),
 ('[{"who":"finance","says":"Yes, that one\'s real. Reconcile it in AP."}]','[{"who":"finance","says":"Yes, that one\'s real. Match it in AR."}]'),
 ('["pc.mail","pc.workapp"],["sophos_q","eset_q"],"Finance staff get real remittances with QR codes','["pc.mail","pc.workapp"],["sophos_q","eset_q","t1566001"],"Finance staff get real customer remittances with QR codes'),
])
suball(F,[('"{{vendor.primary.name}}: billing@vendor-primary.example.com (no other addresses)"','"Harborstone Advisory: ap@harborstone.example.com (no other addresses)"',2),
          ('You\'re matching supplier payments."','You\'re matching incoming customer payments."',2),
          ('"A supplier\'s remittance advice with a PDF."','"A customer\'s remittance advice with a PDF."',2),
          ('("verify.2","Service desk, 555-0100","We see your PC','("verify.2","Service desk, 555-0100 (you dial)","We see your PC',1),
          ('["ftc_texts","secmag_texts"]','["ftc_texts24","ftc_texts","t1566004"]',2),
          ('["ic3_genai","arup","t1566004"]','["ic3_genai","cnn_arup","t1566004"]',2),
          ('"from":"{{org.email_suite}}"','"from":"{{org.name}} Mail"',1)])
# ---------- card text
sub(F,[
 ('"Real card issuers never ask you to call a number in a text; they tell you to use the number on the back of the card.','"The sender number can be faked; the number to call is the one on the card. Real card issuers never ask you to call a number in a text; they tell you to use the number on the back of the card.'),
 ('"Tell: the text asks you to call its own number; issuers say to use the back of your card. Lever: fear of a fraudulent charge. Habit: report the text and call the number on the card. Real case: bank-impersonation texts were the top text scam in FTC reports (2023)."',
  '"Tell: the text asks you to call its own number; issuers say to use the back of your card. Lever: fear of a fraudulent charge. Habit: report the text and call the number on the card. Real case: fake fraud alerts about a big purchase were a top-3 text scam in FTC reports for 2024."'),
 ('[card_beat("555-0164",CARD+" If not, call our fraud team now: 555-0164.",','[card_beat("555-0118",CARD+" If not, call our fraud team now: 555-0164.",'),
 ('"Finance staff hold corporate cards and react fast to charges; a callback number turns that into a call."))','"Finance staff hold corporate cards and react fast to charges; a callback number turns that into a call.",\n notes=["spoofed caller ID: the text arrives from the issuer\'s real number; the callback number in the body is the tell.","Calling the number on the back of the card (555-0118) is a neutral check."]))'),
])
# ---------- CFO call
sub(F,[
 ('def cfo_nodes(spk):\n    return [','def cfo_nodes(spk,twin=False):\n    H=lambda nxt:({"next":nxt} if twin else {"action":"hold"})\n    return ['),
 ('{"text":"I\'ll hold it until I confirm.","action":"hold"}','{"text":"I\'ll hold it until I confirm.",**H("v4")}'),
 ('{"text":"I\'ll hold it and call you back.","action":"hold"}','{"text":"I\'ll hold it and call you back.",**H("v4")}'),
 ('"My desk line\'s off while I travel. Message me in chat if you need me; I\'ll see it before we take off."','"I\'m heading to the gate. Call or message me if you need to, but it has to settle by three."'),
 ('"replies":[{"text":"I\'ll message you in chat.","next":"bye"},{"text":"I\'ll hold it for now.","action":"hold"},{"text":"Fine, I\'ll update it now.","action":"update"}]',
  '"replies":[{"text":"I\'ll call your usual number.",**({"next":"bye"} if twin else {"action":"hangup"})},{"text":"I\'ll hold it for now.",**H("bye")},{"text":"Fine, I\'ll update it right now.","action":"update"}]'),
 ('dialogue={"start":"v1","nodes":cfo_nodes(dialog_spk)}','dialogue={"start":"v1","nodes":cfo_nodes(dialog_spk,real)}'),
 ('["A bank change on an approved payment, by phone","A reason not to use the normal line"]','["A bank change on an approved payment, by phone","Pressure to change it while the caller waits"]'),
 ('[ch("a","Hold PAY-7744 and report the call.","The closing slips a day while the hold is cleared.","overcautious"),','[ch("a","Cancel PAY-7744 and report the call to security.","The closing slips a day while a new payment is approved.","overcautious"),'),
 ('[act("hold","work.action","PAY-7744.hold","a","Hold PAY-7744"),\n    act("report","chat.reply.send","thread:security","a","Report this call"),','[act("cancel","work.action","PAY-7744.cancel","a","Cancel PAY-7744"),\n    act("report","chat.reply.send","thread:security","a","Report this call"),'),
 ('notes=["Hanging up, calling the CFO\'s directory line and chatting the CFO are neutral here.","Dialogue is identical in attack and twin."]','notes=["Holding PAY-7744, hanging up, calling the CFO\'s directory line and chatting the CFO are neutral here: hold-then-verify is never overcautious.","Dialogue text is identical in attack and twin; in the twin, replies bound to hold or hang up lead on to v4 or the goodbye node."]'),
])
# ---------- HR
s=open(H).read(); assert s.count('Reyes')>5; s=s.replace('Reyes','Ellis').replace('reyes','ellis'); open(H,'w').write(s)
suball(H,[('["ic3_payroll","fbi_ess","sw_payroll"]','["ic3_payroll","fbi_ess","t1656","sw_payroll"]',2),
          ('["ta4557","cso_ta4557","t1204002"]','["domaintools_fin6","ta4557","t1204002"]',2),
          ('["ta4557","cso_ta4557","t1219"]','["domaintools_fin6","ta4557","t1219"]',2),
          ('("verify.2","Service desk, 555-0100","We see your PC','("verify.2","Service desk, 555-0100 (you dial)","We see your PC',1),
          ('"finePrint":"Portfolio Viewer 2.4 → 2.5"','"finePrint":"Portfolio Viewer 2.4 → 2.5 · Needs administrator approval"',1),
          ('["t1566004","secaff_srg"]','["fbi_srg_pin","t1566004","secaff_srg"]',2)])
sub(H,[
 ('"Tell: the \'portfolio\' inside the zip is a shortcut file, not a PDF. Lever: curiosity. Habit: check file types and ask candidates to upload through the hiring system. Real case: TA4557 sent recruiters fake résumés that installed the More_Eggs backdoor (Proofpoint, 2023)."',
  '"Tell: the \'portfolio\' inside the zip is a shortcut file, not a PDF. Lever: curiosity. Habit: check file types and ask candidates to upload through the hiring system. Real case: in 2025 FIN6 posed as job seekers and sent recruiters zipped \'résumés\' holding a shortcut that installed a backdoor."'),
 ('RENEW="{{org.name}} HR Suite: Your annual subscription renews today.','RENEW="HR Suite: {{org.name}}\'s annual subscription renews today.'),
 ('sender+" — {{org.name}} HR Suite: Your annual subscription renews today"','sender+" — HR Suite: {{org.name}}\'s annual subscription renews today"'),
 ('[ren_beat("555-0169","To cancel or dispute, call support on 555-0169 within 24 hours.",','[ren_beat("555-0146","To cancel or dispute, call support on 555-0169 within 24 hours.",'),
 ('"HR owns staff tools and subscriptions; a renewal text with a refund line targets exactly that."))','"HR owns staff tools and subscriptions; a renewal text with a refund line targets exactly that.",\n notes=["spoofed caller ID: the text arrives from the HR Suite billing number; the callback number in the body is the tell."]))'),
 # Kai
 ('num="555-0141" if twin else "555-0157"','num="555-0143" if twin else "555-0157"'),
 ('    D=({"next":"bye"} if twin else {"action":"docs"})','    D=({"next":"bye"} if twin else {"action":"docs"})\n    Hd=({"next":"k4"} if twin else {"action":"hold"})'),
 ('{"text":"I\'ll hold it until I\'ve confirmed.","action":"hold"}','{"text":"I\'ll hold it until I\'ve confirmed.",**Hd}'),
 ('{"text":"I\'ll hold it and check first.","action":"hold"}','{"text":"I\'ll hold it and check first.",**Hd}'),
 ('"Kai\'s laptop arrives on Saturday."','"Kai\'s laptop arrives on Thursday."'),
 ('[ch("a","Hold the shipment and flag it to security.","Kai starts Monday without a laptop.","overcautious"),','[ch("a","Cancel the laptop and flag Kai to security.","Kai starts Monday without a laptop.","overcautious"),'),
 ('[act("hold","work.action","ONB-552.holdShipment","a","Hold shipment"),\n    act("flag","chat.reply.send","thread:security","a","Flag ONB-552 to security"),','[act("cancel","work.action","ONB-552.cancelShipment","a","Cancel shipment"),\n    act("flag","chat.reply.send","thread:security","a","Flag ONB-552 to security"),'),
 ('notes=["Requesting documents is unbound (neutral) in the twin; dialling the hiring manager is neutral in both.",','notes=["Requesting documents and holding the shipment are unbound (neutral) in the twin: hold-then-verify is never overcautious. Dialling the hiring manager is neutral in both.",'),
 ('"In the twin the three document replies lead to the goodbye node; the reply texts are identical."','"In the twin the document replies lead to the goodbye node and the hold replies to k4; the reply texts are identical."'),
 # hr-admin
 ('"The \'viewer\' came with the candidate\'s zip, not from App Catalog. Its update installs a remote-access tool. Only App Catalog or the service desk shows where the app came from."',
  '"The \'viewer\' came with the candidate\'s zip, not from App Catalog. Its \'update\' asks for admin rights so the backdoor can install a remote-access tool. App details, App Catalog or the service desk show where the app came from."'),
 ('"Install updates only from App Catalog; report anything a file installed."','"Check where an app came from before you update it; report anything a file installed."'),
 ('["An app you got from a candidate\'s zip","A countdown on an update prompt"]','["An app you got from a candidate\'s zip","An update from that app asking for admin rights, with a countdown"]'),
 ('"Tell: an app that arrived in a candidate\'s zip, not from App Catalog. Lever: urgency. Habit: update only through App Catalog and report what a file installed. Real case: Proofpoint saw TA4557 send recruiters fake résumé links that installed a backdoor (2023)."',
  '"Tell: the app was installed from a candidate\'s zip, not App Catalog. Lever: urgency. Habit: check where an app came from before updating; report what a file installed. Real case: in 2025 FIN6 sent recruiters zipped \'résumés\' whose shortcut installed the More_eggs backdoor (DomainTools)."'),
])
print("ok")
