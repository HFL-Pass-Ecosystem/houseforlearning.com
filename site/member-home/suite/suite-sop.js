// Rules and SOPs: a library of standard operating procedures with versions, read-and-understood sign-off and two-person change approval. Demo data only. Nothing is sent anywhere.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var DAY=864e5;
// [id, title, owner role, effective (days from now), review due (days from now), steps, quiz [[question,[options],correctIndex],...]]
var SEED=[
 ['ack','Order acknowledgement','Sales lead',-200,40,['Reply to every new order at once with a short thank-you message.','Check the order details: item, quantity, name, contact.','Send a written quote within 30 minutes.','Write the order in the order log with the time (Dubai).','If the quote will be late, tell the customer before 30 minutes pass.'],[['How fast must the first reply go out?',['At once','Within 1 day','Within 1 week'],0],['A quote must be sent within...',['2 hours','30 minutes','Next morning'],1]]],
 ['pay','Payment check','Accounts lead',-300,-20,['Ask the customer for the bank transfer or UPI reference.','Match the reference and amount with the bank statement.','A second person checks the match and signs off.','Only then mark the order as paid.'],[['Which payment ways do we accept?',['Card and cash','Bank transfer or UPI only','Any app'],1],['Who confirms a payment match?',['The same person','A second person','Nobody'],1]]],
 ['ref','Refund','Accounts lead',-150,120,['Check the request is within 14 days of payment.','Check the reason and the order record.','Get approval from a second person.','Send the refund to the same bank account or UPI ID it came from.','Tell the customer in writing and log it.'],[['Refunds are allowed within...',['14 days','60 days','Never'],0],['Where does the refund go?',['Any account the customer names','Back to where the money came from','Cash in hand'],1]]],
 ['saf','Safety on site','Site supervisor',-400,-5,['Wear the safety kit before entering the work area.','Check tools and cables for damage before use.','Keep exits and walkways clear.','Report any accident or near miss the same day.','Stop work if anything looks unsafe and call the supervisor.'],[['When do you report a near miss?',['Same day','End of month','Only if someone is hurt'],0],['If something looks unsafe you should...',['Carry on carefully','Stop work and call the supervisor','Ignore it'],1]]],
 ['dat','Data privacy','Office manager',-90,275,['Never ask anyone for passwords or card numbers.','Keep customer details only in the approved system.','Lock your screen when you leave your desk.','Share personal data only with people who need it for the job.','Report a lost device or a leak at once.'],[['May you ask a customer for their password?',['Yes, if they agree','Never','Only by phone'],1],['A lost laptop must be reported...',['At once','Next week','Not at all'],0]]],
 ['cmp','Complaint handling','Customer care lead',-60,300,['Thank the person and log the complaint with the time (Dubai).','Reply within 1 working day with who is handling it.','Find the cause and agree a fix.','Close the complaint only when the person says it is fixed.'],[['First reply to a complaint is due within...',['1 working day','1 month','No limit'],0],['When can a complaint be closed?',['When we decide','When the person says it is fixed','After 3 days'],1]]]];
function init(S){if(!S.sop){var now=Date.now();S.sop={me:'Demo Staff',q:'',open:'',msg:'',ans:{},
 list:SEED.map(function(x){return {id:x[0],t:x[1],own:x[2],v:10,eff:now+x[3]*DAY,rev:now+x[4]*DAY,steps:x[5].slice(),quiz:x[6],hist:[],acks:{},draft:null}})}}return S.sop}
function dub(t,full){return new Date(t).toLocaleString('en-GB',full?{timeZone:'Asia/Dubai',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}:{timeZone:'Asia/Dubai',day:'2-digit',month:'short',year:'numeric'})+(full?' (Dubai)':'')}
function vs(n){return 'v'+Math.floor(n/10)+'.'+n%10}
function late(s){return s.rev<Date.now()}
function acks(s){return s.acks[s.v]||[]}
function mine(T,s){var me=T.me.toLowerCase();return acks(s).some(function(a){return a.n.toLowerCase()===me})}
function find(T,id){return T.list.filter(function(s){return s.id===id})[0]}
function hit(T,s){var q=T.q.trim().toLowerCase();return !q||(s.t+' '+s.own+' '+s.steps.join(' ')).toLowerCase().indexOf(q)>-1}
R.tabs.push(['sop','📘 Rules and SOPs']);
R.compare.push(['Rules and SOPs','sop','Standard operating procedures','Policy library with versions, read receipts and quizzes','D: 6 SOPs with owner, version, review date (red if overdue), 2-question check before "I have read and understood", change proposal approved by a second person, full version history','Old versions are never deleted; every new version resets sign-offs so nobody is counted as trained on old rules']);
R.views.sop=function(S,esc){var T=init(S),L=T.list.filter(function(s){return hit(T,s)}),o=find(T,T.open);
 return '<h2>Rules and SOPs (demo)</h2><p class="s">Read each procedure, answer the 2-question check, then sign "I have read and understood". A change needs a second person to approve it. Old versions are kept. Times are Dubai time. Demo data only.</p>'+
 (T.msg?'<p class="bad" id="so_msg">'+esc(T.msg)+'</p>':'')+
 '<div class="card"><div class="row"><label class="small">Your name</label><input id="so_me" class="grow" value="'+esc(T.me)+'"><button class="o" data-a="so_me">Save name</button></div>'+
 '<div class="row mt6"><input id="so_q" class="grow" placeholder="Search rules and SOPs" value="'+esc(T.q)+'" data-a="so_q"></div>'+
 '<p class="small mt6" id="so_sum">You have signed '+T.list.filter(function(s){return mine(T,s)}).length+' of '+T.list.length+' current versions. Reviews overdue: '+T.list.filter(late).length+'.</p></div>'+
 (o?view(T,o,esc):'')+
 '<div class="grid mt14">'+(L.length?L.map(function(s){return '<div class="card"><b>'+esc(s.t)+'</b> <span class="pill">'+vs(s.v)+'</span>'+(s.draft?' <span class="warn pill">Draft '+vs(s.draft.v)+'</span>':'')+
  '<div class="small">Owner: '+esc(s.own)+' · Effective '+dub(s.eff)+'</div><div class="small">Review due: <span class="'+(late(s)?'bad':'ok')+'">'+dub(s.rev)+(late(s)?' (overdue)':'')+'</span></div>'+
  '<div class="small">'+(mine(T,s)?'<span class="ok">You signed this version</span>':'<span class="warn">Not signed by you</span>')+' · '+acks(s).length+' signed</div>'+
  '<div class="mt6">'+(T.open===s.id?'<button class="o" data-a="so_close">Close</button>':'<button data-a="so_open" data-v="'+s.id+'">Open</button>')+'</div></div>'}).join(''):'<p class="small" id="so_none">No SOP matches your search.</p>')+'</div>'};
function view(T,s,esc){var a=T.ans,q=s.quiz,d=s.draft;
 return '<div class="card mt14" id="so_open"><div class="row"><h3 class="grow">'+esc(s.t)+' '+vs(s.v)+'</h3><button class="o" data-a="so_close">Close</button></div>'+
 '<div class="small">Owner: '+esc(s.own)+' · Effective '+dub(s.eff)+' · Review due <span class="'+(late(s)?'bad':'ok')+'">'+dub(s.rev)+'</span></div>'+
 '<ol>'+s.steps.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ol>'+
 '<h4>Check before you sign</h4>'+(mine(T,s)?'<p class="ok">You have read and understood '+vs(s.v)+'.</p>':q.map(function(x,qi){return '<div class="mt6"><b>'+(qi+1)+'. '+esc(x[0])+'</b>'+x[1].map(function(op,oi){return '<label class="row"><input type="radio" class="chk" name="so_r'+qi+'" data-a="so_ans" data-v="'+s.id+'" data-i="'+qi+'" data-j="'+oi+'"'+(a[s.id+qi]===oi?' checked':'')+'><span class="grow">'+esc(op)+'</span></label>'}).join('')+'</div>'}).join('')+
  '<p class="mt6"><button class="g" data-a="so_ack" data-v="'+s.id+'">I have read and understood</button></p>')+
 '<h4>Signed for '+vs(s.v)+' ('+acks(s).length+')</h4>'+(acks(s).length?'<ul id="so_acks">'+acks(s).map(function(k){return '<li>'+esc(k.n)+' · '+dub(k.t,1)+'</li>'}).join('')+'</ul>':'<p class="small">Nobody has signed this version yet.</p>')+
 '<h4>Change this SOP</h4>'+(d?'<div class="task"><b>Draft '+vs(d.v)+'</b> by '+esc(d.by)+': '+(d.s<0?'add new step':'replace step '+(d.s+1))+'<div>'+esc(d.x)+'</div><div class="row mt6"><input id="so_ap" class="grow" placeholder="Approver name (second person)"><button class="g" data-a="so_ok" data-v="'+s.id+'">Approve</button><button class="o" data-a="so_drop" data-v="'+s.id+'">Reject</button></div></div>':
  '<div class="row"><select id="so_step"><option value="-1">Add as new step</option>'+s.steps.map(function(x,i){return '<option value="'+i+'">Replace step '+(i+1)+'</option>'}).join('')+'</select><input id="so_txt" class="grow" placeholder="New step text"><button data-a="so_prop" data-v="'+s.id+'">Propose change</button></div>')+
 '<h4>Version history</h4>'+(s.hist.length?'<div class="ov"><table id="so_hist"><tr><th>Version</th><th>Effective</th><th>Steps</th><th>Signed</th></tr>'+s.hist.map(function(h){return '<tr><td>'+vs(h.v)+'</td><td>'+dub(h.eff)+'</td><td>'+h.steps.length+'</td><td>'+h.acks.length+'</td></tr>'}).join('')+'</table></div>':'<p class="small">No older versions yet.</p>')+'</div>'}
var A=R.acts;
R.input.so_q=function(S,b){init(S).q=b.value.slice(0,60)};
A.so_q=function(){return false};
A.so_me=function(S){var T=init(S),v=document.getElementById('so_me').value.trim();T.msg='';if(v)T.me=v.slice(0,40)};
A.so_open=function(S,b){var T=init(S);T.msg='';T.open=b.dataset.v};
A.so_close=function(S){var T=init(S);T.msg='';T.open=''};
A.so_ans=function(S,b){var T=init(S);T.ans[b.dataset.v+b.dataset.i]=+b.dataset.j;return false};
A.so_ack=function(S,b){var T=init(S),s=find(T,b.dataset.v);T.msg='';if(!s||mine(T,s))return;
 var ok=s.quiz.every(function(x,qi){return T.ans[s.id+qi]===x[2]});
 if(s.quiz.some(function(x,qi){return T.ans[s.id+qi]===undefined})){T.msg='Answer both check questions first.';return}
 s.quiz.forEach(function(x,qi){delete T.ans[s.id+qi]});
 if(!ok){T.msg='Not quite. Read the steps again and answer the check again.';return}
 (s.acks[s.v]=acks(s)).push({n:T.me,t:Date.now()})};
A.so_prop=function(S,b){var T=init(S),s=find(T,b.dataset.v),x=document.getElementById('so_txt').value.trim(),st=+document.getElementById('so_step').value;T.msg='';
 if(!x){T.msg='Type the new step text first.';return}s.draft={v:s.v+1,x:x.slice(0,200),s:st,by:T.me}};
A.so_ok=function(S,b){var T=init(S),s=find(T,b.dataset.v),d=s.draft,n=document.getElementById('so_ap').value.trim();
 if(!n){T.msg='Type the approver name first.';return}
 if(n.toLowerCase()===d.by.toLowerCase()){T.msg='Refused: the approver must be a different person from the one who proposed it ('+d.by+').';return}
 T.msg='';s.hist.unshift({v:s.v,eff:s.eff,steps:s.steps.slice(),acks:acks(s).slice(),by:d.by,ap:n.slice(0,40)});
 if(d.s<0||d.s>=s.steps.length)s.steps.push(d.x);else s.steps[d.s]=d.x;
 s.v=d.v;s.eff=Date.now();s.rev=Date.now()+365*DAY;s.acks[s.v]=[];s.draft=null};
A.so_drop=function(S,b){var T=init(S);T.msg='';find(T,b.dataset.v).draft=null};
window.SUITE_PULSE_sop=function(S){var T=init(S),n=T.list.length,r=T.list.filter(function(s){return mine(T,s)}).length,o=T.list.filter(late).length;
 return [['Rules and SOPs','SOPs read and signed (current version)',Math.round(r/n*100)+'%',Math.round(r/n*100),r<n?'w':''],['Rules and SOPs','Reviews overdue',o,Math.min(100,o*25),o?'r':'']]};
})();
