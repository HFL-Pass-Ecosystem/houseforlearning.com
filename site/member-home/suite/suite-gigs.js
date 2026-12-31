// Gigs room: small paid tasks after learning a skill. Brand-neutral, demo data only.
// Poster pays price + 20% admin on top; earner receives the full price. Bank transfer or UPI only.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var ST=['Open','Applied','Accepted','Delivered','Paid'],MIN=40;
var SEED=[['Check a work site for safety','Safety basics',30,2],['Label a drawing for a small job','Reading drawings',25,2],['Write a short job report','Reporting',20,1],['Fill a simple online form for a shop','Digital basics',15,1],['Make a safety poster list','Safety basics',22,2],['Set up a shared online folder','Digital basics',28,3]];
function init(S){if(!S.gigs)S.gigs={f:'all',n:7,list:SEED.map(function(g,i){return {id:i+1,title:g[0],skill:g[1],pay:g[2],hrs:g[3],poster:'Demo Poster '+'ABCDEF'.charAt(i),st:0,note:''}})};
 if(!Array.isArray(S.ledger))S.ledger=[]}
function skills(){return (window.SUITE&&window.SUITE.skills)||[]}
function level(S,name){var k=-1;skills().forEach(function(s,i){if(s[0]===name)k=i});return k<0||!S.skills||typeof S.skills[k]!=='number'?0:S.skills[k]}
function money(n){return '$'+n.toFixed(2)}
function mine(g){return g.poster==='You'||g.st>0}
function find(S,b){var id=+b.dataset.i,r=null;S.gigs.list.forEach(function(g){if(g.id===id)r=g});return r}
R.tabs.push(['gigs','🧰 Gigs (learn and earn)']);
R.compare.push(['Gigs','gigs','Small paid tasks','Freelance task boards','D: six demo gigs, skill match, apply, accept, deliver, paid into wallet','Learn the skill first, then earn; poster pays 20% admin on top, you keep the full price']);
R.views.gigs=function(S,esc){init(S);var G=S.gigs,L=G.list.filter(function(g){return G.f==='all'||(G.f==='can'&&g.st===0&&g.poster!=='You'&&level(S,g.skill)>=MIN)||(G.f==='mine'&&mine(g))});
 var paid=G.list.filter(function(g){return g.st===4&&g.poster!=='You'});
 return '<h2>Gigs (learn and earn)</h2><p class="s">Small paid tasks. You need skill '+MIN+'% or more to apply. The poster pays the price plus 20% admin on top. You receive the full price. Pay by bank transfer or UPI only. Refunds within 14 days. No auto-renew. Demo only.</p>'+
 '<div class="row">'+[['all','All'],['can','I can do now'],['mine','Mine']].map(function(f){return '<button class="'+(G.f===f[0]?'':'o')+'" data-a="gg_f" data-v="'+f[0]+'">'+f[1]+'</button>'}).join(' ')+'</div>'+
 '<div class="grid mt14">'+(L.length?L.map(function(g){var lv=level(S,g.skill),ok=lv>=MIN,own=g.poster==='You',fee=g.pay*0.2,a;
  if(own&&g.st===0)a='<span class="small">Your gig. You cannot apply to it.</span>';
  else if(g.st===0)a=ok?'<button data-a="gg_apply" data-i="'+g.id+'">Apply</button>':'<button class="o" data-a="gg_learn">Learn first</button>';
  else if(g.st===1)a='<button class="o" data-a="gg_accept" data-i="'+g.id+'">Demo poster accepts</button>';
  else if(g.st===2)a='<input id="gg_note'+g.id+'" placeholder="Short delivery note"> <button data-a="gg_deliver" data-i="'+g.id+'">Deliver</button>';
  else if(g.st===3)a='<div class="small">Note: '+esc(g.note)+'</div><button class="g" data-a="gg_pay" data-i="'+g.id+'">Poster pays (demo)</button>';
  else a='<span class="ok">Paid. '+money(g.pay)+' added to your wallet.</span>';
  return '<div class="card"><h3>'+esc(g.title)+'</h3><div class="small">Posted by '+esc(g.poster)+' · '+g.hrs+' hours · Status: <b>'+ST[g.st]+'</b></div>'+
  '<div class="small">Skill match: '+esc(g.skill)+' <b class="'+(ok?'ok':'warn')+'">'+lv+'%</b> '+(ok?'(you can apply)':'(need '+MIN+'%)')+'</div>'+
  '<div class="small">Price '+money(g.pay)+' + 20% admin '+money(fee)+' = poster pays <b>'+money(g.pay+fee)+'</b></div><div class="small">You receive: <b>'+money(g.pay)+'</b> (full price)</div><div class="mt6">'+a+'</div></div>'}).join(''):'<div class="card">No gigs here yet.</div>')+'</div>'+
 '<div class="card mt14"><h3>Post a gig</h3><input id="gg_t" placeholder="Gig title"><select id="gg_s" class="mt6">'+skills().map(function(s){return '<option>'+esc(s[0])+'</option>'}).join('')+'</select><div class="row mt6"><input id="gg_p" class="w80" placeholder="Pay (USD)"> <input id="gg_h" class="w80" placeholder="Hours"> <button data-a="gg_post">Post gig</button></div><p class="small">If you post, you pay the price plus 20% admin on top.</p></div>'+
 '<p class="small">Gigs paid: <b>'+paid.length+'</b> · Total earned: <b>'+money(paid.reduce(function(a,g){return a+g.pay},0))+'</b></p>'};
var A=R.acts;
A.gg_f=function(S,b){init(S);S.gigs.f=b.dataset.v};
A.gg_learn=function(S){S.tab='lms'};
A.gg_apply=function(S,b){init(S);var g=find(S,b);if(g&&g.st===0&&g.poster!=='You'&&level(S,g.skill)>=MIN)g.st=1;else return false};
A.gg_accept=function(S,b){init(S);var g=find(S,b);if(g&&g.st===1)g.st=2};
A.gg_deliver=function(S,b){init(S);var g=find(S,b),e=document.getElementById('gg_note'+b.dataset.i),t=e?e.value.trim():'';if(!g||g.st!==2||!t)return false;g.note=t.slice(0,200);g.st=3};
A.gg_pay=function(S,b){init(S);var g=find(S,b);if(!g||g.st!==3)return false;g.st=4;S.ledger.push(['Gig paid: '+g.title+' (full price; poster paid 20% admin on top)',g.pay])};
A.gg_post=function(S){init(S);var t=document.getElementById('gg_t').value.trim(),p=parseFloat(document.getElementById('gg_p').value),h=parseFloat(document.getElementById('gg_h').value);
 if(!t||!(p>0)||!(h>0))return false;S.gigs.list.push({id:S.gigs.n++,title:t.slice(0,80),skill:document.getElementById('gg_s').value,pay:Math.min(5000,p),hrs:Math.min(200,h),poster:'You',st:0,note:''})};
window.SUITE_PULSE_gigs=function(S){init(S);var p=S.gigs.list.filter(function(g){return g.st===4&&g.poster!=='You'}),t=p.reduce(function(a,g){return a+g.pay},0);
 return [['Gigs','Gigs paid',p.length,Math.min(100,p.length*20)],['Gigs','Total earned from gigs',money(t),Math.min(100,t/2)]]};
})();
