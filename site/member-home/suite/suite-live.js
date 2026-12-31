// Live class room: trainer and learners on one screen (demo, no video). Brand-neutral, demo data only.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var MIN=60000,LATE=5,DEMO=[['Demo Learner A',1],['Demo Learner B',8],['Demo Learner C',null],['Demo Learner D',2],['Demo Learner E',12]];
function init(S){if(!S.live||typeof S.live!=='object')S.live={role:'learner',on:false,start:0,me:null,hand:false,hands:[],speak:'',qs:[],n:1,poll:null,brk:0,past:[],last:null};return S.live}
function dt(ms){try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dubai',hour:'2-digit',minute:'2-digit'}).format(new Date(ms))}catch(e){return new Date(ms).toISOString().slice(11,16)}}
function day(ms){try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dubai',day:'numeric',month:'short',year:'numeric'}).format(new Date(ms))}catch(e){return new Date(ms).toISOString().slice(0,10)}}
function roll(L){var r=DEMO.map(function(d){return {name:d[0],st:d[1]==null?'absent':d[1]>LATE?'late':'present',at:d[1]==null?'':dt(L.start+d[1]*MIN)}});
 r.push({name:'You',st:L.me?(L.me.late?'late':'present'):'absent',at:L.me?dt(L.me.at):''});return r}
function sorted(L){return L.qs.slice().sort(function(a,b){return (a.done-b.done)||(b.up-a.up)||(a.id-b.id)})}
function bars(P,esc){var t=P.v.reduce(function(a,x){return a+x},0)||1;return P.o.map(function(o,i){var p=Math.round(P.v[i]/t*100);return '<div class="row"><span class="grow">'+esc(o)+(P.mine===i?' <span class="pill">your vote</span>':'')+'</span><b>'+P.v[i]+'</b></div><div class="bar"><i data-w="'+p+'"></i></div>'}).join('')}
function top(P){if(!P)return 'No poll';var k=0;P.v.forEach(function(x,i){if(x>P.v[k])k=i});return P.q+': '+P.o[k]+' ('+P.v[k]+' votes)'}
R.tabs.push(['live','🎥 Live class']);
R.compare.push(['Live','live','Live class','Video class tools with attendance, hand raise, Q&A and polls','D: check-in with late mark (Dubai time), hands queue, upvoted questions, one-vote poll with live bars, break timer, class summary','Attendance, questions and poll result saved together as one class record; works even without video']);
R.views.live=function(S,esc){var L=init(S),T=L.role==='trainer',now=Date.now(),h='';
 h+='<h2>Live class</h2><p class="s">One screen for the trainer and learners. Demo only: no video, nothing is sent anywhere. Times are Dubai time. Late means more than '+LATE+' minutes after the start.</p>';
 h+='<div class="row"><button class="'+(T?'o':'')+'" data-a="lv_role" data-v="learner">I am a learner</button> <button class="'+(T?'':'o')+'" data-a="lv_role" data-v="trainer">I am the trainer</button></div>';
 h+='<div class="card mt14"><b>'+(L.on?'<span class="ok">Class is live</span> · started '+dt(L.start)+' (Dubai)':'<span class="warn">Class has not started</span>')+'</b>'+(L.brk>now?'<div class="warn">Break until '+dt(L.brk)+' (Dubai) · about '+Math.ceil((L.brk-now)/MIN)+' min left</div>':'')+'</div>';
 if(!L.on){h+=T?'<div class="card mt14"><h3>Start class</h3><button class="g" data-a="lv_start" data-v="0">Start class now</button> <button class="o" data-a="lv_start" data-v="10">Start (demo: started 10 min ago)</button></div>':'<div class="card mt14">Wait for the trainer to start the class.</div>'}
 else if(!T){var P=L.poll;
  h+='<div class="grid mt14"><div class="card"><h3>Check in</h3>'+(L.me?'<span class="'+(L.me.late?'warn':'ok')+'">Checked in at '+dt(L.me.at)+(L.me.late?' (late)':' (on time)')+'</span>':'<button class="g" data-a="lv_in">I\'m here</button>')+
  '<h3 class="mt14">Hand</h3>'+(L.hand?'<span class="pill">Your hand is up</span> <button class="o" data-a="lv_hand">Lower hand</button>':'<button data-a="lv_hand">Raise hand</button>')+(L.speak==='You'?'<div class="ok mt6">Trainer says: your turn to speak.</div>':'')+'</div>';
  h+='<div class="card"><h3>Live poll</h3>'+(!P?'<span class="small">No poll right now.</span>':'<b>'+esc(P.q)+'</b>'+(P.mine<0&&P.open?'<div class="mt6">'+P.o.map(function(o,i){return '<button class="o" data-a="lv_vote" data-i="'+i+'">'+esc(o)+'</button>'}).join(' ')+'</div>':'<div class="mt6">'+bars(P,esc)+'</div>'))+'</div></div>';
  h+='<div class="card mt14"><h3>Questions</h3><div class="row"><input id="lv_q" class="grow" placeholder="Ask a question"> <button data-a="lv_ask">Ask</button></div>'+sorted(L).map(function(q){return '<div class="row mt6"><span class="grow">'+esc(q.t)+'<br><span class="small">'+esc(q.by)+' · '+q.up+' votes'+(q.done?' · <span class="ok">answered</span>':'')+'</span></span>'+(q.by==='You'||q.mine||q.done?'':'<button class="o" data-a="lv_up" data-i="'+q.id+'">▲ Upvote</button>')+'</div>'}).join('')+'</div>'}
 else{var r=roll(L),P2=L.poll;
  h+='<div class="grid mt14"><div class="card"><h3>Attendance</h3>'+r.map(function(x){return '<div class="row"><span class="grow">'+esc(x.name)+(x.at?' <span class="small">'+x.at+'</span>':'')+'</span><span class="'+(x.st==='present'?'ok':x.st==='late'?'warn':'bad')+'">'+x.st+'</span></div>'}).join('')+'<p class="small">'+r.filter(function(x){return x.st!=='absent'}).length+' of '+r.length+' here</p></div>';
  h+='<div class="card"><h3>Hands ('+L.hands.length+' waiting)</h3>'+(L.speak?'<div class="ok">Speaking now: '+esc(L.speak)+'</div>':'')+(L.hands.length?'<ol>'+L.hands.map(function(n){return '<li>'+esc(n)+'</li>'}).join('')+'</ol><button data-a="lv_take">Take next hand</button>':'<p class="small">No hands up.</p>')+
  '<h3 class="mt14">Break timer</h3>'+(L.brk>now?'<p>Break until <b>'+dt(L.brk)+'</b> (Dubai)</p><button class="o" data-a="lv_brk" data-v="0">End break</button>':'<button class="o" data-a="lv_brk" data-v="5">Start 5-minute break</button>')+'</div></div>';
  h+='<div class="card mt14"><h3>Live poll</h3>'+(P2?'<b>'+esc(P2.q)+'</b> <span class="small">'+(P2.open?'open':'closed')+'</span><div class="mt6">'+bars(P2,esc)+'</div>'+(P2.open?'<button class="o mt6" data-a="lv_close">Close poll</button>':''):'')+
  '<div class="mt6"><input id="lv_pq" placeholder="Poll question"><div class="row mt6">'+[1,2,3,4].map(function(i){return '<input id="lv_o'+i+'" class="w80" placeholder="Option '+i+'">'}).join(' ')+'</div><button class="mt6" data-a="lv_poll">Launch poll (2 to 4 options)</button></div></div>';
  h+='<div class="card mt14"><h3>Questions</h3>'+(L.qs.length?sorted(L).map(function(q){return '<div class="row mt6"><span class="grow">'+esc(q.t)+'<br><span class="small">'+esc(q.by)+' · '+q.up+' votes</span></span>'+(q.done?'<span class="ok">Answered</span>':'<button class="g" data-a="lv_done" data-i="'+q.id+'">Mark answered</button>')+'</div>'}).join(''):'<p class="small">No questions yet.</p>')+'</div>';
  h+='<p class="mt14"><button class="o" data-a="lv_end">End class and save summary</button></p>'}
 if(L.last)h+='<div class="card mt14"><h3>Last class summary</h3><p>'+esc(L.last.d)+' · started '+esc(L.last.s)+' (Dubai)</p><p>Attended: <b>'+L.last.a+' of '+L.last.t+'</b> ('+L.last.pct+'%) · Questions: <b>'+L.last.q+'</b> ('+L.last.qa+' answered)</p><p>Poll result: <b>'+esc(L.last.p)+'</b></p></div>';
 h+='<div class="card mt14"><h3>Past classes ('+L.past.length+')</h3>'+(L.past.length?L.past.map(function(c){return '<div class="row small"><span class="grow">'+esc(c.d)+' '+esc(c.s)+'</span><span>'+c.a+'/'+c.t+' here · '+c.q+' questions</span></div>'}).join(''):'<p class="small">No classes held yet.</p>')+'</div>';
 return h};
var A=R.acts;
function q(S,b){var id=+b.dataset.i,r=null;init(S).qs.forEach(function(x){if(x.id===id)r=x});return r}
A.lv_role=function(S,b){init(S).role=b.dataset.v==='trainer'?'trainer':'learner'};
A.lv_start=function(S,b){var L=init(S);if(L.on)return false;L.on=true;L.start=Date.now()-(+b.dataset.v||0)*MIN;L.me=null;L.hand=false;L.speak='';L.brk=0;L.poll=null;
 L.hands=['Demo Learner B','Demo Learner D'];L.qs=[{id:L.n++,by:'Demo Learner A',t:'Can you show the first step again?',up:2,done:false,mine:false},{id:L.n++,by:'Demo Learner D',t:'Will the slides be shared?',up:1,done:false,mine:false}]};
A.lv_in=function(S){var L=init(S);if(!L.on||L.me)return false;var t=Date.now();L.me={at:t,late:t-L.start>LATE*MIN}};
A.lv_hand=function(S){var L=init(S);if(!L.on)return false;L.hand=!L.hand;L.hands=L.hands.filter(function(n){return n!=='You'});if(L.hand)L.hands.push('You')};
A.lv_ask=function(S){var L=init(S),e=document.getElementById('lv_q'),t=e?e.value.trim():'';if(!L.on||!t)return false;L.qs.push({id:L.n++,by:'You',t:t.slice(0,200),up:0,done:false,mine:false})};
A.lv_up=function(S,b){var x=q(S,b);if(!x||x.by==='You'||x.mine||x.done)return false;x.up++;x.mine=true};
A.lv_vote=function(S,b){var P=init(S).poll,i=+b.dataset.i;if(!P||!P.open||P.mine>=0||!(i>=0&&i<P.o.length))return false;P.v[i]++;P.mine=i};
A.lv_poll=function(S){var L=init(S),g=function(id){var e=document.getElementById(id);return e?e.value.trim():''},qt=g('lv_pq'),o=[1,2,3,4].map(function(i){return g('lv_o'+i).slice(0,60)}).filter(Boolean);
 if(!L.on||!qt||o.length<2)return false;L.poll={q:qt.slice(0,120),o:o,v:o.map(function(x,i){return DEMO.filter(function(d,k){return d[1]!=null&&k%o.length===i}).length}),mine:-1,open:true}};
A.lv_close=function(S){var P=init(S).poll;if(!P||!P.open)return false;P.open=false};
A.lv_take=function(S){var L=init(S);if(!L.hands.length)return false;L.speak=L.hands.shift();if(L.speak==='You')L.hand=false};
A.lv_done=function(S,b){var x=q(S,b);if(!x||x.done)return false;x.done=true};
A.lv_brk=function(S,b){var L=init(S);if(!L.on)return false;L.brk=b.dataset.v==='5'?Date.now()+5*MIN:0};
A.lv_end=function(S){var L=init(S);if(!L.on)return false;var r=roll(L),a=r.filter(function(x){return x.st!=='absent'}).length;
 L.last={d:day(L.start),s:dt(L.start),a:a,t:r.length,pct:Math.round(a/r.length*100),q:L.qs.length,qa:L.qs.filter(function(x){return x.done}).length,p:top(L.poll)};
 L.past.unshift(L.last);L.past=L.past.slice(0,50);L.on=false;L.hands=[];L.hand=false;L.speak='';L.qs=[];L.poll=null;L.brk=0;L.me=null};
window.SUITE_PULSE_live=function(S){var L=init(S),n=L.past.length,avg=n?Math.round(L.past.reduce(function(s,c){return s+c.pct},0)/n):0;
 return [['Live class','Classes held',n,Math.min(100,n*20)],['Live class','Average attendance',avg+'%',avg,avg<50?'r':avg<75?'w':'']]};
})();
