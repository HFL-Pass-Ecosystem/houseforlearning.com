// Refer and reward room: invite demo friends, earn points, turn points into wallet credit. Brand-neutral, demo data only.
// Nothing is sent anywhere. Rewards are demo points; 10 points = $5 wallet credit. No self-referral rewards.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var ST=['Invited','Joined','First course paid'],PTS=[0,1,6],ME='me@demo.invalid',LV=[['Bronze',0],['Silver',10],['Gold',25]];
function init(S){if(!S.refer)S.refer={n:1,pts:0,cashed:0,list:[],msg:'',bad:0};if(!Array.isArray(S.ledger))S.ledger=[]}
function code(S){return String(S.ref||'DEMO-REF1')}
function share(S){return 'Join me for short skill courses. Use my code '+code(S)+' when you sign up. (Demo only)'}
function earned(S){return S.refer.list.reduce(function(a,f){return a+PTS[f.st]},0)}
function level(p){var k=0;LV.forEach(function(l,i){if(p>=l[1])k=i});return k}
function find(S,b){var id=+b.dataset.i,r=null;S.refer.list.forEach(function(f){if(f.id===id)r=f});return r}
function say(S,m,bad){S.refer.msg=m;S.refer.bad=bad?1:0}
R.tabs.push(['refer','🎁 Refer and reward']);
R.compare.push(['Refer','refer','Referral rewards','Invite links, points and reward tiers','D: share code, demo invites move Invited to Joined to First course paid, points, levels, points to wallet credit','Clear points rules, no self-referral rewards, credit lands in your own wallet']);
R.views.refer=function(S,esc){init(S);var F=S.refer,tot=earned(S),lv=level(tot),nx=LV[lv+1],pct=nx?(tot-LV[lv][1])/(nx[1]-LV[lv][1])*100:100;
 return '<h2>Refer and reward</h2><p class="s">Invite friends with your code. When a friend joins you get 1 point. When they pay for their first course you get 5 more points. Turn 10 points into $5 wallet credit. Demo only: nothing is sent.</p>'+
 (F.msg?'<p class="'+(F.bad?'bad':'ok')+'" id="rf_msg">'+esc(F.msg)+'</p>':'')+
 '<div class="grid"><div class="card"><h3>My code</h3><p>Your code: <b id="rf_code">'+esc(code(S))+'</b></p><textarea id="rf_text" class="mw" readonly rows="3">'+esc(share(S))+'</textarea><div class="row mt6"><button data-a="rf_copy">Copy</button> <span class="small" id="rf_copied"></span></div></div>'+
 '<div class="card"><h3>My points</h3><p>Points now: <b id="rf_pts">'+(tot-F.cashed)+'</b> · Earned in total: <b>'+tot+'</b></p><p>Level: <b class="pill">'+LV[lv][0]+'</b></p>'+
 '<div class="bar"><i data-w="'+Math.round(Math.max(0,Math.min(100,pct)))+'"></i></div><p class="small">'+(nx?(nx[1]-tot)+' more points to '+nx[0]+'.':'Top level reached.')+' Levels: Bronze 0, Silver 10, Gold 25.</p>'+
 '<button class="g" data-a="rf_cash"'+(tot-F.cashed<10?' disabled':'')+'>Turn points into wallet credit</button><p class="small">10 points = $5. Needs 10 points or more.</p></div></div>'+
 '<div class="card mt14"><h3>Invite a friend (demo)</h3><div class="row"><input id="rf_name" class="grow" placeholder="Friend name"> <input id="rf_mail" class="grow" placeholder="friend@example.invalid"> <button data-a="rf_add">Add invite</button></div><p class="small">Use a made-up email ending .invalid.</p></div>'+
 '<div class="card mt14"><h3>My invites</h3>'+(F.list.length?F.list.map(function(f){var a=f.st===0?'<button class="o" data-a="rf_join" data-i="'+f.id+'">Friend joins (demo)</button>':f.st===1?'<button class="o" data-a="rf_paid" data-i="'+f.id+'">First course paid (demo)</button>':'<span class="ok">Done. 6 points earned.</span>';
  return '<div class="row task"><span class="grow"><b>'+esc(f.name)+'</b> <span class="small">'+esc(f.mail)+'</span><br><span class="small">Status: <b>'+ST[f.st]+'</b> · '+PTS[f.st]+' points</span></span>'+a+'</div>'}).join(''):'<p class="small">No invites yet.</p>')+'</div>'+
 '<p class="small mt14">Fair use: no rewards for referring yourself. Each email can be invited once. Points have no cash value outside your wallet. Payouts go by bank transfer or UPI only.</p>'};
var A=R.acts;
A.rf_copy=function(S,b){var t=document.getElementById('rf_text'),o=document.getElementById('rf_copied');function sel(){if(t){t.focus();t.select()}if(o)o.textContent='Text selected. Press copy on your keyboard.'}
 try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t?t.value:'').then(function(){if(o)o.textContent='Copied.'},sel);else sel()}catch(e){sel()}return false};
A.rf_add=function(S){init(S);var n=(document.getElementById('rf_name').value||'').trim(),m=(document.getElementById('rf_mail').value||'').trim().toLowerCase();
 if(!n){say(S,'Please type a name.',1);return}
 if(!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(m)){say(S,'That email does not look right.',1);return}
 if(m===ME){say(S,'You cannot refer yourself. No rewards for self-referral.',1);return}
 if(!/\.invalid$/.test(m)){say(S,'Demo only: please use an email ending .invalid.',1);return}
 if(S.refer.list.some(function(f){return f.mail===m})){say(S,'This friend is already on your list.',1);return}
 S.refer.list.push({id:S.refer.n++,name:n.slice(0,60),mail:m.slice(0,80),st:0});say(S,'Invite added for '+n.slice(0,60)+'.')};
A.rf_join=function(S,b){init(S);var f=find(S,b);if(!f||f.st!==0)return false;f.st=1;say(S,f.name+' joined. +1 point.')};
A.rf_paid=function(S,b){init(S);var f=find(S,b);if(!f||f.st!==1)return false;f.st=2;say(S,f.name+' paid for a first course. +5 points.')};
A.rf_cash=function(S){init(S);if(earned(S)-S.refer.cashed<10)return false;S.refer.cashed+=10;S.ledger.push(['Referral reward',5]);say(S,'10 points turned into $5 wallet credit.')};
window.SUITE_PULSE_refer=function(S){init(S);var j=S.refer.list.filter(function(f){return f.st>0}).length,p=earned(S)-S.refer.cashed;
 return [['Refer','Friends joined',j,Math.min(100,j*20),''],['Refer','Points now',p,Math.min(100,p*4),p>=10?'':'w']]};
})();
