// Course catalogue room: browse, filter and enrol. Brand-neutral, demo data only.
// Free courses enrol at once. Paid: basket, 20% admin on top, bank transfer or UPI, staff check, 14-day refund, no auto-renew.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var C=[['Demo Site Safety Basics','Safety',1,6,'online',0,4.7],['Demo Working at Height','Safety',3,12,'in person',45,4.5],['Demo Fire Warden Skills','Safety',4,10,'hybrid',60,4.3],
['Demo Reading Simple Drawings','Building',2,8,'online',25,4.4],['Demo Site Supervision','Building',5,24,'hybrid',120,4.6],['Demo Project Planning','Building',6,30,'online',150,4.2],
['Demo Digital Basics','Digital',1,5,'online',0,4.8],['Demo Spreadsheets for Work','Digital',3,10,'online',30,4.6],['Demo Data Reports','Digital',5,16,'hybrid',90,4.1],
['Demo Customer Care','Business',2,6,'in person',0,4.0],['Demo Team Leading','Business',4,14,'hybrid',70,4.5],['Demo Strategic Management','Business',7,40,'in person',200,4.9]];
var SEC=['Safety','Building','Digital','Business'],DAY=864e5;
function init(S){if(!S.catalog)S.catalog={q:'',lv:'',sec:'',free:false,sort:'rating',open:-1,basket:[],enr:[],orders:[],refunds:[],co:false,pm:'Bank transfer',n:1}}
function money(n){return '$'+n.toFixed(2)}
function c(i){var x=C[i];return {i:i,t:x[0],sec:x[1],lv:x[2],h:x[3],mode:x[4],p:x[5],r:x[6]}}
function dub(t){return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dubai',day:'numeric',month:'short',year:'numeric'}).format(new Date(t))}
function enrolled(K,i){return K.enr.some(function(e){return e.i===i})}
function pending(K,i){return K.orders.some(function(o){return o.st==='wait'&&o.ids.indexOf(i)>-1})}
function sums(ids){var s=ids.reduce(function(a,i){return a+C[i][5]},0);return {s:s,a:s*0.2,t:s*1.2}}
function act(K,i){var x=c(i);if(enrolled(K,i))return '<span class="ok">Enrolled</span>';if(pending(K,i))return '<span class="warn">Waiting for payment check</span>';
 if(!x.p)return '<button class="g" data-a="cg_enrol" data-i="'+i+'">Enrol now</button>';
 return K.basket.indexOf(i)>-1?'<span class="small">In basket</span>':'<button data-a="cg_add" data-i="'+i+'">Add to basket</button>'}
R.tabs.push(['catalog','📚 Course catalogue']);
R.compare.push(['Catalogue','catalog','Find and enrol in courses','Big course shops with search, filters and cards','D: 12 demo courses, live search, level/sector/free filters, sort, detail panel, basket, bank transfer or UPI with staff check, 14-day refund','Levels L1 to L7 on every course; 20% admin shown on top before you pay; no card needed, no auto-renew']);
R.views.catalog=function(S,esc){init(S);var K=S.catalog,q=K.q.trim().toLowerCase();
 var L=C.map(function(x,i){return c(i)}).filter(function(x){return (!q||(x.t+' '+x.sec+' '+x.mode).toLowerCase().indexOf(q)>-1)&&(!K.lv||x.lv===+K.lv)&&(!K.sec||x.sec===K.sec)&&(!K.free||!x.p)});
 L.sort(function(a,b){return K.sort==='price'?a.p-b.p:K.sort==='level'?a.lv-b.lv:b.r-a.r});
 var o=K.open>-1?c(K.open):null,bs=sums(K.basket),now=Date.now();
 function sel(id,v,opts){return '<select id="'+id+'" data-a="'+id+'">'+opts.map(function(p){return '<option value="'+p[0]+'"'+(String(v)===String(p[0])?' selected':'')+'>'+p[1]+'</option>'}).join('')+'</select>'}
 return '<h2>Course catalogue</h2><p class="s">Find a course and enrol. Free courses start at once. For paid courses you pay the price plus 20% admin on top, by bank transfer or UPI only. Refunds within 14 days. No auto-renew. Demo only.</p>'+
 '<div class="card"><input id="cg_q" data-a="cg_q" placeholder="Search courses, like safety" value="'+esc(K.q)+'"><div class="cols mt6"><div class="col">'+sel('cg_lv',K.lv,[['','All levels']].concat([1,2,3,4,5,6,7].map(function(n){return [n,'Level L'+n]})))+'</div><div class="col">'+
 sel('cg_sec',K.sec,[['','All sectors']].concat(SEC.map(function(s){return [s,s]})))+'</div><div class="col">'+sel('cg_sort',K.sort,[['rating','Sort: best rated'],['price','Sort: lowest price'],['level','Sort: level']])+'</div></div>'+
 '<label class="row mt6"><input type="checkbox" class="chk" data-a="cg_free"'+(K.free?' checked':'')+'><span class="grow">Free courses only</span></label><p class="small">'+L.length+' of '+C.length+' courses shown</p></div>'+
 '<div class="grid mt14">'+(L.length?L.map(function(x){return '<div class="card"><h3>'+esc(x.t)+'</h3><div class="small">'+x.sec+' · Level L'+x.lv+' · '+x.h+' hours · '+x.mode+'</div><div class="small">Rating <b>'+x.r.toFixed(1)+'</b> / 5 · <b>'+(x.p?money(x.p):'FREE')+'</b></div>'+
  '<div class="row mt6"><button class="o" data-a="cg_open" data-i="'+x.i+'">Details</button> '+act(K,x.i)+'</div></div>'}).join(''):'<div class="card">No course matches. Try fewer filters.</div>')+'</div>'+
 (o?'<div class="card mt14"><div class="row"><h3 class="grow">'+esc(o.t)+'</h3><button class="o" data-a="cg_close">Close</button></div><div class="small">'+o.sec+' · Level L'+o.lv+' · '+o.h+' hours · '+o.mode+' · '+(o.p?money(o.p)+' + 20% admin':'FREE')+'</div>'+
  '<p><b>What you will be able to do</b></p><ul><li>Explain the main ideas of '+esc(o.t.replace('Demo ',''))+'</li><li>Use them in a real work task</li><li>Pass a short check and get a certificate</li></ul>'+
  '<p><b>Units</b></p><ol><li>Unit 1: Key ideas</li><li>Unit 2: Practice at work</li><li>Unit 3: Check and next steps</li></ol><div class="mt6">'+act(K,o.i)+'</div></div>':'')+
 '<div class="card mt14"><h3>Basket ('+K.basket.length+')</h3>'+(K.basket.length?K.basket.map(function(i){return '<div class="row"><span class="grow">'+esc(C[i][0])+'</span><b>'+money(C[i][5])+'</b> <button class="o" data-a="cg_rm" data-i="'+i+'">Remove</button></div>'}).join('')+
  '<p class="small">Courses '+money(bs.s)+' + 20% admin '+money(bs.a)+' = <b>Total '+money(bs.t)+'</b></p>'+
  (K.co?'<div class="mt6">'+sel('cg_pm',K.pm,[['Bank transfer','Bank transfer'],['UPI','UPI']])+'<p class="small">'+(K.pm==='UPI'?'Pay to UPI ID: <b>demo@upi</b>':'Pay to: <b>Demo bank, account ending 0000</b>')+'. Then type your payment reference below.</p>'+
   '<input id="cg_ref" placeholder="Payment reference"><button class="mt6" data-a="cg_pay">I have paid, send for check</button></div>':'<button data-a="cg_co">Checkout</button>'):'<p class="small">Your basket is empty.</p>')+'</div>'+
 (K.orders.length?'<div class="card mt14"><h3>My orders</h3>'+K.orders.map(function(o){return '<div class="row"><span class="grow">Order #'+o.n+' · '+o.ids.length+' course(s) · '+money(o.tot)+' · '+esc(o.pm)+' · ref '+esc(o.ref)+'<br><span class="'+(o.st==='paid'?'ok':'warn')+'">'+(o.st==='paid'?'Paid and enrolled':'Waiting for payment check')+'</span></span>'+
  (o.st==='wait'?'<button class="o" data-a="cg_ver" data-i="'+o.n+'">Staff: verify (demo)</button>':'')+'</div>'}).join('')+'</div>':'')+
 '<div class="card mt14"><h3>My courses ('+K.enr.length+')</h3>'+(K.enr.length?K.enr.map(function(e,k){var left=e.paid&&now-e.at<14*DAY;return '<div class="row"><span class="grow">'+esc(C[e.i][0])+'<br><span class="small">Enrolled '+dub(e.at)+' (Dubai) · '+(e.paid?'Paid '+money(e.paid):'Free')+'</span></span>'+
  (left?'<button class="o" data-a="cg_back" data-i="'+k+'">Refund (14 days)</button>':e.paid?'<span class="small">Refund time is over</span>':'')+'</div>'}).join(''):'<p class="small">No courses yet.</p>')+
  (K.refunds.length?'<p class="small">Refunds: '+K.refunds.map(function(r){return esc(r)}).join('; ')+'</p>':'')+'</div>'+
 '<div class="card mt14"><h3>Membership</h3><p class="small">Membership plans are shown after sign-in. No auto-renew: you choose to pay again each time. Bank transfer or UPI only.</p></div>'};
var A=R.acts;
R.input=R.input||{};R.input.cg_q=function(S,b){init(S);S.catalog.q=b.value.slice(0,60)};
A.cg_q=function(){return false};
A.cg_lv=function(S,b){init(S);S.catalog.lv=b.value};A.cg_sec=function(S,b){init(S);S.catalog.sec=b.value};A.cg_sort=function(S,b){init(S);S.catalog.sort=b.value};
A.cg_free=function(S,b){init(S);S.catalog.free=!!b.checked};
A.cg_pm=function(S,b){init(S);S.catalog.pm=b.value==='UPI'?'UPI':'Bank transfer'};
A.cg_open=function(S,b){init(S);S.catalog.open=+b.dataset.i};A.cg_close=function(S){init(S);S.catalog.open=-1};
A.cg_enrol=function(S,b){init(S);var K=S.catalog,i=+b.dataset.i;if(!C[i]||C[i][5]||enrolled(K,i))return false;K.enr.push({i:i,at:Date.now(),paid:0})};
A.cg_add=function(S,b){init(S);var K=S.catalog,i=+b.dataset.i;if(!C[i]||!C[i][5]||enrolled(K,i)||pending(K,i)||K.basket.indexOf(i)>-1)return false;K.basket.push(i)};
A.cg_rm=function(S,b){init(S);var K=S.catalog;K.basket=K.basket.filter(function(i){return i!==+b.dataset.i});if(!K.basket.length)K.co=false};
A.cg_co=function(S){init(S);if(!S.catalog.basket.length)return false;S.catalog.co=true};
A.cg_pay=function(S){init(S);var K=S.catalog,e=document.getElementById('cg_ref'),r=e?e.value.trim():'';if(!K.basket.length||!r)return false;var s=sums(K.basket);
 K.orders.push({n:K.n++,ids:K.basket.slice(),sub:s.s,adm:s.a,tot:s.t,pm:K.pm,ref:r.slice(0,40),st:'wait'});K.basket=[];K.co=false};
A.cg_ver=function(S,b){init(S);var K=S.catalog,o=null;K.orders.forEach(function(x){if(x.n===+b.dataset.i)o=x});if(!o||o.st!=='wait')return false;o.st='paid';
 o.ids.forEach(function(i){if(!enrolled(K,i))K.enr.push({i:i,at:Date.now(),paid:C[i][5]})})};
A.cg_back=function(S,b){init(S);var K=S.catalog,e=K.enr[+b.dataset.i];if(!e||!e.paid||Date.now()-e.at>=14*DAY)return false;K.enr.splice(+b.dataset.i,1);K.refunds.push(C[e.i][0]+' '+money(e.paid))};
window.SUITE_PULSE_catalog=function(S){init(S);var K=S.catalog,v=sums(K.basket).t;
 return [['Catalogue','Courses enrolled',K.enr.length,Math.min(100,K.enr.length*10)],['Catalogue','Basket value (with 20% admin)',money(v),Math.min(100,v/5),v?'w':'']]};
})();
