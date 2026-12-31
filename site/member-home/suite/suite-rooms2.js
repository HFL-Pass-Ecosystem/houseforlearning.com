// More Suite rooms: CRM (staff), ERP (staff), Profile and member ID card. Brand-neutral, demo data only.
// Rules shown: payments by bank transfer or UPI only; 20% admin charge shown on top; 14-day refund; no auto-renew.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var STAGES=['New','Contacted','Proposal','Won','Lost'];
var LEADS=[['Demo Lead A','Course enquiry','Web form',0],['Demo Lead B','Team training','Referral',1],['Demo Lead C','Membership','Event',2],['Demo Lead D','Career coaching','Web form',0],['Demo Lead E','Course enquiry','WhatsApp',3]];
var PLANS=[['Monthly plan A',39],['Monthly plan B',79],['Yearly membership',5]];
var OSTEPS=['Ordered','Invoice sent','Payment ref received','Payment verified','Delivered'];
var ORDERS=[['Demo Buyer 1',0,1],['Demo Buyer 2',1,3],['Demo Buyer 3',2,4]];
var VARK=[['V','Seeing (pictures, maps)'],['A','Hearing (talk, audio)'],['R','Reading and writing'],['K','Doing (hands-on)']];
function init(S){if(!S.leads)S.leads=LEADS.map(function(l){return l.slice().concat([0])});S.notes2=S.notes2||{};
 if(!S.orders2)S.orders2=ORDERS.map(function(o,i){return {who:o[0],plan:o[1],step:o[2],ref:o[2]>=2?'UPI-DEMO-'+(4100+i):'',d:Date.now()-o[2]*86400000,refund:0}});
 S.prof=S.prof||{lang:'English',tz:'Asia/Dubai',vark:'K',read:0,phone:0,email:1};S.mid=S.mid||('M-'+(100000+Math.floor(Math.random()*900000)))}
function money(n){return '$'+n.toFixed(2)}
function price(p){var b=PLANS[p][1];return [b,b*0.2,b*1.2]}
R.tabs.push(['crm','🤝 CRM (staff)'],['erp','🧾 ERP (staff)'],['profile','🪪 Profile and ID']);
R.compare.push(
 ['CRM','crm','Leads and follow-ups','Sales pipeline','D: five stages, follow-up due flags, notes, source of each lead','Every lead gets an instant reply first; staff see who is waiting longest'],
 ['ERP','erp','Orders, invoices, payments','Order and billing system','D: order steps from invoice to delivery, bank/UPI reference check by a second person, 14-day refund window','Price with the 20% admin charge shown on top before anyone agrees; no auto-renew'],
 ['Profile','profile','Profile and member ID','Profile page, badges','D: member ID card, referral code, learning style (seeing, hearing, reading, doing), read-aloud','Pages adapt to how you learn; voice and typing both work'] );
R.views.crm=function(S,esc){init(S);var now=Date.now();
 return '<h2>CRM (staff only, demo)</h2><p class="s">Move each lead along. A lead waiting 2+ days in New or Contacted is flagged. Demo names only.</p><div class="ov"><div class="cols c5">'+STAGES.map(function(st,c){return '<div class="col"><h4>'+st+' ('+S.leads.filter(function(l){return l[3]===c}).length+')</h4>'+
 S.leads.map(function(l,i){if(l[3]!==c)return '';var age=l[4]||0,late=c<2&&age>=2;return '<div class="task"><b>'+esc(l[0])+'</b><div class="small">'+esc(l[1])+' · '+esc(l[2])+'</div>'+(late?'<div class="bad small">Waiting '+age+' days</div>':'')+(S.notes2[i]?'<div class="small">Note: '+esc(S.notes2[i])+'</div>':'')+
  '<div class="mt6">'+(c>0?'<button class="o" data-a="c_mv" data-i="'+i+'" data-v="'+(c-1)+'">←</button> ':'')+(c<4?'<button class="o" data-a="c_mv" data-i="'+i+'" data-v="'+(c+1)+'">→</button> ':'')+'<button class="o" data-a="c_age" data-i="'+i+'">+1 day</button></div></div>'}).join('')+'</div>'}).join('')+'</div></div>'+
 '<div class="grid mt14"><div class="card"><h3>Add a lead</h3><input id="c_name" placeholder="Name (demo)"><input id="c_need" class="mt6" placeholder="What they need"><select id="c_src" class="mt6"><option>Web form</option><option>WhatsApp</option><option>Referral</option><option>Event</option></select><button class="mt6" data-a="c_add">Add lead</button></div>'+
 '<div class="card"><h3>Add a note</h3><select id="c_who">'+S.leads.map(function(l,i){return '<option value="'+i+'">'+esc(l[0])+'</option>'}).join('')+'</select><input id="c_note" class="mt6" placeholder="Called, will decide Friday"><button class="mt6" data-a="c_note">Save note</button></div></div>'};
R.views.erp=function(S,esc){init(S);var o=S.orders2;
 return '<h2>ERP (staff only, demo)</h2><p class="s">Payments by bank transfer or UPI only. A second person verifies each payment reference (maker and checker). Refunds within 14 days. No auto-renew.</p>'+
 '<div class="card"><h3>New order</h3><div class="row"><input id="e_who" class="grow" placeholder="Buyer name (demo)"><select id="e_plan" class="mw">'+PLANS.map(function(p,i){var x=price(i);return '<option value="'+i+'">'+esc(p[0])+' · '+money(x[0])+' + '+money(x[1])+' admin = '+money(x[2])+'</option>'}).join('')+'</select><button data-a="e_add">Create order</button></div></div>'+
 '<div class="ov mt14"><table><tr><th>Order</th><th>Buyer</th><th>Plan and total</th><th>Step</th><th>Next action</th></tr>'+o.map(function(x,i){var p=price(x.plan),days=Math.floor((Date.now()-x.d)/86400000),canRefund=x.step>=3&&days<=14&&!x.refund;
  var act=x.refund?'<span class="warn">Refunded</span>':x.step===0?'<button data-a="e_next" data-i="'+i+'">Send invoice</button>':x.step===1?'<input id="e_ref'+i+'" class="w80" placeholder="UPI or bank ref"> <button data-a="e_ref" data-i="'+i+'">Save ref</button>':x.step===2?'<button class="g" data-a="e_next" data-i="'+i+'">Verify payment (checker)</button>':x.step===3?'<button data-a="e_next" data-i="'+i+'">Mark delivered</button>':'<span class="ok">Done</span>';
  return '<tr><td>O-'+(2001+i)+'</td><td>'+esc(x.who)+'</td><td>'+esc(PLANS[x.plan][0])+'<br><b>'+money(p[2])+'</b> <span class="small">('+money(p[0])+' + '+money(p[1])+')</span></td><td>'+esc(OSTEPS[x.step])+(x.ref?'<div class="small">Ref: '+esc(x.ref)+'</div>':'')+'</td><td>'+act+(canRefund?' <button class="o" data-a="e_refund" data-i="'+i+'">Refund (day '+days+' of 14)</button>':'')+'</td></tr>'}).join('')+'</table></div>'+
 '<p class="small">Collected (verified, not refunded): <b>'+money(o.filter(function(x){return x.step>=3&&!x.refund}).reduce(function(a,x){return a+price(x.plan)[2]},0))+'</b> · Admin share: <b>'+money(o.filter(function(x){return x.step>=3&&!x.refund}).reduce(function(a,x){return a+price(x.plan)[1]},0))+'</b></p>'};
R.views.profile=function(S,esc){init(S);var P=S.prof,ref=(S.ref||'DEMO-REF1');
 return '<h2>Profile and member ID</h2><div class="grid"><div class="card idc"><div class="small">Member ID card (demo)</div><h3>'+esc(S.myName||'Demo Member')+'</h3><div>ID: <b>'+esc(S.mid)+'</b></div><div class="small">Referral code: <b>'+esc(ref)+'</b> · Learns best by: <b>'+esc(VARK.filter(function(v){return v[0]===P.vark})[0][1])+'</b></div><div class="small">Email checked: '+(P.email?'<span class="ok">yes</span>':'<span class="warn">not yet</span>')+' · Phone checked: '+(P.phone?'<span class="ok">yes</span>':'<span class="warn">not yet</span>')+'</div>'+(P.phone?'':'<p><button class="o" data-a="p_phone">Check my phone (demo)</button></p>')+'</div>'+
 '<div class="card"><h3>How I learn best</h3>'+VARK.map(function(v){return '<label class="row"><input type="radio" name="vk" class="chk" data-a="p_vark" data-v="'+v[0]+'"'+(P.vark===v[0]?' checked':'')+'> <span class="grow">'+esc(v[1])+'</span></label>'}).join('')+'<label class="row"><input type="checkbox" class="chk" data-a="p_read"'+(P.read?' checked':'')+'> <span class="grow">Read pages aloud to me</span></label>'+(P.read?'<button class="o" data-a="p_say">Read my card aloud</button>':'')+'</div>'+
 '<div class="card"><h3>Language and time</h3><select id="p_lang" data-a="p_lang">'+['English','हिन्दी','ಕನ್ನಡ','العربية','Français'].map(function(l){return '<option'+(P.lang===l?' selected':'')+'>'+l+'</option>'}).join('')+'</select><select id="p_tz" class="mt6" data-a="p_tz">'+['Asia/Dubai','Asia/Kolkata','America/Toronto','Europe/London'].map(function(z){return '<option'+(P.tz===z?' selected':'')+'>'+z+'</option>'}).join('')+'</select><p class="small">Your time now: <b>'+esc(new Date().toLocaleTimeString('en-GB',{timeZone:P.tz,hour:'2-digit',minute:'2-digit'}))+'</b></p></div></div>'};
var A=R.acts;
A.c_mv=function(S,b){init(S);S.leads[+b.dataset.i][3]=+b.dataset.v;S.leads[+b.dataset.i][4]=0};
A.c_age=function(S,b){init(S);var l=S.leads[+b.dataset.i];l[4]=(l[4]||0)+1};
A.c_add=function(S){init(S);var n=document.getElementById('c_name').value.trim();if(n)S.leads.push([n.slice(0,60),(document.getElementById('c_need').value.trim()||'Not said').slice(0,80),document.getElementById('c_src').value,0,0])};
A.c_note=function(S){init(S);var t=document.getElementById('c_note').value.trim();if(t)S.notes2[document.getElementById('c_who').value]=t.slice(0,200)};
A.e_add=function(S){init(S);var n=document.getElementById('e_who').value.trim();if(n)S.orders2.push({who:n.slice(0,60),plan:+document.getElementById('e_plan').value,step:0,ref:'',d:Date.now(),refund:0})};
A.e_next=function(S,b){init(S);var x=S.orders2[+b.dataset.i];if(x.step===2&&!x.ref)return false;x.step=Math.min(4,x.step+1)};
A.e_ref=function(S,b){init(S);var i=+b.dataset.i,v=document.getElementById('e_ref'+i).value.trim();if(!v)return false;S.orders2[i].ref=v.slice(0,40);S.orders2[i].step=2};
A.e_refund=function(S,b){init(S);S.orders2[+b.dataset.i].refund=1};
A.p_phone=function(S){init(S);S.prof.phone=1};
A.p_vark=function(S,b){init(S);S.prof.vark=b.dataset.v};
A.p_read=function(S,b){init(S);S.prof.read=b.checked?1:0};
A.p_say=function(S){if('speechSynthesis' in window){speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance('Member '+(S.myName||'')+'. I D '+S.mid))}return false};
A.p_lang=function(S,b){init(S);S.prof.lang=b.value};A.p_tz=function(S,b){init(S);S.prof.tz=b.value};
// Pulse rows for the new rooms
window.SUITE_PULSE_EXTRA=function(S){init(S);var won=S.leads.filter(function(l){return l[3]===3}).length,late=S.leads.filter(function(l){return l[3]<2&&(l[4]||0)>=2}).length,
 ver=S.orders2.filter(function(x){return x.step>=3&&!x.refund}),wait=S.orders2.filter(function(x){return x.step===2}).length;
 return [['CRM','Leads won / total',won+' / '+S.leads.length,won/S.leads.length*100],['CRM','Leads waiting 2+ days',late,late?100:0,late?'r':''],
  ['ERP','Payments waiting for checker',wait,wait?100:0,wait?'w':''],['ERP','Collected (verified)','$'+ver.reduce(function(a,x){return a+price(x.plan)[2]},0).toFixed(2),Math.min(100,ver.length*20)]]};
})();
