// Profit centres room (staff): one small profit and loss per activity, with formulas in words. Brand-neutral, demo data only.
// Admin share is the 20% admin charge paid on top by the buyer (bank transfer or UPI only). Nothing is sent anywhere.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;R.input=R.input||{};
var F=[['u','Units sold'],['p','Price per unit ($)'],['a','Admin share %'],['d','Direct cost per unit ($)'],['f','Fixed cost per month ($)']];
var SEED=[['Courses',40,50,20,8,900],['Memberships',60,39,20,5,1200],['Mentoring',15,80,20,30,700],['Gigs fee share',60,5,20,1,200],['Workshops',3,120,20,90,400]];
function init(S){if(!S.finance||!Array.isArray(S.finance.c))S.finance={c:SEED.map(function(s){return {n:s[0],u:s[1],p:s[2],a:s[3],d:s[4],f:s[5]}}),pick:0,g:5,live:null};return S.finance}
function num(v){v=+v;return isFinite(v)&&v>0?v:0}
function money(n){return (n<0?'-$':'$')+Math.abs(n).toFixed(2)}
function arr(x){return Array.isArray(x)?x:[]}
function liveAdd(F0,i){var L=F0.live;if(!L)return 0;return i===1?L.o:i===3?L.g:0}
function calc(c,extra){var u=num(c.u)+(extra||0),p=num(c.p),a=Math.min(100,num(c.a)),d=num(c.d),f=num(c.f),rev=u*p,dc=u*d,con=rev-dc,pr=con-f;
 return {u:u,rev:rev,adm:rev*a/100,dc:dc,con:con,pr:pr,m:rev>0?pr/rev*100:null,be:p>d?Math.ceil(f/(p-d)):null}}
function all(S){var G=init(S);return G.c.map(function(c,i){return calc(c,liveAdd(G,i))})}
function months(){var out=[],d=new Date(),y,m;try{var t=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dubai',year:'numeric',month:'numeric'}).formatToParts(d);t.forEach(function(x){if(x.type==='year')y=+x.value;if(x.type==='month')m=+x.value})}catch(e){}
 if(!y){y=d.getFullYear();m=d.getMonth()+1}for(var k=0;k<12;k++){var mm=(m-1+k)%12,yy=y+Math.floor((m-1+k)/12);out.push(['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][mm]+' '+yy)}return out}
function line(label,val,words,cls){return '<div class="row small"><span class="grow">'+label+': <b class="'+(cls||'')+'">'+val+'</b></span></div><div class="small">= '+words+'</div>'}
R.tabs.push(['finance','📈 Profit centres (staff)']);
R.compare.push(['System','finance','Profit per activity','Accounting tools with profit and loss by class or department','D: five demo profit centres with live inputs, formulas in words, totals, break-even and a 12-month plan','Plain-English formulas beside every number, admin share shown on top, and one click to pull in demo orders and gigs']);
R.views.finance=function(S,esc){var G=init(S),X=all(S),T={rev:0,adm:0,dc:0,con:0,pr:0,f:0};X.forEach(function(x,i){T.rev+=x.rev;T.adm+=x.adm;T.dc+=x.dc;T.con+=x.con;T.pr+=x.pr;T.f+=num(G.c[i].f)});
 var pick=Math.min(G.c.length-1,Math.max(0,G.pick|0)),pc=G.c[pick],g=Math.max(-50,Math.min(100,+G.g||0)),M=months(),cum=0;
 return '<h2>Profit centres (staff)</h2><p class="s">Each activity is a small business of its own. Change the numbers and the results update straight away. The admin share is the 20% admin charge the buyer pays on top (bank transfer or UPI only). Refunds within 14 days. No auto-renew. Demo only.</p>'+
 '<div class="row"><button class="'+(G.live?'o':'g')+'" data-a="fn_live">'+(G.live?'Stop using demo activity':'Use demo activity')+'</button> <button class="o" data-a="fn_reset">Reset to demo numbers</button></div>'+
 (G.live?'<p class="small mt6" id="fn_livemsg">Added from demo activity: <b>'+G.live.o+'</b> verified orders to Memberships, <b>'+G.live.g+'</b> paid gigs to Gigs fee share.</p>':'')+
 '<div class="grid mt14">'+G.c.map(function(c,i){var x=X[i],ex=liveAdd(G,i);
  return '<div class="card'+(x.pr<0?' wb':'')+'" id="fn_card'+i+'"><h3>'+esc(c.n)+(x.pr<0?' <span class="bad">loss</span>':'')+'</h3>'+
  F.map(function(f){return '<label class="row small mt6"><span class="grow">'+f[1]+'</span><input type="text" inputmode="decimal" class="w80" id="fn_'+i+'_'+f[0]+'" data-a="fn_in" data-i="'+i+'" data-k="'+f[0]+'" value="'+esc(String(c[f[0]]))+'"></label>'}).join('')+
  (ex?'<div class="small mt6">Plus <b>'+ex+'</b> units from demo activity.</div>':'')+'<div class="mt6">'+
  line('Revenue',money(x.rev),'units x price')+line('Admin income',money(x.adm),'revenue x admin share % (paid on top by the buyer)')+
  line('Direct cost',money(x.dc),'units x direct cost per unit')+line('Contribution',money(x.con),'revenue - direct cost')+
  line('Profit','<span data-pr="'+i+'">'+money(x.pr)+'</span>','contribution - fixed cost',x.pr<0?'bad':'ok')+
  line('Margin',x.m===null?'n/a':x.m.toFixed(1)+'%','profit / revenue')+
  line('Break-even units',x.be===null?'not reachable':String(x.be),x.be===null?'price is not more than direct cost per unit, so each sale loses money':'fixed cost / (price - direct cost per unit)',x.be===null?'bad':'')+'</div></div>'}).join('')+'</div>'+
 '<div class="card mt14"><h3>All centres this month</h3><div class="ov"><table id="fn_tbl"><tr><th>Centre</th><th>Units</th><th>Revenue</th><th>Admin income</th><th>Direct cost</th><th>Contribution</th><th>Fixed cost</th><th>Profit</th><th>Margin</th></tr>'+
  X.map(function(x,i){return '<tr'+(x.pr<0?' class="bad"':'')+'><td>'+esc(G.c[i].n)+'</td><td>'+x.u+'</td><td>'+money(x.rev)+'</td><td>'+money(x.adm)+'</td><td>'+money(x.dc)+'</td><td>'+money(x.con)+'</td><td>'+money(num(G.c[i].f))+'</td><td>'+money(x.pr)+'</td><td>'+(x.m===null?'n/a':x.m.toFixed(1)+'%')+'</td></tr>'}).join('')+
  '<tr id="fn_tot"'+(T.pr<0?' class="bad"':'')+'><th>Total</th><th></th><th>'+money(T.rev)+'</th><th>'+money(T.adm)+'</th><th>'+money(T.dc)+'</th><th>'+money(T.con)+'</th><th>'+money(T.f)+'</th><th>'+money(T.pr)+'</th><th>'+(T.rev>0?(T.pr/T.rev*100).toFixed(1)+'%':'n/a')+'</th></tr></table></div></div>'+
 '<div class="card mt14"><h3>12-month plan</h3><div class="row">'+G.c.map(function(c,i){return '<button class="'+(i===pick?'':'o')+'" data-a="fn_pick" data-i="'+i+'">'+esc(c.n)+'</button>'}).join(' ')+'</div>'+
  '<label class="row small mt6"><span class="grow">Growth in units each month (%)</span><input type="text" inputmode="decimal" class="w80" id="fn_g" data-a="fn_gr" value="'+esc(String(G.g))+'"></label>'+
  '<p class="small">Units next month = units this month x (1 + growth %), from -50% to 100%. Admin share above 100% counts as 100%. Prices and costs stay the same. Months in Dubai time.</p>'+
  '<div class="ov"><table id="fn_plan"><tr><th>Month</th><th>Units</th><th>Revenue</th><th>Admin income</th><th>Profit</th><th>Running total profit</th></tr>'+
  M.map(function(mn,k){var base=num(pc.u)+liveAdd(G,pick),u=Math.round(base*Math.pow(1+g/100,k)),x=calc({u:u,p:pc.p,a:pc.a,d:pc.d,f:pc.f});cum+=x.pr;
   return '<tr'+(x.pr<0?' class="bad"':'')+'><td>'+mn+'</td><td>'+u+'</td><td>'+money(x.rev)+'</td><td>'+money(x.adm)+'</td><td>'+money(x.pr)+'</td><td>'+money(cum)+'</td></tr>'}).join('')+
  '</table></div><p class="small">12-month total profit for '+esc(pc.n)+': <b id="fn_cum" class="'+(cum<0?'bad':'ok')+'">'+money(cum)+'</b></p></div>'};
R.input.fn_in=function(S,b){var G=init(S),c=G.c[+b.dataset.i],k=b.dataset.k;if(!c||!/^[upadf]$/.test(k))return;c[k]=b.value.replace(/[^0-9.]/g,'').slice(0,9)};
R.input.fn_gr=function(S,b){init(S).g=b.value.replace(/[^0-9.\-]/g,'').slice(0,6)};
var A=R.acts;
A.fn_in=function(){return false};A.fn_gr=function(){return false};
A.fn_pick=function(S,b){var G=init(S),i=+b.dataset.i;if(!(i>=0&&i<G.c.length))return false;G.pick=i};
A.fn_reset=function(S){S.finance=null;init(S)};
A.fn_live=function(S){var G=init(S);if(G.live){G.live=null;return}
 var o=arr(S.orders2).filter(function(x){return x&&x.step>=3&&!x.refund}).length,
 g=arr(S.gigs&&S.gigs.list).filter(function(x){return x&&x.st===4}).length;G.live={o:o,g:g}};
window.SUITE_PULSE_finance=function(S){var G=init(S),X=all(S),t=0,b=-1;X.forEach(function(x,i){t+=x.pr;if(b<0||x.pr>X[b].pr)b=i});
 return [['Profit centres','Total profit this month',money(t),Math.max(0,Math.min(100,t/50)),t<0?'r':''],['Profit centres','Best centre',G.c[b].n+' '+money(X[b].pr),Math.max(0,Math.min(100,X[b].pr/20)),X[b].pr<0?'r':'']]};
})();
