// Mentors room: book a 30-minute session with a demo mentor. Brand-neutral, demo data only.
// Times are set in Dubai time (UTC+4, no daylight saving) and also shown in the viewer's own time.
// Paid sessions: price + 20% admin on top. Pay by bank transfer or UPI only. Nothing is sent anywhere.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var H=3600000,DXB=4*H,DAYS=7;
var M=[{id:1,name:'Demo Mentor Asha',topics:['Site safety','Career planning'],langs:'English, Hindi',r0:4.7,n0:12,price:0,from:10,to:13},
 {id:2,name:'Demo Mentor Omar',topics:['Reading drawings','Interview practice'],langs:'English, Arabic',r0:4.5,n0:8,price:25,from:14,to:17},
 {id:3,name:'Demo Mentor Lina',topics:['Digital basics','CV review'],langs:'English, Tagalog',r0:4.8,n0:20,price:15,from:18,to:21},
 {id:4,name:'Demo Mentor Ravi',topics:['Maths for trades','Reporting'],langs:'English, Malayalam',r0:4.3,n0:5,price:0,from:8,to:11}];
function init(S){if(!S.mentor||!Array.isArray(S.mentor.bk))S.mentor={sel:1,bk:[],n:1,slot:0,re:0,msg:''};return S.mentor}
function mby(id){var r=null;M.forEach(function(m){if(m.id===+id)r=m});return r}
function bby(T,id){var r=null;T.bk.forEach(function(k){if(k.id===+id)r=k});return r}
function money(n){return '$'+n.toFixed(2)}
function fmt(t,tz,o){o.hour12=false;if(tz)o.timeZone=tz;try{return new Intl.DateTimeFormat('en-GB',o).format(new Date(t))}catch(e){delete o.timeZone;return new Intl.DateTimeFormat('en-GB',o).format(new Date(t))}}
function dDay(t){return fmt(t,'Asia/Dubai',{weekday:'short',day:'numeric',month:'short'})}
function dTime(t){return fmt(t,'Asia/Dubai',{hour:'2-digit',minute:'2-digit'})}
function yTime(t){return fmt(t,'',{weekday:'short',hour:'2-digit',minute:'2-digit'})}
function myZone(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'your time'}catch(e){return 'your time'}}
// Slots for the next 7 days from the mentor's Dubai working hours (30 minutes each).
function slots(m){var now=Date.now(),d=new Date(now+DXB),out=[],k,h;
 for(k=0;k<DAYS;k++){var day=[];for(h=m.from*2;h<m.to*2;h++){var t=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+k,0,h*30)-DXB;if(t>now)day.push(t)}if(day.length)out.push(day)}return out}
function other(m,t){return Math.floor(t/1800000+m.id*3)%5===0}// demo: booked by someone else
function live(k){return k.st==='up'}
function taken(T,m,t,skip){return other(m,t)||T.bk.some(function(k){return live(k)&&k.m===m.id&&k.t===t&&k.id!==skip})}
function rating(S,m){var T=init(S),s=m.r0*m.n0,n=m.n0;T.bk.forEach(function(k){if(k.m===m.id&&k.stars){s+=k.stars;n++}});return [(s/n).toFixed(1),n]}
function cost(m){return m.price?money(m.price)+' + 20% admin '+money(m.price*0.2)+' = <b>'+money(m.price*1.2)+'</b> · Pay by bank or UPI':'<b class="ok">Free</b>'}
R.tabs.push(['mentor','🧑‍💼 Mentors']);
R.compare.push(['Mentors','mentor','1-to-1 mentoring','Mentor booking sites: profiles, calendars, reviews','D: four demo mentors, 7 days of 30-minute slots in Dubai time and your time, book, reschedule, cancel, rate','Taken slots greyed out, fair 24-hour cancel rule, free mentors, paid ones show 20% admin on top and bank or UPI only']);
R.views.mentor=function(S,esc){var T=init(S),m=mby(T.sel)||M[0],re=T.re?bby(T,T.re):null;
 var h='<h2>Mentors</h2><p class="s">Book a 30-minute session with a demo mentor. Times are in Dubai time, with your time ('+esc(myZone())+') shown too. Paid mentors: price plus 20% admin on top, pay by bank transfer or UPI only. Refunds within 14 days. No auto-renew. Demo only, nothing is sent.</p>';
 if(T.msg)h+='<div class="card" id="mt_msg">'+esc(T.msg)+'</div>';
 h+='<div class="grid mt14">'+M.map(function(x){var r=rating(S,x),rv=T.bk.filter(function(k){return k.m===x.id&&k.stars});
  return '<div class="card"><h3>'+esc(x.name)+'</h3><div class="small">Topics: '+esc(x.topics.join(', '))+'</div><div class="small">Languages: '+esc(x.langs)+'</div>'+
  '<div class="small">Rating: <b id="mt_r'+x.id+'">'+r[0]+' ★</b> ('+r[1]+' reviews) · Hours: '+x.from+':00-'+x.to+':00 Dubai</div><div class="small">30 minutes: '+cost(x)+'</div>'+
  rv.map(function(k){return '<div class="small">'+'★'.repeat(k.stars)+' '+esc(k.comment||'')+'</div>'}).join('')+
  '<div class="mt6"><button class="'+(x.id===m.id?'':'o')+'" data-a="mt_pick" data-i="'+x.id+'">'+(x.id===m.id?'Showing times':'See times')+'</button></div></div>'}).join('')+'</div>';
 h+='<div class="card mt14" id="mt_slots"><h3>'+(re?'Pick a new time for your session with ':'Free times: ')+esc(m.name)+'</h3><p class="small">Each button: Dubai time, then your time. Greyed out = already booked.</p>'+
  (re?'<p class="small warn">Rescheduling. Your old slot frees up when you pick a new one. <button class="o" data-a="mt_recx">Stop rescheduling</button></p>':'')+
  slots(m).map(function(day){return '<div class="row"><b class="w80">'+dDay(day[0])+'</b>'+day.map(function(t){var tk=taken(T,m,t,re?re.id:0),on=T.slot===t&&!re;
   return '<button class="'+(on?'g':'o')+'" data-a="mt_slot" data-v="'+t+'"'+(tk?' disabled title="Booked"':'')+'>'+dTime(t)+' <span class="small">('+yTime(t)+')</span></button>'}).join(' ')+'</div>'}).join('')+'</div>';
 if(T.slot&&!re&&T.slot>Date.now()&&!taken(T,m,T.slot))h+='<div class="card mt14" id="mt_form"><h3>Book '+esc(m.name)+'</h3><p class="small">'+dDay(T.slot)+' '+dTime(T.slot)+' Dubai · '+yTime(T.slot)+' your time · 30 minutes · '+cost(m)+'</p>'+
  '<select id="mt_topic">'+m.topics.map(function(t){return '<option>'+esc(t)+'</option>'}).join('')+'</select><input id="mt_note" class="mt6" maxlength="200" placeholder="Short note for the mentor (what you need help with)"><div class="mt6"><button class="g" data-a="mt_book">Book this session</button></div></div>';
 var B=T.bk.slice().sort(function(a,b){return a.t-b.t});
 h+='<div class="card mt14" id="mt_my"><h3>My bookings</h3>'+(B.length?B.map(function(k){var x=mby(k.m),a='',st;
  if(k.st==='up'){st='<span class="pill">Upcoming</span>';a='<button class="o" data-a="mt_re" data-i="'+k.id+'">Reschedule</button> <button class="o" data-a="mt_cancel" data-i="'+k.id+'">Cancel</button> <button data-a="mt_done" data-i="'+k.id+'">Mark as done (demo)</button>'}
  else if(k.st==='cancel')st='<span class="pill">Cancelled</span> '+(k.late?'<span class="warn">Late cancel: less than 24 hours before the session.</span>':'<span class="ok">Free cancel (more than 24 hours before).</span>');
  else{st='<span class="pill">Done</span>';a=k.stars?'<span class="ok">You rated '+'★'.repeat(k.stars)+'</span> <span class="small">'+esc(k.comment||'')+'</span>':
   '<div class="row"><select id="mt_s'+k.id+'" class="w80">'+[5,4,3,2,1].map(function(n){return '<option value="'+n+'">'+n+' ★</option>'}).join('')+'</select><input id="mt_c'+k.id+'" class="grow" maxlength="200" placeholder="Short comment"><button data-a="mt_rate" data-i="'+k.id+'">Save rating</button></div>'}
  return '<div class="task"><b>'+esc(x.name)+'</b> · '+esc(k.topic)+' · '+dDay(k.t)+' '+dTime(k.t)+' Dubai ('+yTime(k.t)+' your time) '+st+(k.note?'<div class="small">Note: '+esc(k.note)+'</div>':'')+'<div class="mt6">'+a+'</div></div>'}).join(''):'<p class="small">No bookings yet. Pick a mentor and a free time above.</p>')+'</div>';
 return h};
var A=R.acts;
A.mt_pick=function(S,b){var T=init(S);if(!mby(b.dataset.i))return false;T.sel=+b.dataset.i;T.slot=0;T.msg=''};
A.mt_slot=function(S,b){var T=init(S),m=mby(T.sel),t=+b.dataset.v,re=T.re?bby(T,T.re):null;if(!m||!(t>Date.now())||taken(T,m,t,re?re.id:0))return false;
 if(re){re.t=t;T.re=0;T.slot=0;T.msg='Moved to '+dDay(t)+' '+dTime(t)+' Dubai. Your old slot is free again.';return}T.slot=t;T.msg=''};
A.mt_book=function(S){var T=init(S),m=mby(T.sel),t=T.slot,tp=document.getElementById('mt_topic'),nt=document.getElementById('mt_note');
 if(!m||!t||t<=Date.now()||taken(T,m,t))return false;
 T.bk.push({id:T.n++,m:m.id,t:t,topic:(tp&&m.topics.indexOf(tp.value)>-1?tp.value:m.topics[0]),note:nt?nt.value.trim().slice(0,200):'',st:'up',late:false,stars:0,comment:'',price:m.price});
 T.slot=0;T.msg='Booked with '+m.name+'.'+(m.price?' Please pay '+money(m.price*1.2)+' by bank transfer or UPI (demo).':' This session is free.')};
A.mt_re=function(S,b){var T=init(S),k=bby(T,b.dataset.i);if(!k||k.st!=='up')return false;T.re=k.id;T.sel=k.m;T.slot=0;T.msg=''};
A.mt_recx=function(S){init(S).re=0};
A.mt_cancel=function(S,b){var T=init(S),k=bby(T,b.dataset.i);if(!k||k.st!=='up')return false;k.st='cancel';k.late=k.t-Date.now()<24*H;if(T.re===k.id)T.re=0;
 T.msg=k.late?'Cancelled. Late cancel note: this was less than 24 hours before the session.':'Cancelled for free (more than 24 hours before).'+(k.price?' Refund by bank or UPI within 14 days.':'')};
A.mt_done=function(S,b){var T=init(S),k=bby(T,b.dataset.i);if(!k||k.st!=='up')return false;k.st='done';if(T.re===k.id)T.re=0;T.msg='Marked as done. Please rate your mentor.'};
A.mt_rate=function(S,b){var T=init(S),k=bby(T,b.dataset.i),s=document.getElementById('mt_s'+b.dataset.i),c=document.getElementById('mt_c'+b.dataset.i),n=s?+s.value:0;
 if(!k||k.st!=='done'||k.stars||!(n>=1&&n<=5))return false;k.stars=Math.round(n);k.comment=c?c.value.trim().slice(0,200):'';T.msg='Thank you. Your rating is saved.'};
window.SUITE_PULSE_mentor=function(S){var T=init(S),u=T.bk.filter(live).length,d=T.bk.filter(function(k){return k.st==='done'}).length;
 return [['Mentors','Upcoming bookings',u,Math.min(100,u*25)],['Mentors','Sessions done',d,Math.min(100,d*25)]]};
})();
