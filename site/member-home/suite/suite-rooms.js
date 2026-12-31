// Extra rooms for the Suite: Calendar, Certificates, Community, Help (talk to a person + report a bug), Pulse (MIS).
// DEMO DATA ONLY. Made-up names. Nothing is sent anywhere; state stays in this browser. Brand-neutral on purpose.
(function(){'use strict';
var SESS=[
 // [title, day offset from today, Dubai hour, trainer, kind]
 ['Live class: safety words in practice',1,14,'Demo Trainer A','Live class'],
 ['Office hour: ask anything',2,18,'Demo Mentor B','Office hour'],
 ['Workshop: reading drawings',4,11,'Demo Trainer C','Workshop'],
 ['Career talk: first job steps',6,16,'Demo Mentor D','Career talk'],
 ['Study buddies meet-up',7,20,'Demo Host E','Community']];
// Demo public holidays (month-day). Server checks real calendars daily in the full version.
var HOL={'IN':{'01-26':'Republic Day','08-15':'Independence Day','10-02':'Gandhi Jayanti'},'AE':{'12-02':'National Day','01-01':'New Year'},'CA':{'07-01':'Canada Day','01-01':'New Year'}};
var ROOMS=[['ask','Ask a question'],['wins','Share a win'],['buddies','Study buddies']];
var POSTS=[['ask','Demo Learner 1','How do I test a socket safely?',3],['wins','Demo Learner 2','Finished my first module today!',7],['buddies','Demo Learner 3','Looking for a study buddy, evenings Dubai time.',2],['ask','Demo Learner 4','Is the review card timing fixed or flexible?',1]];
var FAQ=[['How do I pay?','Bank transfer or UPI only. You see the full price, with the 20% admin charge on top, before you agree.'],
 ['Can I get a refund?','Yes, within 14 days. There is no auto-renew.'],
 ['Where is my certificate?','Open the Certificates room. A certificate appears once a skill reaches 70 or more.'],
 ['How do I talk to a person?','Use "Talk to a person" below. We reply within 30 minutes in working hours.'],
 ['I forgot my password','Use the one-tap sign-in link on the sign-in page. You never need to type a code by hand.']];
function LES(){return (window.SUITE_CONNECT&&window.SUITE_CONNECT.lessons)||[]}
function pad(n){return (n<10?'0':'')+n}
function sessDate(s){var d=new Date();d.setUTCHours(s[2]-4,0,0,0);d.setUTCDate(d.getUTCDate()+s[1]);return d} // Dubai = UTC+4
function hol(d){var k=pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate()),o=[];Object.keys(HOL).forEach(function(c){if(HOL[c][k])o.push(c+': '+HOL[c][k])});return o}
function code(s){var h=5381;for(var i=0;i<s.length;i++)h=((h*33)^s.charCodeAt(i))>>>0;return 'C-'+h.toString(36).toUpperCase().slice(0,6)}
function ics(s){var d=sessDate(s),e=new Date(d.getTime()+3600000),f=function(x){return x.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'};
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Suite demo//EN','BEGIN:VEVENT','UID:'+code(s[0])+'@suite.invalid','DTSTAMP:'+f(new Date()),'DTSTART:'+f(d),'DTEND:'+f(e),'SUMMARY:'+s[0]+' (demo)','END:VEVENT','END:VCALENDAR'].join('\r\n')}
function fresh(S){S.rsvp=S.rsvp||{};S.certs=S.certs||[];S.posts=S.posts||POSTS.map(function(p){return p.slice()});S.likes=S.likes||{};S.flags=S.flags||[];S.room=S.room||'ask';
 S.tickets=S.tickets||[];S.bugs=S.bugs||[];S.fq=S.fq||'';S.vres=S.vres||'';S.myName=S.myName||'Demo Member'}

window.SUITE_ROOMS={
tabs:[['cal','📅 Calendar'],['certs','🎓 Certificates'],['community','👥 Community'],['help','🙋 Help'],['mis','📊 Pulse (MIS)']],
compare:[
 ['Calendar','cal','Calendar and live sessions','Event calendar, reminders','D: sessions in Dubai time AND your own time, RSVP, add to your calendar (.ics)','Holiday check for India, UAE and Canada flagged on each session'],
 ['Certs','certs','Certificates','Certificate of completion','D: earned at skill 70+, each with a check code anyone can verify here','Print or save; links to the next career step'],
 ['Community','community','Community','Discussion forums','D: three rooms, post, like, report to moderators','Study buddies by time zone; reports go to a review queue, never auto-deleted'],
 ['Help','help','Help and support','Help centre and tickets','D: instant answers, "talk to a person" request with a 30-minute reply target, bug report with ticket number','Choose chat, voice call or WhatsApp; every ticket shows its clock'],
 ['Pulse','mis','Management pulse (MIS)','Admin reports','D: one page counts learning, earning, sales, tasks, help tickets and community from this demo','Same numbers feed the owner board; nothing hidden']],
views:{
cal:function(S,esc){fresh(S);var tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'your time';
 return '<h2>Calendar</h2><p class="s">Times in Dubai and in your own time zone ('+esc(tz)+'). Demo sessions only.</p>'+
 SESS.map(function(s,i){var d=sessDate(s),h=hol(d),loc=d.toLocaleString([], {weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),dub=d.toLocaleString('en-GB',{timeZone:'Asia/Dubai',weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  return '<div class="card mt6"><h3>'+esc(s[0])+' <span class="pill">'+esc(s[4])+'</span></h3><div class="small">Dubai: <b>'+esc(dub)+'</b> · Your time: <b>'+esc(loc)+'</b> · '+esc(s[3])+'</div>'+
  (h.length?'<div class="warn mt6">Holiday that day: '+esc(h.join(', '))+'</div>':'')+
  '<p>'+(S.rsvp[i]?'<span class="ok">✔ You are going</span> <button class="o" data-a="r_rsvp" data-i="'+i+'">Cancel</button>':'<button class="g" data-a="r_rsvp" data-i="'+i+'">I will join</button>')+' <button class="o" data-a="r_ics" data-i="'+i+'">Add to my calendar</button></p></div>'}).join('')},
certs:function(S,esc){fresh(S);var D=window.SUITE;
 var earned=D.skills.map(function(s,i){return [s[0],'skill '+S.skills[i]]}).filter(function(x,i){return S.skills[i]>=70}).concat(LES().filter(function(l){return l.done}).map(function(l){return ['Lesson '+l.id,'lesson finished']}));
 return '<h2>Certificates</h2><p class="s">A certificate appears when a skill reaches 70 or more in the Learn tab. Each has a check code.</p>'+
 '<div class="grid"><div class="card"><h3>Your name on certificates</h3><input id="r_nm" value="'+esc(S.myName)+'"> <button class="o mt6" data-a="r_name">Save name</button></div>'+
 '<div class="card"><h3>Check a certificate</h3><input id="r_vc" placeholder="Type a check code, like C-ABC123"> <button class="mt6" data-a="r_verify">Check</button><div id="r_vres" class="mt6">'+S.vres+'</div></div></div>'+
 '<div class="card mt14"><h3>Ready to claim ('+earned.length+')</h3>'+(earned.length?earned.map(function(e){var have=S.certs.some(function(c){return c[1]===e[0]});return '<div class="row"><span class="grow">'+esc(e[0])+' · '+esc(e[1])+'</span>'+(have?'<span class="ok">Claimed</span>':'<button class="g" data-a="r_claim" data-v="'+esc(e[0])+'">Claim certificate</button>')+'</div>'}).join(''):'<p class="small">None yet. Raise a skill to 70 in the Learn tab (Study 10 min, or answer the 3-tap checks)'+(window.SUITE_CONNECT?', or finish a lesson in the lesson player':'')+'.</p>')+'</div>'+
 S.certs.map(function(c){return '<div class="card mt14 iv"><div class="small">Certificate of completion (demo)</div><h3>'+esc(c[0])+'</h3><p>has completed <b>'+esc(c[1])+'</b></p><div class="small">Date: '+esc(c[2])+' · Check code: <b>'+esc(c[3])+'</b></div><p><button class="o" data-a="r_print">Print or save</button></p></div>'}).join('')},
community:function(S,esc){fresh(S);
 var P=S.posts.map(function(p,i){return p.concat([i])}).filter(function(p){return p[0]===S.room});
 return '<h2>Community</h2><p class="s">Be kind. Reports go to a moderator queue. Demo posts only.</p><p>'+ROOMS.map(function(r){return '<button class="'+(S.room===r[0]?'':'o')+'" data-a="r_room" data-v="'+r[0]+'">'+esc(r[1])+'</button> '}).join('')+'</p>'+
 '<div class="card"><textarea id="r_post" placeholder="Write a post"></textarea> <button class="mt6" data-a="r_send">Post</button></div>'+
 P.slice().reverse().map(function(p){var i=p[4],f=S.flags.indexOf(i)>-1;return '<div class="card mt6"><b>'+esc(p[1])+'</b><p>'+esc(p[2])+'</p><button class="o" data-a="r_like" data-i="'+i+'">👍 '+(p[3]+(S.likes[i]?1:0))+'</button> '+(f?'<span class="warn">Reported, a moderator will review</span>':'<button class="o" data-a="r_flag" data-i="'+i+'">Report</button>')+'</div>'}).join('')+
 (S.flags.length?'<div class="card mt14 wb"><h3>Moderator queue ('+S.flags.length+')</h3><p class="small">Nothing is deleted automatically. A person decides.</p></div>':'')},
help:function(S,esc){fresh(S);var q=S.fq.toLowerCase(),F=FAQ.filter(function(f){return !q||(f[0]+' '+f[1]).toLowerCase().indexOf(q)>-1});
 var now=Date.now();
 return '<h2>Help</h2><div class="grid"><div class="card"><h3>Instant answers</h3><input id="r_fq" data-a="r_fq" placeholder="Type a few words, like refund" value="'+esc(S.fq)+'">'+F.map(function(f){return '<div class="mt6"><b>'+esc(f[0])+'</b><div class="small">'+esc(f[1])+'</div></div>'}).join('')+(F.length?'':'<p class="small">No instant answer. Ask a person on the right.</p>')+'</div>'+
 '<div class="card"><h3>Talk to a person</h3><select id="r_how"><option>Chat</option><option>Voice call</option><option>WhatsApp</option></select><input id="r_topic" class="mt6" placeholder="What do you need help with?"><button class="mt6" data-a="r_ticket">Ask a person</button><p class="small">Reply target: 30 minutes in working hours (Dubai time).</p></div>'+
 '<div class="card"><h3>Report a bug</h3><select id="r_where">'+window.SUITE_ROOMS.tabs.concat([['lms','Learn'],['ems','Earn'],['market','Marketplace'],['other','Other']]).map(function(t){return '<option>'+esc(t[1].replace(/^\S+ /,''))+'</option>'}).join('')+'</select><textarea id="r_what" class="mt6" placeholder="What happened? What did you expect?"></textarea><button class="mt6" data-a="r_bug">Send bug report</button></div></div>'+
 ((S.tickets.length||S.bugs.length)?'<div class="card mt14"><h3>My tickets</h3>'+S.tickets.map(function(t){var m=Math.floor((now-t[3])/60000),late=m>30&&!t[4];return '<div class="row"><span class="grow"><b>'+esc(t[0])+'</b> · '+esc(t[1])+' · '+esc(t[2])+'</span>'+(t[4]?'<span class="ok">Answered (demo)</span>':'<span class="'+(late?'bad':'warn')+'">Waiting '+m+' min</span> <button class="o" data-a="r_ans" data-v="'+esc(t[0])+'">Mark answered</button>')+'</div>'}).join('')+
 S.bugs.map(function(b){return '<div class="row"><span class="grow"><b>'+esc(b[0])+'</b> · bug in '+esc(b[1])+': '+esc(b[2])+'</span><span class="warn">Logged</span></div>'}).join('')+'</div>':'')},
mis:function(S,esc){fresh(S);var D=window.SUITE;
 var bal=S.ledger.reduce(function(x,l){return x+l[1]},0),avg=Math.round(S.skills.reduce(function(a,b){return a+b},0)/S.skills.length),
  ord=Object.keys(S.orders).length,rel=Object.keys(S.orders).filter(function(k){return S.orders[k]>=3}).length,done=S.tasks.filter(function(t){return t[1]===2}).length,
  open=S.tickets.filter(function(t){return !t[4]}).length,steps=Object.keys(S.steps||{}).reduce(function(a,k){return a+S.steps[k].length},0);
 var K=[['Learning','Average skill',avg+' / 100',avg],['Learning','Minutes studied today',S.mins+' of '+S.goal,Math.min(100,S.mins/S.goal*100)],['Learning','Certificates claimed',S.certs.length,S.certs.length*20],
  ['Earning','Wallet balance','$'+bal.toFixed(2),Math.min(100,bal)],['Marketplace','Orders started / released',ord+' / '+rel,ord?rel/ord*100:0],
  ['Workplace','Tasks done',done+' of '+S.tasks.length,done/S.tasks.length*100],['Career','Steps ticked',steps,Math.min(100,steps*5)],
  ['Learning','Lessons started / finished',LES().length+' / '+LES().filter(function(l){return l.done}).length,LES().length?LES().filter(function(l){return l.done}).length/LES().length*100:0],
  ['Learning','Lesson questions answered',LES().reduce(function(a,l){return a+l.answered},0),Math.min(100,LES().reduce(function(a,l){return a+l.answered},0)*10)],
  ['Help','Open tickets',open,open?100:0,'r'],['Help','Bug reports',S.bugs.length,Math.min(100,S.bugs.length*20)],['Community','Posts / reports',S.posts.length+' / '+S.flags.length,Math.min(100,S.posts.length*10)],
  ['Calendar','Sessions joined',Object.keys(S.rsvp).filter(function(k){return S.rsvp[k]}).length+' of '+SESS.length,Object.keys(S.rsvp).filter(function(k){return S.rsvp[k]}).length/SESS.length*100]];if(window.SUITE_PULSE_EXTRA&&window.SUITE_CFG&&window.SUITE_CFG.tabs.indexOf('crm')>-1)K=K.concat(window.SUITE_PULSE_EXTRA(S));(window.SUITE_CFG?window.SUITE_CFG.tabs:[]).forEach(function(t){var f=window['SUITE_PULSE_'+t];if(typeof f==='function')try{K=K.concat(f(S)||[])}catch(e){}})
 return '<h2>Pulse (MIS)</h2><p class="s">One page for the manager. Every number comes from the other rooms of this demo, so you can change a room and watch it move here.</p><div class="ov"><table><tr><th>Area</th><th>Measure</th><th>Now</th><th>Bar</th></tr>'+
 K.map(function(k){return '<tr><td>'+esc(k[0])+'</td><td>'+esc(k[1])+'</td><td><b>'+esc(String(k[2]))+'</b></td><td>'+'<div class="bar '+(k[4]||'')+'"><i data-w="'+Math.max(0,Math.min(100,Math.round(k[3])))+'"></i></div></td></tr>'}).join('')+'</table></div>'+
 '<p class="small">'+(open?'<span class="bad">Action: '+open+' help ticket(s) waiting.</span> ':'')+(S.flags.length?'<span class="warn">Action: '+S.flags.length+' community report(s) to review.</span>':'')+'</p>'}},
acts:{
r_rsvp:function(S,b){fresh(S);S.rsvp[+b.dataset.i]=!S.rsvp[+b.dataset.i]},
r_ics:function(S,b){var s=SESS[+b.dataset.i],u=URL.createObjectURL(new Blob([ics(s)],{type:'text/calendar'})),a=document.createElement('a');a.href=u;a.download='session-'+(+b.dataset.i+1)+'.ics';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},1000);return false},
r_name:function(S){var v=document.getElementById('r_nm').value.trim();if(v)S.myName=v.slice(0,60)},
r_claim:function(S,b){fresh(S);var d=new Date().toISOString().slice(0,10),c=code(S.myName+'|'+b.dataset.v+'|'+d);S.certs.push([S.myName,b.dataset.v,d,c])},
r_verify:function(S,b,esc){var v=document.getElementById('r_vc').value.trim().toUpperCase(),hit=(S.certs||[]).filter(function(c){return c[3]===v})[0];
 S.vres=hit?'<span class="ok">✔ Valid: '+esc(hit[0])+', '+esc(hit[1])+', '+esc(hit[2])+'</span>':'<span class="bad">Not found. Check the code and try again.</span>'},
r_print:function(){window.print();return false},
r_room:function(S,b){S.room=b.dataset.v},
r_send:function(S){fresh(S);var t=document.getElementById('r_post').value.trim();if(t)S.posts.push([S.room,'You',t.slice(0,500),0])},
r_like:function(S,b){fresh(S);S.likes[+b.dataset.i]=!S.likes[+b.dataset.i]},
r_flag:function(S,b){fresh(S);if(S.flags.indexOf(+b.dataset.i)<0)S.flags.push(+b.dataset.i)},
r_ticket:function(S){fresh(S);var t=document.getElementById('r_topic').value.trim();if(t)S.tickets.push(['T-'+(1001+S.tickets.length),document.getElementById('r_how').value,t.slice(0,200),Date.now(),0])},
r_ans:function(S,b){(S.tickets||[]).forEach(function(t){if(t[0]===b.dataset.v)t[4]=1})},
r_bug:function(S){fresh(S);var w=document.getElementById('r_what').value.trim();if(w)S.bugs.push(['B-'+(501+S.bugs.length),document.getElementById('r_where').value,w.slice(0,300)])}
},
input:{r_fq:function(S,b){S.fq=b.value}}
};
})();
