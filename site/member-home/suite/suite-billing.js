// My bills room: the member's own invoices and receipts. Brand-neutral, demo data only.
// Price + 20% admin on top. Bank transfer or UPI only. Refunds within 14 days of payment. Nothing renews by itself.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var DAY=864e5,RATE={USD:[1,'$'],AED:[3.67,'AED '],INR:[83,'INR ']};
var REASONS=['Paid by mistake','Did not use it','Paid twice','Other'];
var LBL={unpaid:'Unpaid',overdue:'Overdue',wait:'Waiting check',paid:'Paid',refreq:'Refund requested',refunded:'Refunded'};
var CLS={unpaid:'warn',overdue:'bad',wait:'warn',paid:'ok',refreq:'warn',refunded:''};
function inv(id,item,base,issued,st){return {id:id,item:item,base:base,issued:issued,due:issued+7*DAY,st:st,method:'',ref:'',paidAt:0,rcpt:'',reason:'',note:''}}
function init(S){if(S.billing)return;var n=Date.now(),L=[
 inv('INV-1001','Membership (1 year)',5,n-6*DAY,'paid'),inv('INV-1002','Monthly plan',39,n-2*DAY,'unpaid'),
 inv('INV-1003','Course: Demo Safety Basics',25,n-12*DAY,'unpaid'),inv('INV-1004','Mentor session (1 hour)',18,n-1*DAY,'wait')];
 L[0].method='Bank transfer';L[0].ref='DEMO-BANK-55';L[0].paidAt=n-5*DAY;L[0].rcpt='R-5001';L[3].method='UPI';L[3].ref='demo@upi.invalid';
 S.billing={list:L,n:1005,r:5002,cur:'USD',pay:'',view:'',rf:'',msg:''}}
function st(i){return i.st==='unpaid'&&Date.now()>i.due?'overdue':i.st}
function tot(i){return Math.round(i.base*120)/100}
function usd(n){return '$'+n.toFixed(2)}
function money(S,n){var c=S.billing.cur;return usd(n)+(c==='USD'?'':' <span class="small">('+RATE[c][1]+(n*RATE[c][0]).toFixed(2)+', demo rate)</span>')}
function dt(t){return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dubai',day:'numeric',month:'short',year:'numeric'}).format(new Date(t))}
function yr(t){return +new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dubai',year:'numeric'}).format(new Date(t))}
function find(S,id){return S.billing.list.filter(function(i){return i.id===id})[0]}
function canRefund(i){return i.st==='paid'&&Date.now()-i.paidAt<=14*DAY}
function sums(S){var y=yr(Date.now()),p=0,o=0,rq=0;S.billing.list.forEach(function(i){var s=st(i);if(s==='paid'&&yr(i.paidAt)===y)p+=tot(i);if(s==='unpaid'||s==='overdue'||s==='wait')o+=tot(i);if(s==='refreq')rq++});return {paid:p,out:o,rq:rq}}
function memEnd(S){var m=S.billing.list.filter(function(i){return /^Membership/.test(i.item)&&(i.st==='paid'||i.st==='refreq')}).sort(function(a,b){return b.paidAt-a.paidAt})[0];return m?m.paidAt+365*DAY:0}
R.tabs.push(['billing','🧾 My bills']);
R.compare.push(['Billing','billing','My invoices and receipts','Invoice lists, card autopay, saved cards, auto-renew','D: four demo invoices, pay by bank or UPI with a reference, staff check, receipt, refund request, renew, currency view','No auto-renew and no saved cards; 20% admin shown on top; refund within 14 days; every step visible']);
R.views.billing=function(S,esc){init(S);var B=S.billing,t=sums(S),end=memEnd(S),h='';
 h+='<h2>My bills</h2><p class="s">Your invoices and receipts. Each bill shows the price plus 20% admin on top. Pay by bank transfer or UPI only. Refunds within 14 days of payment. Nothing renews by itself. Demo only, nothing is sent.</p>';
 h+='<div class="row">Show money in: '+Object.keys(RATE).map(function(c){return '<button class="'+(B.cur===c?'':'o')+'" data-a="bl_cur" data-v="'+c+'">'+c+'</button>'}).join(' ')+'</div>';
 if(B.cur!=='USD')h+='<p class="small">Demo rate: 1 USD = '+RATE[B.cur][0]+' '+B.cur+'. Not a live rate. Bills are charged in USD.</p>';
 h+='<div class="grid mt14"><div class="card"><h3>Totals</h3><div>Paid this year: <b id="bl_paid">'+money(S,t.paid)+'</b></div><div>Still to pay: <b id="bl_out" class="'+(t.out>0?'warn':'ok')+'">'+money(S,t.out)+'</b></div><div class="small">Refund requests open: '+t.rq+'</div></div>';
 h+='<div class="card"><h3>Renewal reminder</h3><p id="bl_end">'+(end?'Your membership ends on <b>'+dt(end)+'</b>. Nothing renews by itself.':'You have no active membership. Nothing renews by itself.')+'</p><button data-a="bl_renew">Renew now</button></div></div>';
 if(B.msg)h+='<p id="bl_msg" class="pill mt14">'+esc(B.msg)+'</p>';
 h+='<div class="grid mt14">'+B.list.map(function(i){var s=st(i),a='';
  if(s==='unpaid'||s==='overdue')a=B.pay===i.id?'<div class="card iv"><b>Pay '+usd(tot(i))+'</b><select id="bl_m" class="mt6"><option>Bank transfer</option><option>UPI</option></select><input id="bl_ref" class="mt6" placeholder="Bank or UPI reference"><div class="row mt6"><button class="g" data-a="bl_send" data-v="'+i.id+'">I have paid</button><button class="o" data-a="bl_pay" data-v="">Cancel</button></div><p class="small">Demo bank: Demo Bank, account 000-DEMO. Demo UPI: pay@demo.invalid</p></div>':'<button data-a="bl_pay" data-v="'+i.id+'">Pay</button> ';
  else if(s==='wait')a='<button class="o" data-a="bl_ok" data-v="'+i.id+'">Staff: confirm (demo)</button> ';
  else if(s==='paid'&&canRefund(i))a=B.rf===i.id?'<div class="card iv"><b>Ask for a refund</b><select id="bl_rr" class="mt6">'+REASONS.map(function(r){return '<option>'+r+'</option>'}).join('')+'</select><input id="bl_rn" class="mt6" placeholder="Short note"><div class="row mt6"><button data-a="bl_rsend" data-v="'+i.id+'">Send request</button><button class="o" data-a="bl_rf" data-v="">Cancel</button></div></div>':'<button class="o" data-a="bl_rf" data-v="'+i.id+'">Ask for refund</button> ';
  else if(s==='paid')a='<span class="small">Refund window (14 days) has closed.</span> ';
  else if(s==='refreq')a='<span class="small">Reason: '+esc(i.reason)+(i.note?' · '+esc(i.note):'')+'</span><br><button class="o" data-a="bl_rok" data-v="'+i.id+'">Staff: approve (demo)</button> ';
  return '<div class="card" data-id="'+i.id+'"><h3>'+esc(i.item)+'</h3><div class="small">'+i.id+' · Issued '+dt(i.issued)+' · Due '+dt(i.due)+'</div>'+
  '<div class="small">Price '+usd(i.base)+' + 20% admin '+usd(tot(i)-i.base)+'</div><div>Total: <b>'+money(S,tot(i))+'</b></div>'+
  '<div class="mt6">Status: <span class="pill '+CLS[s]+'">'+LBL[s]+'</span>'+(i.rcpt?' <span class="small">Receipt '+i.rcpt+'</span>':'')+'</div>'+
  '<div class="mt6">'+a+(B.view===i.id?'<button class="o" data-a="bl_view" data-v="">Close</button>':'<button class="o" data-a="bl_view" data-v="'+i.id+'">View</button>')+'</div>'+
  (B.view===i.id?view(S,i,esc):'')+'</div>'}).join('')+'</div>';
 return h};
function view(S,i,esc){var s=st(i);return '<div class="card mt6" id="bl_card"><h3>Invoice '+i.id+'</h3><div class="small">From: Demo Learning Club · billing@demo.invalid</div><div class="small">To: Demo Member · member@demo.invalid</div>'+
 '<div class="small">Issued '+dt(i.issued)+' · Due '+dt(i.due)+' (Dubai time)</div><div class="ov mt6"><table><tr><th>Item</th><th>Amount</th></tr><tr><td>'+esc(i.item)+'</td><td>'+usd(i.base)+'</td></tr><tr><td>Admin charge (20%)</td><td>'+usd(tot(i)-i.base)+'</td></tr><tr><td><b>Total</b></td><td><b>'+money(S,tot(i))+'</b></td></tr></table></div>'+
 '<div class="small mt6">Status: '+LBL[s]+(i.method?' · Paid by '+esc(i.method)+' (ref '+esc(i.ref)+')':'')+(i.rcpt?' · Receipt '+i.rcpt+' on '+dt(i.paidAt):'')+'</div><div class="small">Pay by bank transfer or UPI only. Refund within 14 days of payment. No auto-renew.</div></div>'}
var A=R.acts;
function el(id){var e=document.getElementById(id);return e?e.value.trim():''}
A.bl_cur=function(S,b){init(S);if(RATE[b.dataset.v])S.billing.cur=b.dataset.v};
A.bl_pay=function(S,b){init(S);S.billing.pay=b.dataset.v;S.billing.msg=''};
A.bl_rf=function(S,b){init(S);S.billing.rf=b.dataset.v;S.billing.msg=''};
A.bl_view=function(S,b){init(S);S.billing.view=b.dataset.v};
A.bl_send=function(S,b){init(S);var i=find(S,b.dataset.v),m=el('bl_m'),r=el('bl_ref');if(!i||i.st!=='unpaid')return false;
 if(!r){S.billing.msg='Please type the bank or UPI reference.';return}
 i.method=m==='UPI'?'UPI':'Bank transfer';i.ref=r.slice(0,60);i.st='wait';S.billing.pay='';S.billing.msg='Thanks. '+i.id+' is waiting for a staff check.'};
A.bl_ok=function(S,b){init(S);var i=find(S,b.dataset.v);if(!i||i.st!=='wait')return false;i.st='paid';i.paidAt=Date.now();i.rcpt='R-'+(S.billing.r++);S.billing.msg='Paid. Receipt '+i.rcpt+'.'};
A.bl_rsend=function(S,b){init(S);var i=find(S,b.dataset.v);if(!i||!canRefund(i))return false;var rs=el('bl_rr');i.reason=REASONS.indexOf(rs)>-1?rs:'Other';i.note=el('bl_rn').slice(0,200);i.st='refreq';S.billing.rf='';S.billing.msg='Refund requested for '+i.id+'.'};
A.bl_rok=function(S,b){init(S);var i=find(S,b.dataset.v);if(!i||i.st!=='refreq')return false;i.st='refunded';S.billing.msg='Refund approved for '+i.id+'. Money goes back the same way you paid.'};
A.bl_renew=function(S){init(S);var B=S.billing,open=B.list.filter(function(i){return /^Membership/.test(i.item)&&(i.st==='unpaid'||i.st==='wait')})[0];
 if(open){B.msg='You already have an open membership bill: '+open.id+'.';return}
 var i=inv('INV-'+(B.n++),'Membership (1 year)',5,Date.now(),'unpaid');B.list.unshift(i);B.msg='New bill '+i.id+' made. Pay it to renew.'};
window.SUITE_PULSE_billing=function(S){init(S);var t=sums(S);
 return [['Billing','Still to pay',usd(t.out),Math.min(100,t.out),t.out>0?'w':''],['Billing','Refunds requested',t.rq,Math.min(100,t.rq*25),'']]};
})();
