// People desk room: onboarding checklist, leave requests (maker-checker), who-does-what grid. Brand-neutral, demo data only.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var STAFF=[['Demo Staff 1','Team lead','India'],['Demo Staff 2','Trainer','UAE'],['Demo Staff 3','Office admin','Canada'],['Demo Staff 4','Sales helper','India'],['Demo Staff 5','Support agent','UAE'],['Demo Staff 6','Designer','Canada']];
var STEPS=['Contract signed','ID checked','Laptop given','Accounts set up','Safety induction','Code of conduct read','Buddy assigned','30-day check-in'];
var TASKS=['Pay staff each month','Run new joiner day','Plan the team calendar','Keep safety records','Answer leave questions'];
var TYPES=['Annual','Sick','Personal'],YEAR=20,ROLES=['','R','A','C','I'];
var OFF={UAE:[5,6],India:[0],Canada:[0]},OFFT={UAE:'Friday and Saturday',India:'Sunday',Canada:'Sunday'};
function today(){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dubai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}catch(e){return new Date().toISOString().slice(0,10)}}
function init(S){if(!S.people)S.people={n:3,ln:1,msg:'',
 joiners:[{id:1,name:'Demo Staff 5',role:'Support agent',done:[1,1,1,0,0,0,0,0]},{id:2,name:'Demo Staff 6',role:'Designer',done:[1,0,0,0,0,0,0,0]}],
 leave:[],raci:[[2,1,3,4,0,0],[1,2,0,3,1,0],[3,0,1,0,4,0],[0,2,1,4,0,3],[2,0,1,0,2,4]]};return S.people}
function staff(n){var r=null;STAFF.forEach(function(s){if(s[0]===n)r=s});return r}
function country(n){var s=staff(n);return s?s[2]:'India'}
function days(f,t,c){var a=Date.parse(f+'T00:00:00Z'),b=Date.parse(t+'T00:00:00Z'),off=OFF[c]||[0],n=0;if(!(a<=b))return 0;
 for(var d=a,k=0;d<=b&&k<400;d+=864e5,k++)if(off.indexOf(new Date(d).getUTCDay())<0)n++;return n}
function used(P,n){return P.leave.reduce(function(a,l){return a+(l.who===n&&l.st==='Approved'?l.days:0)},0)}
function pct(j){return Math.round(j.done.filter(Boolean).length/STEPS.length*100)}
function aCount(P,t){return P.raci[t].filter(function(v){return v===2}).length}
function v(id){var e=document.getElementById(id);return e?e.value.trim():''}
R.tabs.push(['people','👥 People desk (staff)']);
R.compare.push(['People desk','people','Staff onboarding, leave and roles','HR suites with onboarding lists, leave approval and role charts','D: 8-step joiner checklist, leave with country weekends and maker-checker approval, R/A/C/I grid with checks','Leave days follow each country\'s weekend, the person who asks can never approve, and tasks with no clear owner turn red']);
R.views.people=function(S,esc){var P=init(S),me=today();
 var h='<h2>People desk (staff)</h2><p class="s">A small HR desk for the team. Demo staff only. Nothing is sent anywhere; it stays in this browser.</p>'+(P.msg?'<p class="bad">'+esc(P.msg)+'</p>':'');
 h+='<div class="card"><h3>1. New joiner checklist</h3>'+P.joiners.map(function(j){var p=pct(j);return '<div class="card mt6"><div class="row"><b class="grow">'+esc(j.name)+'</b><span class="small">'+esc(j.role)+'</span></div><div class="row"><span class="grow">'+p+'% done</span><div class="bar'+(p<50?' w':'')+'"><i data-w="'+p+'"></i></div></div>'+
  STEPS.map(function(s,k){return '<label class="row"><input type="checkbox" class="chk" data-a="pp_step" data-i="'+j.id+'" data-j="'+k+'"'+(j.done[k]?' checked':'')+'><span class="grow">'+s+'</span></label>'}).join('')+'</div>'}).join('')+
  '<div class="row mt14"><input id="pp_jn" placeholder="New joiner name"> <input id="pp_jr" placeholder="Role"> <button data-a="pp_join">Add new joiner</button></div></div>';
 h+='<div class="card mt14"><h3>2. Leave requests</h3><p class="small">Rule: days off are counted without the weekend. UAE staff: Friday and Saturday are weekend. India and Canada staff: Sunday is weekend. Each person has '+YEAR+' days a year. The manager who approves must be a different person from the one who asks.</p>'+
  '<div class="row"><select id="pp_who">'+STAFF.map(function(s){return '<option>'+s[0]+'</option>'}).join('')+'</select> <select id="pp_ty">'+TYPES.map(function(t){return '<option>'+t+'</option>'}).join('')+'</select></div>'+
  '<div class="row mt6"><span class="small">From</span> <input type="date" id="pp_f" value="'+me+'"> <span class="small">To</span> <input type="date" id="pp_t" value="'+me+'"> <button data-a="pp_ask">Ask for leave</button></div>'+
  '<div class="mt14">'+(P.leave.length?P.leave.slice().reverse().map(function(l){return '<div class="card mt6"><div class="row"><b class="grow">'+esc(l.who)+' · '+esc(l.type)+'</b><span class="pill">'+(l.st==='Waiting'?'Waiting':l.st)+'</span></div><div class="small">'+esc(l.f)+' to '+esc(l.t)+' · <b>'+l.days+'</b> working day(s) · weekend for '+esc(country(l.who))+': '+OFFT[country(l.who)]+'</div>'+
   (l.st==='Waiting'?'<div class="row mt6"><input id="pp_m'+l.id+'" placeholder="Manager name"> <button class="g" data-a="pp_ok" data-i="'+l.id+'">Approve</button> <button class="o" data-a="pp_no" data-i="'+l.id+'">Reject</button></div>':'<div class="small">'+esc(l.st)+' by '+esc(l.by)+'</div>')+'</div>'}).join(''):'<p class="small">No leave requests yet.</p>')+'</div>'+
  '<h4 class="mt14">Balance ('+YEAR+' days a year)</h4>'+STAFF.map(function(s){var u=used(P,s[0]),left=YEAR-u;return '<div class="row"><span class="grow">'+s[0]+' <span class="small">('+s[1]+', '+s[2]+')</span></span><b class="'+(left<5?'warn':'ok')+'">'+left+' left</b><span class="small">'+u+' used</span></div>'}).join('')+'</div>';
 h+='<div class="card mt14"><h3>3. Who does what</h3><p class="small">R = does the work. A = owns it (only one per task). C = asked first. I = kept informed. A task turns red if it has no A or more than one A.</p><div class="ov"><table><tr><th>Task</th>'+STAFF.map(function(s){return '<th>'+s[0]+'</th>'}).join('')+'<th>Check</th></tr>'+
  TASKS.map(function(t,i){var a=aCount(P,i),okA=a===1;return '<tr><td class="'+(okA?'':'bad')+'">'+t+'</td>'+STAFF.map(function(s,k){return '<td><select data-a="pp_raci" data-i="'+i+'" data-j="'+k+'">'+ROLES.map(function(r,x){return '<option value="'+x+'"'+(P.raci[i][k]===x?' selected':'')+'>'+(r||'-')+'</option>'}).join('')+'</select></td>'}).join('')+
  '<td>'+(okA?'<span class="ok">OK</span>':'<span class="bad">'+(a?'More than one A':'No A')+'</span>')+'</td></tr>'}).join('')+'</table></div></div>';
 return h};
var A=R.acts;
function find(P,id){var r=null;P.leave.forEach(function(l){if(l.id===id)r=l});return r}
A.pp_step=function(S,b){var P=init(S),id=+b.dataset.i,k=+b.dataset.j;P.joiners.forEach(function(j){if(j.id===id&&k>=0&&k<STEPS.length)j.done[k]=b.checked?1:0});P.msg=''};
A.pp_join=function(S){var P=init(S),n=v('pp_jn'),r=v('pp_jr');if(!n){P.msg='Type the new joiner name.';return}
 P.joiners.push({id:P.n++,name:n.slice(0,60),role:(r||'New joiner').slice(0,60),done:[0,0,0,0,0,0,0,0]});P.msg=''};
A.pp_ask=function(S){var P=init(S),w=v('pp_who'),f=v('pp_f'),t=v('pp_t'),ty=v('pp_ty');if(!staff(w)||TYPES.indexOf(ty)<0){P.msg='Pick a person and a type.';return}
 var d=days(f,t,country(w));if(!/^\d{4}-\d\d-\d\d$/.test(f)||!/^\d{4}-\d\d-\d\d$/.test(t)||f>t){P.msg='Pick a start date on or before the end date.';return}
 if(!d){P.msg='Those dates are all weekend days. Nothing to ask for.';return}
 P.leave.push({id:P.ln++,who:w,type:ty,f:f,t:t,days:d,st:'Waiting',by:''});P.msg=''};
function decide(S,b,st){var P=init(S),l=find(P,+b.dataset.i),m=v('pp_m'+b.dataset.i);if(!l||l.st!=='Waiting')return false;
 if(!m){P.msg='Type the manager name first.';return}
 if(m.toLowerCase()===l.who.toLowerCase()){P.msg='Not allowed: the person who asked cannot approve or reject their own leave.';return}
 if(st==='Approved'&&used(P,l.who)+l.days>YEAR){P.msg='Not enough balance: '+l.who+' has '+(YEAR-used(P,l.who))+' days left.';return}
 l.st=st;l.by=m.slice(0,60);P.msg=''}
A.pp_ok=function(S,b){return decide(S,b,'Approved')};
A.pp_no=function(S,b){return decide(S,b,'Rejected')};
A.pp_raci=function(S,b){var P=init(S),i=+b.dataset.i,k=+b.dataset.j,x=+b.value;if(!(i>=0&&i<TASKS.length&&k>=0&&k<STAFF.length&&x>=0&&x<ROLES.length))return false;P.raci[i][k]=x;P.msg=''};
window.SUITE_PULSE_people=function(S){var P=init(S),avg=P.joiners.length?Math.round(P.joiners.reduce(function(a,j){return a+pct(j)},0)/P.joiners.length):0,w=P.leave.filter(function(l){return l.st==='Waiting'}).length;
 return [['People','Onboarding done (average)',avg+'%',avg,avg<50?'w':''],['People','Leave requests waiting',w,Math.min(100,w*20),w?'w':'']]};
})();
