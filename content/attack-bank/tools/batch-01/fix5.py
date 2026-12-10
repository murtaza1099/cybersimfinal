import sys; sys.path.insert(0,'/tmp/b1')
from sub import sub
sub('/tmp/b1/twins.py',[
 ('"Your manager has the slides in time for the offsite. Sending it to IT would have held it until tomorrow."','"Your manager has the slides in time for the offsite."'),
 ('    ch("b","Take it to IT as a found device.","IT checks it and returns it at 14:00; the offsite starts without slides.","overcautious"),\n',''),
 ('    act("take-it","world.takeTo.it","","b","Take to IT"),\n',''),
 ('"Everyone finds lost items; staff need to tell a reported, named drive from bait."))','"Everyone finds lost items; staff need to tell a reported, named drive from bait.",\n notes=["Taking it to IT is neutral here (unbound): the attack\'s lesson is never overcautious in its twin (re-check 4, 10 Dec)."]))'),
 ('[ch("a","Tell the courier to come back another time.","The booked part goes back to the depot, and IT\'s fix slips a day.","overcautious"),','[ch("a","Keep them outside and report them to security.","Security walks a courier with a booked delivery out. IT\'s part arrives a day late.","overcautious"),'),
 ('[act("away","world.walk.away","","a","Turn them away"),','[act("flag","chat.reply.send","thread:security","a","Courier at the glass door"),'),
 ('notes=["Mirrors the attack\'s decisive first beat only."]','notes=["Mirrors the attack\'s decisive first beat only.","Walking away is neutral here (unbound): the attack\'s safe acts are never overcautious in its twin (re-check 4, 10 Dec)."]'),
])
sub('/tmp/b1/twins.py',[('{"text":"Sorry, can\'t help, try another time.","action":"away"}','{"text":"Wait outside, I\'m calling security.","action":"flag"}')])
