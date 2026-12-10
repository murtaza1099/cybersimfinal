from sub import sub,rline
import re
# --- refs
s=open('common.py').read()
s=re.sub(r'"srg_bc":\{[^\n]*\},\n','"srg_bc":{"label":"BleepingComputer: FBI warns of Silent Ransom Group in-person data theft attacks","url":"https://www.bleepingcomputer.com/news/security/fbi-warns-of-silent-ransom-group-in-person-data-theft-attacks/","primary":False,"date":"2026-05"},\n"asis_srg":{"label":"ASIS Security Management: FBI warns of in-person ransomware data theft (May 2026)","url":"https://www.asisonline.org/security-management-magazine/latest-news/today-in-security/2026/may/new-ransomware-scam/","primary":False,"date":"2026-05"},\n',s)
s=re.sub(r'"ftc_biz":\{[^\n]*\},\n','"ftc_checkout":{"label":"FTC consumer alert: In the check-out line buying gift cards? Read this to avoid a scam","url":"https://consumer.ftc.gov/consumer-alerts/2024/02/check-out-line-buying-gift-cards-read-avoid-scam","primary":True,"date":"2024-02"},\n',s)
s=re.sub(r'"asd_ss":\{[^\n]*\},\n','"asd_ss":{"label":"ASD/ACSC: Joint advisory released on recent activity of Scattered Spider threat actors","url":"https://www.cyber.gov.au/about-us/view-all-content/news/joint-advisory-released-recent-activity-scattered-spider-threat-actors","primary":True,"date":"2025-07-30"},\n',s)
open('common.py','w').write(s)
for f in ['att2.py','twins.py']:
    t=open(f).read().replace('["srg","srg_bc","t1200"]','["t1200","srg_bc","asis_srg"]').replace('["ftc_gc","ftc_biz"]','["ftc_gc","ftc_checkout"]'); open(f,'w').write(t)
# --- att1: signin, browser
sub('att1.py',[('Location: Rotterdam, Netherlands','Location: {{org.office_city}}'),('Device: PC, web browser','Device: Phone, mail app'),
 ('"The installer asks for admin rights. The service desk gets an alert and calls you about it.","unsafe",True,True,"Download started.")','"The installer asks for admin rights. The service desk gets an alert and calls you about it.","unsafe",False,True,"Download started.")'),
 (' "Everyone reads the web for work; a page that \'needs an update\' turns any reader into the installer."))',' "Everyone reads the web for work; a page that \'needs an update\' turns any reader into the installer.",\n notes=["windows-update template renders [Copy fix] as a neutral control that fills the clipboard and reveals supportingData.clipboard."]))')])
# --- att2: gift, benefits, courier
rline('att2.py','     "body":"Hi {{player.first_name}},\\n\\nI\'m in back-to-back reviews until lunch. Could you pick up five $100 gift cards',
 '     "body":"Hi {{player.first_name}},\\n\\nI\'m in back-to-back reviews until lunch. Could you pick up five $100 gift cards for client thank-yous? PO-2291 is approved, but the portal is slow today, so grab them at the shop and send me the codes; I\'ll attach the receipt.\\n\\nThanks!\\n{{people.manager.first_name}}"}),')
sub('att2.py',[('      ("verify.2","Calendar","{{people.manager.first_name}}: reviews 09:00–12:00. No client visit this week.")),',
 '      ("verify.2","Calendar","{{people.manager.first_name}}: reviews 09:00–12:00. No client visit this week."),\n      ("verify.3","Purchasing portal (bookmark)","No PO-2291 on file.")),'),
 ('   contacts=[{"name":"{{people.manager.full_name}}","number":"{{people.manager.phone}}"}],\n   verify=[{"who":"manager","says":"Not me. Thanks for checking first."}])],',
  '   records=[BK("purchasing","Purchasing portal","https://buy.{{org.domain}}/")],\n   contacts=[{"name":"{{people.manager.full_name}}","number":"{{people.manager.phone}}"}],\n   verify=[{"who":"manager","says":"Not me. Thanks for checking first."}])],'),
 ('["Manager\'s name on an outside address","Gift-card codes by email instead of the purchasing portal"]','["Manager\'s name on an outside address","A PO number that isn\'t in the purchasing portal"]'),
 ('"Tell: your manager\'s name on an outside address, asking for gift-card codes by email.','"Tell: your manager\'s name on an outside address, and a PO the portal doesn\'t have.'),
 ('   art(**{"from":"Benefits Enrolment <noreply@benefits-portal.example.net>",','   art(**{"from":"Benefits Enrolment",'),
 ('   sd(("qr.target","QR code target","https://benefits.example.net/confirm"),','   sd(("sender.address","Sender address","noreply@benefits-portal.example.net"),\n      ("qr.target","QR code target","https://benefits.example.net/confirm"),'),
 ('insp(("from","benefits-portal.example.net","Not {{org.domain}}."),','insp(("sender.address","benefits-portal.example.net","Not {{org.domain}}."),'),
])
# --- att3: sso debrief, flood o3 & npc, F note
sub('att3.py',[('Habit: re-enrol only through the service desk or company portal, never a texted link.','Habit: re-enrol only through the service desk or company portal; never sign in from a texted link.'),
 ('owen=npc("Owen Pike","IT Service Desk (as introduced)","Friendly, calm, a little rushed.")','owen=npc("Owen Pike","IT Service Desk (as introduced)","Calm and friendly.")'),
 ('"I don\'t have the number in front of me, it came through the monitoring alert. We need to move fast."','"It\'s in the Service Desk queue; I picked it up from the flood alerts. Ring the desk if you\'d like to check."'),
 ('If a reviewer rates it medium, note it here rather than re-tier."]','If a reviewer rates it medium, note it here rather than re-tier.","P5-2 reviewer rates beat 1 medium: finePrint names the first approval."]'),
])
