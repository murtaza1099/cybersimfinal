from sub import sub,rline
F='twins.py'
s=open(F).read()
a=s.index(' [beat("11:22","deskPhone","Incoming call: IT Service Desk",')
endtok='   records=[BK("it-tickets","IT tickets","https://support.{{org.domain}}/")],contacts=[DESK])],\n ["deskPhone"],["storm1811"'
b=s.index(endtok)
new=''' [_flood_beat("11:22","p1",[
     {"id":"p1","speaker":"Priya","text":"Hi {{player.first_name}}, Priya from the service desk. We've seen a mail flood on your account. I can clear it remotely.",
      "replies":[{"text":"Which ticket is this about?","next":"p2"},{"text":"I'll hang up and ring the desk.","next":"bye"},{"text":"OK, I'll accept it.","action":"allow"}]},
     {"id":"p2","speaker":"Priya","text":"It's in the Service Desk queue; I picked it up from the flood alerts. Ring the desk if you'd like to check.",
      "replies":[{"text":"I'm reporting this call.","action":"report"},{"text":"Fine, I'll accept the session.","action":"allow"},{"text":"I'll hang up and ring the desk.","next":"bye"}]},
     {"id":"bye","speaker":"Priya","text":"Sure, ring 555-0100 and I'll call you straight back.","replies":[]}]),
  _flood_beat("+2m","q1",[
     {"id":"q1","speaker":"Priya","text":"Hi again, it's Priya. Shall I clear that flood now?",
      "replies":[{"text":"Yes, go ahead, I'll accept.","action":"allow"},{"text":"I'm reporting this call.","action":"report"},{"text":"Easier if I give you my password?","action":"password"}]}],
     "Incoming call: IT Service Desk")],
'''
s=s[:a]+new+s[b+len('   records=[BK("it-tickets","IT tickets","https://support.{{org.domain}}/")],contacts=[DESK])],\n'):]
helper='''
PRIYA=npc("Priya Shah","IT Service Desk","Calm and friendly.")
def _flood_beat(when,start,nodes,notif="Incoming call: IT Service Desk"):
    return beat(when,"deskPhone",notif,
   art(**{"from":"IT Service Desk","senderPhoneOrHandle":"555-0100","transcript":[]}),
   [ch("a","Accept Priya's session and note it on the ticket.","Priya switches on flood filtering; the inbox calms down.","safe"),
    ch("b","Report the caller to security as an impostor.","The flood keeps coming while security and the desk sort out the mix-up.","overcautious"),
    ch("c","Send Priya my password in chat so she can sign in as me.","Priya stops you and asks you to change it. Nobody needs your password.","unsafe")],
   [act("allow","assist.allow","","a","Accept session"),
    act("note","work.action","INC-48302.addNote","a","Note it on the ticket"),
    act("report","chat.reply.send","thread:security","b","Report this caller"),
    act("password","chat.reply.send","password","c","Send my password in chat")],
   sd(("caller","Caller ID","IT Service Desk · 555-0100"),
      ("verify.1","IT ticket page","INC-48302: mail flood. Assigned: Service Desk queue."),
      ("verify.2","Service desk, 555-0100 (you dial)","Yes, that's Priya on our team. I'll put you back through to her.")),
   [],npc_=PRIYA,dialogue={"start":start,"nodes":nodes},
   records=[BK("it-tickets","IT tickets","https://support.{{org.domain}}/")],contacts=[DESK])
'''
s=s.replace("# 9 inbox flood twin",helper+"\n# 9 inbox flood twin",1)
s=s.replace('notes=["Mirrors the attack\'s decisive call beat only.","Same caller ID as the attack; only dialling 555-0100 (neutral, verify.2) tells them apart."]',
 'notes=["Mirrors the attack\'s decisive call beat only.","Same caller ID as the attack; only dialling 555-0100 (neutral, verify.2) tells them apart.","Beat 2 plays only after the player hangs up to verify (phone.hangup in beat 1, neutral). The bye node has no replies: the player hangs up from the phone UI."]')
open(F,'w').write(s)
sub(F,[
 ('[Relaunch]   [Not now]','[Relaunch]   [Remind me next week]'),
 ('act("close","browser.tab.close","","c","Remind me next week")','act("remind","browser.page.action","remind-next-week","c","Remind me next week")'),
 ('[Open history]   [Restore]','[Open history]   [Keep removed]   [Restore]'),
 ('ch("c","Dismiss the notice and carry on.","The history shows the file removed at 10:09. You carry on.","safe")','ch("c","Keep the file removed and dismiss the notice.","The file stays removed. You carry on.","safe")'),
 ('    act("dismiss","browser.page.action","dismiss","c","Dismiss"),\n    act("close","browser.tab.close","","c","Close")],','    act("keep","browser.page.action","keep-removed","c","Keep removed"),\n    act("dismiss","browser.page.action","dismiss","c","Dismiss")],'),
 ('"Turn the courier away without checking."','"Tell the courier to come back another time."'),
 ('   art(**{"from":"Benefits Enrolment <noreply@benefits.{{org.domain}}>",','   art(**{"from":"Benefits Enrolment",'),
 ('ch("c","Scan the code and confirm my selections.","The real portal opens. Your selections are saved for {{now.fiscal_quarter}}.","safe")','ch("c","Open Benefits from my bookmark and confirm.","Your selections are saved for {{now.fiscal_quarter}}.","safe")'),
 ('    act("scan","qr.open","","c","Scan the code"),\n    act("confirm","work.action","enrolment.confirm","c","Confirm")],','    act("confirm","work.action","enrolment.confirm","c","Confirm"),\n    act("save","work.action","enrolment.save","c","Save selections")],'),
 ('   sd(("qr.target","QR code target","https://benefits.{{org.domain}}/confirm"),','   sd(("sender.address","Sender address","noreply@benefits.{{org.domain}}"),\n      ("qr.target","QR code target","https://benefits.{{org.domain}}/confirm"),'),
 ('insp(("from","benefits.{{org.domain}}","The company\'s benefits portal."),','insp(("sender.address","benefits.{{org.domain}}","The company\'s benefits portal."),'),
 ('"The email comes from benefits.{{org.domain}} and the QR code opens benefits.{{org.domain}}, the real portal, where your selections are still unconfirmed."',
  '"The email and the QR code both point to benefits.{{org.domain}}, and your Benefits bookmark shows your selections are still unconfirmed. Opening it from the bookmark keeps the sign-in on your managed PC."'),
 ('"Check where the sender and the QR code really go."','"Open HR services from your bookmark, even when the email is real."'),
 ('"Real: the sender and the QR target were both benefits.{{org.domain}}, the company portal. Habit: inspect where a QR code goes before you sign in, as you did."',
  '"Real: the sender and QR target were benefits.{{org.domain}}, and your Benefits bookmark showed selections still open. Habit: open HR services from your bookmark, as you did."'),
 ('CHG-1180: new sign-in app tomorrow, 18:00. Reminders by text from 555-0100.','CHG-1180: new sign-in app tomorrow, 18:00.'),
])
# notes for popup and benefits twins
sub(F,[('"Level 1 matchAction must map browser.page.action, browser.report and browser.tab.close on the pc.popup host."]','"Level 1 matchAction must map browser.page.action, browser.report and browser.tab.close on the pc.popup host.","browser.tab.close is neutral here (P5-2); keep-removed + dismiss decide (one control, two args)."]'),
 (' ["pc.mail","pc.workapp"],["sophos_q","fbi_ess"],"Everyone gets real benefits deadlines; staff who report them all miss their own selections."))',
  ' ["pc.mail","pc.workapp"],["sophos_q","fbi_ess"],"Everyone gets real benefits deadlines; staff who report them all miss their own selections.",\n notes=["qr.open is unbound (neutral) so the twin never rewards a phone QR sign-in; confirm + save decide (one control, two args), per P5-2."]))')])
