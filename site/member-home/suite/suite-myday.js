// My day room: morning summary built live from other rooms (read-only), top 3, close my day, notifications. Demo only.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
function init(S){var m=S.myday;if(!m)m=S.myday={top:[],days:[],read:{}};m.top=m.top||[];m.days=m.days||[];m.read=m.read||{};return m}
function arr(x){return Array.isArray(x)?x:[]}
function obj(x){return x&&typeof x==='object'?x:{}}
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dubai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function lines(S){var n=function(a){return a.length},box=arr(S.box),
 due=n(box.filter(function(x){return +x<3})),rs=obj(S.rsvp),
 sess=n(Object.keys(rs).filter(function(k){return rs[k]})),
 tk=n(arr(S.tickets).filter(function(t){return t&&!t[4]})),
 pay=n(arr(S.orders2).filter(function(o){return o&&o.step===2})),
 lead=n(arr(S.leads).filter(function(l){return l&&l[3]<2&&(l[4]||0)>=2})),
 task=n(arr(S.tasks).filter(function(t){return t&&t[1]!==2}));
 return [['Lessons to practise',due,'lms','Open Learn'],['Day streak',(+S.streak||0)+' days','lms','Open Learn'],
 ['Minutes today',(+S.mins||0)+' of '+(+S.goal||0),'lms','Open Learn'],['Sessions you will join',sess,'cal','Open Calendar'],
 ['Help tickets still open',tk,'help','Open Help'],['Orders waiting for payment check',pay,'erp','Open ERP'],
 ['Leads waiting 2+ days',lead,'crm','Open CRM'],['Tasks not done',task,'work','Open Workplace']]}
function notes(S){var o=[];arr(S.certs).forEach(function(c){if(c&&c[1])o.push(['cert:'+c[1],'Certificate claimed: '+c[1]])});
 arr(S.tickets).forEach(function(t){if(t&&t[4])o.push(['tk:'+t[0],'Ticket '+t[0]+' answered'])});
 arr(S.orders2).forEach(function(x,i){if(x&&x.step>=3)o.push(['pay:'+i,'Payment verified for order O-'+(2001+i)])});
 if((+S.streak||0)>=3)o.push(['streak:'+S.streak,'Streak of '+S.streak+' days. Keep going.']);
 if(S.mins>0&&S.mins>=S.goal)o.push(['goal:'+(S.goal||0),'Daily minutes goal reached']);return o}
R.tabs.push(['myday','☀️ My day']);
R.compare.push(['My day','myday','Daily home page','Dashboard home, to-do list, notification bell','D: live morning summary from the other rooms, top 3 for today, close-my-day note with history, notifications with unread count','One calm page that tells you what matters today and lets you end the day with a note']);
R.views.myday=function(S,esc){var m=init(S),t=m.top,full=t.length>=3,ns=notes(S),unread=ns.filter(function(n){return !m.read[n[0]]}).length,d=today(),closed=m.days.some(function(x){return x.d===d}),
 doneN=t.filter(function(x){return x.done}).length;
 return '<h2>My day</h2><p class="s">Today in Dubai: <b>'+esc(d)+'</b>. This page only reads the other rooms. Nothing is sent anywhere.</p>'+
 '<div class="card"><h3>Morning summary</h3>'+lines(S).map(function(l){return '<div class="row"><span class="grow">'+esc(l[0])+': <b>'+esc(String(l[1]))+'</b></span><button class="o" data-a="md_go" data-v="'+l[2]+'">Go</button></div>'}).join('')+'</div>'+
 '<div class="grid mt14"><div class="card"><h3>Top 3 for today ('+t.length+' of 3)</h3>'+(t.length?t.map(function(x,i){return '<label class="row"><input type="checkbox" class="chk" data-a="md_tick" data-i="'+i+'"'+(x.done?' checked':'')+'><span class="grow">'+esc(x.t)+'</span></label>'}).join(''):'<p class="small">Nothing yet. Add up to 3 things that matter most.</p>')+
 (full?'<p class="warn small">You have 3. Finish one first. Keep it small.</p>':'<div class="row mt6"><input id="md_in" class="grow" placeholder="One important thing"><button data-a="md_add">Add</button></div>')+
 '<p class="small">Done: <b>'+doneN+'</b> of '+t.length+'</p></div>'+
 '<div class="card"><h3>Close my day</h3><p class="small">'+(closed?'<span class="ok">Today is closed. You can close again to update it.</span>':'Count what you did and write one line.')+'</p><input id="md_ref" placeholder="One line: how did today go?"><button class="g mt6" data-a="md_close">Close my day</button>'+
 '<h4 class="mt14">Past days</h4>'+(m.days.length?m.days.slice().reverse().map(function(x){return '<div class="small"><b>'+esc(x.d)+'</b> · done '+x.done+', not done '+x.left+(x.note?' · '+esc(x.note):'')+'</div>'}).join(''):'<p class="small">No closed days yet.</p>')+'</div></div>'+
 '<div class="card mt14"><h3>Notifications ('+unread+' unread)</h3>'+(ns.length?ns.map(function(n){return '<div class="row"><span class="grow">'+(m.read[n[0]]?'':'<b>New</b> · ')+esc(n[1])+'</span></div>'}).join('')+'<p><button class="o mt6" data-a="md_read">Mark all read</button></p>':'<p class="small">No notifications yet. Claim a certificate or get a ticket answered.</p>')+'</div>'};
var A=R.acts;
A.md_go=function(S,b){S.tab=b.dataset.v};
A.md_add=function(S){var m=init(S),i=document.getElementById('md_in'),v=i?i.value.trim():'';if(!v||m.top.length>=3)return false;m.top.push({t:v.slice(0,100),done:0})};
A.md_tick=function(S,b){var m=init(S),x=m.top[+b.dataset.i];if(!x)return false;x.done=b.checked?1:0};
A.md_close=function(S){var m=init(S),i=document.getElementById('md_ref'),d=today(),done=m.top.filter(function(x){return x.done}).length,e={d:d,done:done,left:m.top.length-done,note:(i?i.value.trim():'').slice(0,160)};
 var k=-1;m.days.forEach(function(x,j){if(x.d===d)k=j});if(k>-1)m.days[k]=e;else m.days.push(e);m.days.sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:0})};
A.md_read=function(S){var m=init(S);notes(S).forEach(function(n){m.read[n[0]]=1})};
window.SUITE_PULSE_myday=function(S){var m=init(S),dn=m.top.filter(function(x){return x.done}).length;return [['My day','Top 3 done today',dn+' of '+m.top.length,m.top.length?dn/m.top.length*100:0],['My day','Days closed',m.days.length,Math.min(100,m.days.length*10)]]};
})();
