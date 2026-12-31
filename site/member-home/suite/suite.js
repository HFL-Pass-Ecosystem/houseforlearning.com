(function(){'use strict';
var D=window.SUITE,CFG=window.SUITE_CFG,KEY='hfl.suite.v1.'+window.SUITE_KEY,$=function(s){return document.querySelector(s)};
function esc(s){var d=document.createElement('div');d.textContent=s==null?'':s;return d.innerHTML}
function fresh(){return{tab:'compare',skills:D.skills.map(function(s){return s[1]}),streak:2,goal:20,mins:0,card:0,box:D.cards.map(function(){return 0}),seen:[],
 ledger:[['Welcome task (demo)',5]],ref:'HFL-DEMO-REF1',refs:0,free:[],calc:100,
 outline:JSON.parse(JSON.stringify(D.outline)),status:0,gates:{goal:0,q:0,words:0,access:0},reviewer:'',
 nudges:[],grades:{},att:{},kit:[0,0,0],
 tasks:D.tasks.map(function(t){return t.slice()}),team:D.team.slice(),time:{},
 q:'',cat:'all',sort:'rating',orders:{},rated:{},flt:0,cmp:'all'}}
var S;try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){}S=S||fresh();
function save(){S.t=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}if(window.SUITE_ONSAVE)try{window.SUITE_ONSAVE(S,KEY)}catch(e){}}
var TABS=[['compare','⚖️ Compare'],['lms','📚 Learn (LMS)'],['ems','💰 Earn (EMS)'],['ams','✍️ Author (AMS)'],['tms','🧑‍🏫 Trainer (TMS)'],['work','💼 Workplace'],['market','🛒 Marketplace'],['career','🧭 Career']];
var RM=window.SUITE_ROOMS||{tabs:[],views:{},acts:{},input:{},compare:[]};TABS=TABS.concat(RM.tabs);D.compare=D.compare.concat(RM.compare.filter(function(r){return CFG.tabs.indexOf(r[1])>-1}));
function bar(v,cls){return '<div class="bar '+(cls||'')+'"><i data-w="'+Math.max(0,Math.min(100,Math.round(v)))+'"></i></div>'}
function money(n){return '$'+n.toFixed(2)}
// ---- compare
function vCompare(){var sys=['all','LMS','EMS','AMS','TMS','Work','Career','Market'].concat(RM.compare.filter(function(r){return CFG.tabs.indexOf(r[1])>-1}).map(function(r){return r[0]}));
 var rows=D.compare.filter(function(r){return S.cmp==='all'||r[0]===S.cmp});
 return '<h2>They have / we have + more</h2><p class="s">"World-class" means the common best features we found across leading learning, author, trainer, earning, workplace and marketplace systems (no brand names). <b>D</b> = works in this demo now. <b>P</b> = planned.</p>'+
 '<div class="card wb"><b>Your Google AI link:</b> <span class="small">I could not open it from here. Paste its text in the chat and I will add a column called "From your link" with a tick for every point we match.</span></div>'+
 '<p>'+sys.map(function(s){return '<button class="'+(S.cmp===s?'':'o')+'" data-a="cmp" data-v="'+s+'">'+(s==='all'?'All':s)+'</button> '}).join('')+'</p>'+
 '<div class="ov"><table><tr><th>Area</th><th>World-class platforms</th><th>We have</th><th>We go beyond</th><th></th></tr>'+
 rows.map(function(r){var d=r[4].charAt(0)==='D';return '<tr><td><b>'+esc(r[0])+'</b><br>'+esc(r[2])+'</td><td class="t">'+esc(r[3])+'</td><td class="w"><span class="'+(d?'ok':'warn')+'">'+(d?'✔ ':'… ')+'</span>'+esc(r[4].slice(3))+'</td><td class="p">'+esc(r[5])+'</td><td><button class="o" data-a="tab" data-v="'+r[1]+'">Try it</button></td></tr>'}).join('')+'</table></div>'}
// ---- lms
function weakest(){var m=0;S.skills.forEach(function(v,i){if(v<S.skills[m])m=i});return m}
function vLms(){var w=weakest(),due=S.box.map(function(b,i){return i}).filter(function(i){return S.box[i]<3});
 var c=D.cards[S.card%D.cards.length];
 return '<h2>Learning (LMS)</h2><div class="grid">'+
 '<div class="card"><h3>My skills map</h3>'+D.skills.map(function(s,i){return '<div class="row"><span class="grow">'+esc(s[0])+'</span>'+bar(S.skills[i],S.skills[i]<30?'r':S.skills[i]<50?'w':'')+'<b>'+S.skills[i]+'%</b><button class="o" data-a="check" data-i="'+i+'">3-tap check</button></div>'}).join('')+
 '<p id="qz"></p></div>'+
 '<div class="card"><h3>Your next step</h3><p><b>Practise: '+esc(D.skills[w][0])+'</b> (your lowest skill, '+S.skills[w]+'%).</p><p class="small">Earn link: people with this skill can take demo gigs like "'+esc(['Site safety check','Drawing help','Panel labelling','Tool kit check','Reporting helper','Customer call','Maths tutor','Digital helper'][w])+'" (Marketplace tab).</p>'+
 '<p><button data-a="study">I studied 10 minutes</button> <button class="o" data-a="listen">🔊 Listen to tip</button></p>'+
 '<h3>Daily goal</h3><div class="row"><span class="grow">'+S.mins+' of '+S.goal+' minutes today</span>'+bar(S.mins/S.goal*100)+'</div>'+
 '<p>Goal minutes: <select data-a="goal">'+[10,20,30,45].map(function(g){return '<option'+(g===S.goal?' selected':'')+'>'+g+'</option>'}).join('')+'</select></p>'+
 '<p>🔥 Streak: <b>'+S.streak+' days</b> '+(S.mins>=S.goal?'<span class="ok">goal met today</span>':'<span class="small">meet the goal to keep it</span>')+'</p>'+
 (window.SUITE_KEY==='hfl'?'<p><a href="../lesson-player/index.html">Open the lesson player</a></p>':'')+'</div>'+
 '<div class="card"><h3>Review cards ('+due.length+' due)</h3>'+(due.length?'<div class="card iv"><b>'+esc(c[0])+'</b><div id="ans" class="small"></div></div><p><button class="o" data-a="show">Show answer</button> <button class="g" data-a="know">I know it</button> <button data-a="again">Again</button></p><p class="small">Card comes back after 1, 3 or 7 days (demo shows the next gap).</p>':'<p class="ok">All cards done for today.</p>')+'<div id="gap" class="small"></div></div></div>'}
// ---- ems
function vEms(){var bal=S.ledger.reduce(function(a,l){return a+l[1]},0),fee=S.calc*.2;
 return '<h2>Earning (EMS)</h2><div class="grid">'+
 '<div class="card"><h3>My wallet: '+money(bal)+'</h3>'+S.ledger.slice().reverse().map(function(l){return '<div class="row"><span class="grow">'+esc(l[0])+'</span><b class="'+(l[1]<0?'bad':'ok')+'">'+(l[1]<0?'-':'+')+money(Math.abs(l[1]))+'</b></div>'}).join('')+
 '<p><button data-a="earn">Finish a demo task (+$12)</button> <button class="o" data-a="payout" '+(bal<=0?'disabled':'')+'>Request payout (bank or UPI, demo)</button></p><p class="small">Demo money only. No real payment happens.</p></div>'+
 '<div class="card"><h3>Pay as you go calculator</h3><p>Price of the work (USD): <input type="number" min="0" id="calc" value="'+S.calc+'" data-a="calc"></p>'+
 '<div class="row"><span class="grow">Price</span><b>'+money(S.calc)+'</b></div><div class="row"><span class="grow">Admin charge 20% (added on top)</span><b>'+money(fee)+'</b></div><div class="row"><span class="grow"><b>Buyer pays</b></span><b>'+money(S.calc+fee)+'</b></div><div class="row"><span class="grow"><b>Earner receives</b></span><b class="ok">'+money(S.calc)+'</b></div><p class="small">Tax and policy are the owner\'s call. Accountant check pending.</p></div>'+
 '<div class="card"><h3>Referral</h3><p>Your code: <b>'+esc(S.ref)+'</b></p><p>Friends joined (demo): <b>'+S.refs+'</b> <button class="o" data-a="ref">Add a friend (demo)</button></p><p class="small">Reward rules are set by the owner. Nothing is paid automatically.</p></div>'+
 '<div class="card"><h3>Free offers</h3>'+['Free starter lesson','Free profile check','Free first listing','Free voice practice','Free mentor hello'].map(function(o,i){var c=S.free.indexOf(i)>-1;return '<div class="row"><span class="grow">'+o+'</span><button class="'+(c?'o':'g')+'" data-a="free" data-i="'+i+'" '+(c?'disabled':'')+'>'+(c?'Claimed':'Claim')+'</button></div>'}).join('')+'</div></div>'}
// ---- ams
var GATES=[['goal','Goal written in one line'],['q','At least one pause question per lesson'],['words','Lesson words (transcript) added'],['access','Access check: plain words, picture notes']],STAT=['Draft','Review','Approved','Published'];
function vAms(){var ok=GATES.every(function(g){return S.gates[g[0]]}),n=S.outline.reduce(function(a,m){return a+m[1].length},0);
 return '<h2>Author studio (AMS)</h2><div class="step">'+STAT.map(function(s,i){return '<span class="'+(i<=S.status?'on':'')+'">'+s+'</span>'}).join('')+'</div><div class="grid">'+
 '<div class="card"><h3>Course outline ('+n+' lessons)</h3>'+S.outline.map(function(m,mi){return '<div class="row"><b class="grow">'+esc(m[0])+'</b><button class="o" data-a="mup" data-i="'+mi+'">↑</button><button class="o" data-a="mdn" data-i="'+mi+'">↓</button></div>'+m[1].map(function(l,li){return '<div class="row pl"><span class="grow">'+esc(l)+'</span><button class="o" data-a="lup" data-i="'+mi+'" data-j="'+li+'">↑</button><button class="o" data-a="ldn" data-i="'+mi+'" data-j="'+li+'">↓</button></div>'}).join('')+'<div class="row pl"><input placeholder="New lesson title" id="nl'+mi+'"><button data-a="addl" data-i="'+mi+'">Add lesson</button></div>'}).join('')+
 '<p><input placeholder="New module title" id="nm"> <button data-a="addm">Add module</button></p></div>'+
 '<div class="card"><h3>Publish checklist</h3>'+GATES.map(function(g){return '<label class="row"><input type="checkbox" class="chk" data-a="gate" data-v="'+g[0]+'" '+(S.gates[g[0]]?'checked':'')+'><span class="grow">'+g[1]+'</span></label>'}).join('')+
 '<p>'+bar(GATES.filter(function(g){return S.gates[g[0]]}).length/GATES.length*100)+'</p><p>Reviewer: <input id="rv" placeholder="Reviewer name (demo)" value="'+esc(S.reviewer)+'" data-a="rv"></p>'+
 '<p><button data-a="adv" '+(S.status>=3||(S.status===0&&!ok)||(S.status===1&&!S.reviewer.trim())?'disabled':'')+'>Move to: '+(STAT[S.status+1]||'done')+'</button></p><p class="small">'+(S.status===0&&!ok?'Tick all four checks to send for review.':S.status===1&&!S.reviewer.trim()?'Type a reviewer name to approve.':S.status>=3?'Published (demo only, nothing is live).':'Ready.')+'</p>'+
 '<p class="small">AI outline helper: off (no paid AI). Use the lesson templates in your head for now.</p></div></div>'}
// ---- tms
function risk(l){var r=[];if(l[1]<40)r.push('progress under 40%');if(l[2]>=5)r.push('not seen for '+l[2]+' days');return r}
function vTms(){var L=D.learners.filter(function(l){return !S.flt||risk(l).length});
 return '<h2>Trainer studio (TMS)</h2><div class="grid"><div class="card full"><h3>My cohort</h3><p><label><input type="checkbox" class="chk" data-a="flt" '+(S.flt?'checked':'')+'> Show only learners at risk</label></p><div class="ov"><table><tr><th>Learner</th><th>Progress</th><th>Last seen</th><th>Status</th><th>Here today</th><th></th></tr>'+
 L.map(function(l){var r=risk(l),i=D.learners.indexOf(l);return '<tr><td>'+esc(l[0])+'</td><td>'+bar(l[1],l[1]<40?'r':l[1]<60?'w':'')+l[1]+'%</td><td>'+l[2]+'d ago</td><td>'+(r.length?'<span class="bad">At risk:</span> '+r.join(', '):'<span class="ok">On track</span>')+'</td><td><input type="checkbox" class="chk" data-a="att" data-i="'+i+'" '+(S.att[i]?'checked':'')+'></td><td>'+(S.nudges.indexOf(i)>-1?'<span class="small">Nudge sent</span>':'<button class="o" data-a="nudge" data-i="'+i+'">Send nudge</button>')+'</td></tr>'}).join('')+'</table></div></div>'+
 '<div class="card"><h3>Grading queue ('+D.grading.filter(function(g,i){return !S.grades[i]}).length+' waiting)</h3>'+D.grading.map(function(g,i){var d=S.grades[i];return '<div class="row"><span class="grow"><b>'+esc(g[0])+'</b><br><span class="small">'+esc(g[1])+'</span></span>'+(d?'<span class="ok">Score '+d.s+': '+esc(d.f)+'</span>':'<input type="number" min="0" max="100" placeholder="Score" class="w80" id="gs'+i+'"><input placeholder="Feedback" id="gf'+i+'"><button data-a="grade" data-i="'+i+'">Save</button>')+'</div>'}).join('')+'<p class="small">Learner questions from the lesson player will land here too.</p></div>'+
 '<div class="card"><h3>Class kit (before you teach)</h3>'+['Test your sound','Open your slides','Read learner questions'].map(function(k,i){return '<label class="row"><input type="checkbox" class="chk" data-a="kit" data-i="'+i+'" '+(S.kit[i]?'checked':'')+'><span class="grow">'+k+'</span></label>'}).join('')+'<p>'+(S.kit.every(Boolean)?'<span class="ok">Ready to teach. Join: room, screen or both.</span>':'<span class="small">Finish the checklist.</span>')+'</p></div></div>'}
// ---- work
function vWork(){var names=['To do','Doing','Done'];
 return '<h2>Workplace</h2><div class="card"><h3>Task board</h3><div class="cols">'+names.map(function(n,c){return '<div class="col"><h4>'+n+'</h4>'+S.tasks.map(function(t,i){return t[1]===c?'<div class="task">'+esc(t[0])+'<div class="small">'+(S.time[i]||0)+' min logged</div><div class="mt6">'+(c>0?'<button class="o" data-a="mv" data-i="'+i+'" data-v="'+(c-1)+'">←</button> ':'')+(c<2?'<button class="o" data-a="mv" data-i="'+i+'" data-v="'+(c+1)+'">→</button> ':'')+'<button class="o" data-a="log" data-i="'+i+'">+15 min</button></div></div>':''}).join('')+'</div>'}).join('')+'</div><p><input id="nt" placeholder="New task" class="mw"> <button data-a="addt">Add task</button></p></div>'+
 '<div class="card mt14"><h3>Team room</h3>'+S.team.map(function(m){return '<div class="msg'+(m[0]==='You'?' me':'')+'"><b>'+esc(m[0])+'</b><br>'+esc(m[1])+'</div>'}).join('')+'<p><input id="tm" placeholder="Write to the team"> <button data-a="say">Send</button></p></div>'}
// ---- market
var STEPS=['Request','Pay (held)','Deliver','Release'];
function vMarket(){var L=D.listings.map(function(l,i){return l.concat([i])}).filter(function(l){return (S.cat==='all'||l[1]===S.cat)&&l[0].toLowerCase().indexOf(S.q.toLowerCase())>-1});
 L.sort(function(a,b){return S.sort==='price'?a[2]-b[2]:b[3]-a[3]});
 return '<h2>Marketplace</h2><div class="card"><div class="grid"><input id="mq" placeholder="Search listings" value="'+esc(S.q)+'" data-a="q"><select data-a="cat">'+['all','course','kit','hours','service'].map(function(c){return '<option'+(c===S.cat?' selected':'')+'>'+c+'</option>'}).join('')+'</select><select data-a="sort"><option value="rating"'+(S.sort==='rating'?' selected':'')+'>Best rated</option><option value="price"'+(S.sort==='price'?' selected':'')+'>Lowest price</option></select></div></div><div class="grid" class="mt14">'+
 (L.map(function(l){var i=l[4],st=S.orders[i],fee=l[2]*.2;return '<div class="card"><h3>'+esc(l[0])+'</h3><p><span class="pill">'+l[1]+'</span> ⭐ '+l[3]+'</p><p>Price '+money(l[2])+' + admin 20% '+money(fee)+' = <b>'+money(l[2]+fee)+'</b></p>'+
 (st==null?'<button data-a="order" data-i="'+i+'">Request this</button>':'<div class="step">'+STEPS.map(function(s,k){return '<span class="'+(k<=st?'on':'')+'">'+s+'</span>'}).join('')+'</div>'+(st<3?'<button data-a="next" data-i="'+i+'">'+(['','Pay (held, demo)','Mark delivered','Release payment'][st+1]||'')+'</button>':(S.rated[i]?'<span class="ok">Thanks, you rated '+S.rated[i]+' stars</span>':'Rate: '+[1,2,3,4,5].map(function(r){return '<button class="o" data-a="rate" data-i="'+i+'" data-v="'+r+'">'+r+'</button>'}).join(' '))))+'</div>'}).join('')||'<p>No listings match.</p>')+'</div><p class="small">Simulated steps only. Money is held until you press Release. Reviews open after release.</p>'}
function PD(){return window.PORTAL}
function ticked(id){return (S.steps&&S.steps[id])||[]}
function roleMatch(ids){var n=0;ids.forEach(function(i){n+=ticked(i).length});return Math.round(n/(7*ids.length)*100)}
function nextStep(ids){for(var k=0;k<ids.length;k++){var t=PD().topics.filter(function(x){return x.id===ids[k]})[0];for(var l=0;l<7;l++){if(ticked(ids[k]).indexOf(l)<0)return [t.title,l,t.pathway[l]]}}return null}
function vCareer(){var P=PD();if(!P)return '<h2>Career portal</h2><div class="card wb">Career content for this site is not loaded yet.</div>';
 var q=(S.cq||'').toLowerCase(),R=Object.keys(P.roles).map(function(r){return [r,P.roles[r],roleMatch(P.roles[r])]}).filter(function(r){return !q||r[0].toLowerCase().indexOf(q)>-1}).sort(function(a,b){return b[2]-a[2]||a[0].localeCompare(b[0])});
 var credits=Object.keys(S.steps||{}).reduce(function(a,k){return a+S.steps[k].length},0);
 return '<h2>Career portal</h2><p class="s">Tick the steps you can already do. The match % for each role is ticked steps out of 7 per topic. Demo progress, saved in this browser.</p><div class="card"><b>'+credits+' steps ticked</b> · '+R.length+' roles shown <input id="cq" placeholder="Search roles" value="'+esc(S.cq||'')+'" data-a="cq"></div><div class="grid mt14">'+R.slice(0,30).map(function(r){var open=S.openRole===r[0],nx=nextStep(r[1]);
 return '<div class="card"><h3>'+esc(r[0])+(S.goal2===r[0]?' <span class="pill">My goal</span>':'')+'</h3><div class="row"><span class="grow">Match</span>'+bar(r[2],r[2]<20?'r':r[2]<50?'w':'')+'<b>'+r[2]+'%</b></div><p class="small">'+r[1].length+' topic(s)</p>'+(nx?'<p><b>Next step:</b> '+esc(nx[2])+'<br><span class="small">'+esc(P.levels[nx[1]])+' · '+esc(nx[0])+'</span></p>':'<p class="ok">All steps done</p>')+
 '<button class="o" data-a="role" data-v="'+esc(r[0])+'">'+(open?'Hide steps':'Show steps')+'</button> <button class="'+(S.goal2===r[0]?'o':'')+'" data-a="goalc" data-v="'+esc(r[0])+'">'+(S.goal2===r[0]?'Goal set':'Make this my goal')+'</button>'+
 (open?r[1].map(function(id){var t=P.topics.filter(function(x){return x.id===id})[0];return '<div class="mt14"><b>'+esc(t.title)+'</b>'+t.pathway.map(function(p,l){return '<label class="row"><input type="checkbox" class="chk" data-a="step" data-id="'+id+'" data-i="'+l+'"'+(ticked(id).indexOf(l)>-1?' checked':'')+'><span class="grow"><span class="small">'+esc(P.levels[l])+'</span><br>'+esc(p)+'</span></label>'}).join('')+'</div>'}).join(''):'')+'</div>'}).join('')+'</div>'+(R.length>30?'<p class="small">Showing the first 30. Use search to find others.</p>':'')}
var V={career:vCareer,compare:vCompare,lms:vLms,ems:vEms,ams:vAms,tms:vTms,work:vWork,market:vMarket};
Object.keys(RM.views).forEach(function(k){V[k]=function(){return RM.views[k](S,esc)}});
document.title=CFG.title+' (demo)';$('#ttl').textContent=CFG.title;$('#home').href=CFG.home;$('#home').textContent='← '+CFG.homeLabel;document.documentElement.style.setProperty('--b',CFG.accent);
TABS=TABS.filter(function(t){return CFG.tabs.indexOf(t[0])>-1});if(!TABS.some(function(t){return t[0]===S.tab}))S.tab=TABS[0][0];
function render(keepFocus){var f=document.activeElement&&document.activeElement.id,pos=document.activeElement&&document.activeElement.selectionStart;
 $('#tabs').innerHTML=TABS.map(function(t){return '<button data-a="tab" data-v="'+t[0]+'" class="'+(S.tab===t[0]?'on':'')+'">'+t[1]+'</button>'}).join('');
 $('#main').innerHTML=V[S.tab]();document.querySelectorAll('#main i[data-w]').forEach(function(e){e.style.width=e.dataset.w+'%'});save();
 if(keepFocus&&f&&$('#'+f)){var e=$('#'+f);e.focus();try{e.setSelectionRange(pos,pos)}catch(x){}}}
document.addEventListener('click',function(e){var b=e.target.closest('[data-a]');if(!b||b.tagName==='INPUT'||b.tagName==='SELECT')return;act(b.dataset.a,b,e)});
document.addEventListener('change',function(e){var b=e.target;if(b.dataset&&b.dataset.a&&(b.tagName==='INPUT'||b.tagName==='SELECT'))act(b.dataset.a,b,e)});
document.addEventListener('input',function(e){var b=e.target,a=b.dataset&&b.dataset.a;if(a==='q'){S.q=b.value;render(true)}else if(a==='cq'){S.cq=b.value;render(true)}else if(a==='calc'){S.calc=Math.max(0,+b.value||0);render(true)}else if(a==='rv'){S.reviewer=b.value;render(true)}else if(RM.input[a]){RM.input[a](S,b);render(true)}});
$('#reset').onclick=function(){S=fresh();render()};
function mv(a,i,j){if(j<0||j>=a.length)return;var t=a[i];a[i]=a[j];a[j]=t}
function act(a,b){var i=+b.dataset.i,j=+b.dataset.j,v=b.dataset.v,R=true;
 switch(a){
 case'goalc':S.goal2=v;break;case'role':S.openRole=S.openRole===v?'':v;break;case'step':S.steps=S.steps||{};var arr=S.steps[b.dataset.id]=S.steps[b.dataset.id]||[];var ix=arr.indexOf(i);if(b.checked&&ix<0)arr.push(i);if(!b.checked&&ix>-1)arr.splice(ix,1);break;
 case'tab':S.tab=v;window.scrollTo(0,0);break;case'cmp':S.cmp=v;break;
 case'check':var q=D.quiz[D.skills[i][0]];var h='<b>'+esc(q[0])+'</b><br>'+q[1].map(function(o,k){return '<button class="o" data-a="ans" data-i="'+i+'" data-v="'+k+'">'+esc(o)+'</button>'}).join(' ');render();$('#qz').innerHTML=h;R=false;break;
 case'ans':var ok=+v===D.quiz[D.skills[i][0]][2];S.skills[i]=Math.min(100,S.skills[i]+(ok?10:2));render();$('#qz').innerHTML=ok?'<span class="ok">Right. Skill went up.</span>':'<span class="bad">Not quite. Try the lesson again.</span>';R=false;break;
 case'study':S.mins+=10;var w=weakest();S.skills[w]=Math.min(100,S.skills[w]+3);if(S.mins>=S.goal&&!S.streakDone){S.streak++;S.streakDone=1}break;
 case'goal':S.goal=+b.value;break;
 case'listen':if('speechSynthesis' in window){speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance('Off, test, dry, buddy.'))}R=false;break;
 case'show':$('#ans').textContent=D.cards[S.card%D.cards.length][1];R=false;break;
 case'know':S.box[S.card%D.cards.length]++;S.card++;render();$('#gap').textContent='Nice. Next time in '+[1,3,7][Math.min(2,S.box[(S.card-1)%D.cards.length]-1)]+' days.';R=false;break;
 case'again':S.box[S.card%D.cards.length]=0;S.card++;break;
 case'earn':S.ledger.push(['Demo task done',12]);break;
 case'payout':var bal=S.ledger.reduce(function(x,l){return x+l[1]},0);if(bal>0)S.ledger.push(['Payout request (demo, bank/UPI)',-bal]);break;
 case'ref':S.refs++;break;case'free':S.free.push(i);S.ledger.push(['Free offer claimed (no cost)',0]);break;
 case'mup':mv(S.outline,i,i-1);break;case'mdn':mv(S.outline,i,i+1);break;case'lup':mv(S.outline[i][1],j,j-1);break;case'ldn':mv(S.outline[i][1],j,j+1);break;
 case'addl':var x=$('#nl'+i).value.trim();if(x)S.outline[i][1].push(x);break;
 case'addm':var m=$('#nm').value.trim();if(m)S.outline.push([m,[]]);break;
 case'gate':S.gates[v]=b.checked?1:0;break;
 case'adv':S.status++;break;
 case'flt':S.flt=b.checked?1:0;break;case'att':S.att[i]=b.checked;break;case'nudge':S.nudges.push(i);break;
 case'grade':var s=+$('#gs'+i).value,f=$('#gf'+i).value.trim();if(s>=0&&f)S.grades[i]={s:s,f:f};break;
 case'kit':S.kit[i]=b.checked?1:0;break;
 case'mv':S.tasks[i][1]=+v;break;case'log':S.time[i]=(S.time[i]||0)+15;break;
 case'addt':var t=$('#nt').value.trim();if(t)S.tasks.push([t,0]);break;
 case'say':var tx=$('#tm').value.trim();if(tx)S.team.push(['You',tx]);break;
 case'cat':S.cat=b.value;break;case'sort':S.sort=b.value;break;
 case'order':S.orders[i]=0;break;case'next':S.orders[i]++;break;case'rate':S.rated[i]=+v;break;
 default:R=RM.acts[a]?RM.acts[a](S,b,esc)!==false:false}
 if(R)render()}
render();window.HFLSuite={state:function(){return S},refresh:function(){render()},key:function(){return KEY},
 useKey:function(k,cloud){var o=S,n=null;try{n=JSON.parse(localStorage.getItem(k))}catch(e){}if(cloud&&(!n||(cloud.t||0)>(n.t||0)))n=cloud;KEY=k;S=n||o;S.tab=o.tab;render()}};
})();
