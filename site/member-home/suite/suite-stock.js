// Staff ERP part 2: suppliers, purchase orders, stock. Demo data only. Nothing is sent anywhere.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var SUP=[['Demo Supplier A','India',4,7],['Demo Supplier B','UAE',5,3],['Demo Supplier C','Canada',3,12],['Demo Supplier D','India',2,9]];
var ITEMS=[['Training kit',0,12,10,24],['Printed workbook',1,40,30,3.5],['Tool kit',2,6,8,45],['Certificate paper (pack)',1,9,10,6],['Safety gloves (box)',3,25,15,8],['Lanyards (pack)',0,3,5,4.2]];
var STEPS=['Draft','Approved','Sent','Received','Cancelled'];
function init(S){if(!S.stock)S.stock={me:'Demo Maker',msg:'',n:1,pos:[],log:[],
 sup:SUP.map(function(s){return {n:s[0],c:s[1],r:s[2],l:s[3]}}),
 items:ITEMS.map(function(x){return {n:x[0],s:x[1],q:x[2],lv:x[3],c:x[4]}})};return S.stock}
function dub(t){return new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Dubai',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})+' (Dubai)'}
function money(n){return '$'+n.toFixed(2)}
function low(x){return x.q<=x.lv}
function open(p){return p.st<3}
function mv(T,i,d,why){T.items[i].q=Math.max(0,T.items[i].q+d);T.log.unshift({t:Date.now(),i:T.items[i].n,d:d,w:why});T.log=T.log.slice(0,60)}
R.tabs.push(['stock','📦 Stock and buying (staff)']);
R.compare.push(['Stock and buying','stock','Suppliers, purchase orders, stock','Inventory and purchasing module','D: reorder flags, purchase order from the first supplier, second-person approval (maker and checker), stock log in Dubai time','Nothing is ordered by one person alone; every stock change is written in a log']);
R.views.stock=function(S,esc){var T=init(S),val=T.items.reduce(function(a,x){return a+x.q*x.c},0);
 return '<h2>Stock and buying (staff only, demo)</h2><p class="s">Items at or below the reorder level get a red flag. A purchase order needs a second person to approve it. Payments to suppliers are by bank transfer or UPI only. Demo data only.</p>'+
 (T.msg?'<p class="bad" id="st_msg">'+esc(T.msg)+'</p>':'')+
 '<div class="card"><b>Stock value: <span id="st_val">'+money(val)+'</span></b> <span class="small">(quantity x unit cost)</span><div class="row mt6"><label class="small">Your name (maker)</label><input id="st_me" class="grow" value="'+esc(T.me)+'"><button class="o" data-a="st_me">Save name</button></div></div>'+
 '<h3 class="mt14">Stock</h3><div class="ov"><table><tr><th>Item</th><th>In stock</th><th>Reorder at</th><th>Unit cost</th><th>Action</th></tr>'+T.items.map(function(x,i){var po=T.pos.some(function(p){return p.i===i&&open(p)});
  return '<tr><td>'+esc(x.n)+(low(x)?' <span class="bad pill">Reorder</span>':'')+'<div class="small">'+esc(T.sup[x.s].n)+'</div></td><td><b>'+x.q+'</b></td><td>'+x.lv+'</td><td>'+money(x.c)+'</td><td>'+(low(x)&&!po?'<button class="g" data-a="st_mk" data-i="'+i+'">Make purchase order</button> ':'')+(po?'<span class="small">Order open</span> ':'')+'<input id="st_w'+i+'" class="w80" placeholder="Reason"> <button class="o" data-a="st_use" data-i="'+i+'">Use stock (-1)</button></td></tr>'}).join('')+'</table></div>'+
 '<h3 class="mt14">Purchase orders ('+T.pos.filter(open).length+' open)</h3>'+(T.pos.length?'<div class="ov"><table><tr><th>PO</th><th>Item and supplier</th><th>Qty and total</th><th>Maker</th><th>Step</th><th>Next action</th></tr>'+T.pos.map(function(p,k){var it=T.items[p.i],a=p.st===0?'<input id="st_ap'+k+'" class="w80" placeholder="Approver name"> <button class="g" data-a="st_ok" data-i="'+k+'">Approve (checker)</button>':p.st===1?'<button data-a="st_sent" data-i="'+k+'">Mark sent</button>':p.st===2?'<button class="g" data-a="st_rcv" data-i="'+k+'">Mark received</button>':'';
  return '<tr><td>PO-'+(1000+p.no)+'</td><td>'+esc(it.n)+'<div class="small">'+esc(T.sup[p.s].n)+', '+esc(T.sup[p.s].c)+'</div></td><td>'+p.q+'<br><b>'+money(p.q*it.c)+'</b> <span class="small">+ 20% admin = '+money(p.q*it.c*1.2)+'</span></td><td>'+esc(p.maker)+'</td><td>'+STEPS[p.st]+(p.ap?'<div class="small">Approved by '+esc(p.ap)+'</div>':'')+'</td><td>'+a+(p.st<2?' <button class="o" data-a="st_no" data-i="'+k+'">Cancel</button>':'')+'</td></tr>'}).join('')+'</table></div>':'<p class="small">No purchase orders yet.</p>')+
 '<h3 class="mt14">Suppliers</h3><div class="grid">'+T.sup.map(function(s){return '<div class="card"><b>'+esc(s.n)+'</b><div class="small">'+esc(s.c)+' · Rating '+s.r+' of 5 · Lead time '+s.l+' days</div></div>'}).join('')+'</div>'+
 '<h3 class="mt14">Stock log</h3>'+(T.log.length?'<div class="ov"><table id="st_log"><tr><th>Time</th><th>Item</th><th>Change</th><th>Reason</th></tr>'+T.log.map(function(l){return '<tr><td>'+dub(l.t)+'</td><td>'+esc(l.i)+'</td><td class="'+(l.d<0?'warn':'ok')+'">'+(l.d>0?'+':'')+l.d+'</td><td>'+esc(l.w)+'</td></tr>'}).join('')+'</table></div>':'<p class="small">No changes yet.</p>')};
var A=R.acts;
A.st_me=function(S){var T=init(S),v=document.getElementById('st_me').value.trim();if(v)T.me=v.slice(0,40);T.msg=''};
A.st_use=function(S,b){var T=init(S),i=+b.dataset.i,w=document.getElementById('st_w'+i).value.trim().slice(0,80);T.msg='';if(T.items[i].q<1){T.msg='Nothing left to use.';return}mv(T,i,-1,w||'Used (no reason typed)')};
A.st_mk=function(S,b){var T=init(S),i=+b.dataset.i,x=T.items[i];T.msg='';if(!low(x))return;T.pos.push({no:T.n++,i:i,s:x.s,q:Math.max(1,x.lv*2-x.q),maker:T.me,st:0,ap:''})};
A.st_ok=function(S,b){var T=init(S),k=+b.dataset.i,p=T.pos[k],n=document.getElementById('st_ap'+k).value.trim();
 if(!n){T.msg='Type the approver name first.';return}
 if(n.toLowerCase()===p.maker.toLowerCase()){T.msg='Refused: the approver must be a different person from the maker ('+p.maker+').';return}
 T.msg='';p.ap=n.slice(0,40);p.st=1};
A.st_sent=function(S,b){var T=init(S),p=T.pos[+b.dataset.i];T.msg='';if(p.st===1)p.st=2};
A.st_rcv=function(S,b){var T=init(S),p=T.pos[+b.dataset.i];T.msg='';if(p.st!==2)return;p.st=3;mv(T,p.i,p.q,'Received PO-'+(1000+p.no))};
A.st_no=function(S,b){var T=init(S),p=T.pos[+b.dataset.i];T.msg='';if(p.st<2)p.st=4};
window.SUITE_PULSE_stock=function(S){var T=init(S),n=T.items.filter(low).length,o=T.pos.filter(open).length;
 return [['Stock','Items to reorder',n,Math.min(100,n*25),n?'r':''],['Stock','Open purchase orders',o,Math.min(100,o*25),o?'w':'']]};
})();
