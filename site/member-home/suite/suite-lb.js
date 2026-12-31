// Projects lab room: team projects, milestones in order, submit, peer review. Demo data only, nothing is sent anywhere.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var CRIT=['Clear','Correct','Safe','Useful'];
var SEED=[['Safety check of a demo workshop',2,['List the hazards','Check the exits and signs','Check tools and guards','Write the safety report'],['Demo Asha','Demo Ben']],
 ['Draw a small room wiring plan',4,['Measure the room','Draw the layout','Mark sockets and switches','Check the plan with a mentor'],['Demo Chen','Demo Dana','Demo Eli']],
 ['Customer care script',1,['Write the greeting','List common questions','Write calm replies','Practise with a partner'],['Demo Fay']]];
function init(S){if(!S.lab)S.lab={ps:SEED.map(function(s){return mk(s[0],s[1],s[2],s[3])})};return S.lab}
function mk(t,lv,ms,mem){return {t:t,lv:lv,ms:ms,n:0,mem:mem,sum:'',sub:0,dr:[3,3,3,3],rev:null}}
function avg(r){return r.reduce(function(a,x){return a+x},0)/r.length}
function pass(p){return !!p.rev&&avg(p.rev)>=2.5}
R.tabs.push(['lb','🧪 Projects lab']);
R.compare.push(['Projects lab','lb','Team project-based learning','Project courses with milestones and peer review','D: teams of up to 4, milestones in order, submit, 4-point peer review with a pass mark','Learn by making a real thing with others; passing a project leads to a certificate']);
R.views.lb=function(S,esc){var L=init(S);
 return '<h2>Projects lab (demo)</h2><p class="s">Join a team, tick milestones in order, submit your work, then a peer reviews it. Average 2.5 or more passes. Demo names only.</p>'+
 L.ps.map(function(p,i){var me=p.mem.indexOf('You')>=0,pct=Math.round(p.n/p.ms.length*100),h='<div class="card mt14"><h3>'+esc(p.t)+' <span class="pill">L'+p.lv+'</span>'+(pass(p)?' <span class="pill ok">Passed</span>':'')+'</h3>'+
  '<div class="small">Team ('+p.mem.length+'/4): '+p.mem.map(esc).join(', ')+'</div><div class="bar"><i data-w="'+pct+'"></i></div><div class="small">'+p.n+' of '+p.ms.length+' milestones done</div>'+
  p.ms.map(function(m,k){var d=k<p.n;return '<div class="task row"><span class="grow">'+(d?'<span class="ok">Done</span> ':'')+esc(m)+'</span>'+(k===p.n&&me?'<button class="g" data-a="lb_tick" data-i="'+i+'">Tick</button>':'')+'</div>'}).join('')+
  '<div class="mt6">'+(me?'<button class="o" data-a="lb_leave" data-i="'+i+'">Leave team</button>':(p.mem.length<4?'<button data-a="lb_join" data-i="'+i+'">Join team</button>':'<span class="small warn">Team is full</span>'))+'</div>';
  if(p.n===p.ms.length&&!p.sub)h+='<div class="mt14"><textarea id="lb_sum'+i+'" placeholder="Short summary of your work"></textarea><button class="mt6" data-a="lb_submit" data-i="'+i+'">Submit work</button></div>';
  if(p.sub){h+='<div class="mt14"><b>Submitted work</b><div class="small">'+esc(p.sum)+'</div></div>';
   if(!p.rev)h+='<div class="mt14"><b>Peer review</b>'+CRIT.map(function(c,j){return '<label class="row"><span class="grow">'+c+'</span><select data-a="lb_score" data-i="'+i+'" data-j="'+j+'">'+[1,2,3,4].map(function(n){return '<option'+(p.dr[j]===n?' selected':'')+'>'+n+'</option>'}).join('')+'</select></label>'}).join('')+'<button class="mt6" data-a="lb_review" data-i="'+i+'">Send review</button></div>';
   else h+='<div class="mt14"><b>Review</b><div class="small">'+CRIT.map(function(c,j){return c+' '+p.rev[j]}).join(' · ')+'</div><div>Average score: <b>'+avg(p.rev).toFixed(2)+'</b> · '+(pass(p)?'<span class="ok">Pass</span></div><div class="ok small">Ready for certificate</div>':'<span class="bad">Not yet (needs 2.5)</span></div>')+'</div>'}
  return h+'</div>'}).join('')+
 '<div class="card mt14"><h3>Start my own project</h3><input id="lb_title" placeholder="Project title"><select id="lb_lv" class="mt6">'+[1,2,3,4,5,6,7].map(function(n){return '<option value="'+n+'">Level L'+n+'</option>'}).join('')+'</select><textarea id="lb_ms" class="mt6" placeholder="3 or 4 milestones, one per line"></textarea><button class="mt6" data-a="lb_new">Start project</button></div>'};
var A=R.acts;
A.lb_join=function(S,b){var p=init(S).ps[+b.dataset.i];if(p.mem.length>=4||p.mem.indexOf('You')>=0)return false;p.mem.push('You')};
A.lb_leave=function(S,b){var p=init(S).ps[+b.dataset.i];p.mem=p.mem.filter(function(m){return m!=='You'})};
A.lb_tick=function(S,b){var p=init(S).ps[+b.dataset.i];if(p.mem.indexOf('You')<0||p.n>=p.ms.length)return false;p.n++};
A.lb_submit=function(S,b){var i=+b.dataset.i,p=init(S).ps[i],t=document.getElementById('lb_sum'+i).value.trim();if(!t||p.n<p.ms.length)return false;p.sum=t.slice(0,300);p.sub=1};
A.lb_score=function(S,b){init(S).ps[+b.dataset.i].dr[+b.dataset.j]=+b.value;return false};
A.lb_review=function(S,b){var p=init(S).ps[+b.dataset.i];if(!p.sub||p.rev)return false;p.rev=p.dr.slice()};
A.lb_new=function(S){var L=init(S),t=document.getElementById('lb_title').value.trim(),ms=document.getElementById('lb_ms').value.split('\n').map(function(x){return x.trim().slice(0,80)}).filter(Boolean).slice(0,4);
 if(!t||ms.length<3)return false;L.ps.push(mk(t.slice(0,80),+document.getElementById('lb_lv').value,ms,['You']))};
window.SUITE_PULSE_lb=function(S){var L=init(S),j=L.ps.filter(function(p){return p.mem.indexOf('You')>=0}).length,ok=L.ps.filter(pass).length;
 return [['Projects lab','Projects joined',j+' / '+L.ps.length,j/L.ps.length*100],['Projects lab','Projects passed',ok,Math.min(100,ok*34),ok?'':'w']]};
})();
