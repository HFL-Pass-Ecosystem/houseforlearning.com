// Practice exam room ("Career Launch practice"): demo multiple-choice bank, timed practice, review and history. Brand-neutral, demo data only.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var N=5,MINS=10,PASS=60,TZ='Asia/Dubai';
var T=['Safety basics','Reading drawings','Reporting','Customer talk'];
// [topic index, question, options, right index, why]
var BANK=[
[0,'Before you touch a machine for repair, what do you do first?',['Switch it off and lock it off','Wipe it clean','Call a friend','Start it to test'],0,'Switching off and locking off stops it starting while you work.'],
[0,'You see a wet floor in a walkway. What is best?',['Walk around it','Put up a sign and report it','Ignore it','Wait for it to dry'],1,'A sign warns others now, and a report gets it fixed.'],
[0,'Which item protects your eyes?',['Gloves','Ear plugs','Safety glasses','Boots'],2,'Safety glasses stop dust and bits hitting your eyes.'],
[1,'On a drawing, what does the scale 1:10 mean?',['1 cm on paper is 10 cm real','10 cm on paper is 1 cm real','It is 10 pages long','Nothing'],0,'The first number is the drawing, the second is the real size.'],
[1,'Where do you usually find the drawing title and date?',['In the middle','In the title block','On the back','Nowhere'],1,'The title block (often bottom right) holds title, date and version.'],
[1,'A dashed line on a drawing often shows...',['A hidden edge','A mistake','A cut','A colour'],0,'Dashed lines show edges you cannot see from that side.'],
[2,'A good job report starts with...',['A joke','What was done, where and when','Your salary','Nothing'],1,'Readers first need what, where and when.'],
[2,'You made a small mistake on a job. What do you write?',['Hide it','Blame someone','Say what happened and what you fixed','Write nothing'],2,'Honest reports build trust and help fix the cause.'],
[2,'Which is the clearest report line?',['Stuff done','Fixed it maybe','Replaced 2 lights in Room 4 at 10:30','Busy day'],2,'It says what, how many, where and when.'],
[3,'A customer is upset. What do you do first?',['Argue','Listen and let them finish','Walk away','Laugh'],1,'Listening first calms people and shows you care.'],
[3,'You do not know the answer to a customer question. Best reply?',['Guess','Say you will check and come back','Say it is not your job','Ignore it'],1,'Checking and coming back keeps trust.'],
[3,'At the end of a visit you should...',['Leave quietly','Explain what you did and ask if all is fine','Ask for a tip','Close the door hard'],1,'A short summary and a check closes the job well.']];
function init(S){if(!S.exam||typeof S.exam!=='object')S.exam={hist:[],cur:null,show:-1}}
function rng(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function shuffle(arr,seed){var r=rng(seed),a=arr.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),x=a[i];a[i]=a[j];a[j]=x}return a}
function pick(seed,topic){var all=shuffle(BANK.map(function(q,i){return i}),seed);if(topic<0)return all.slice(0,N);
 return all.filter(function(i){return BANK[i][0]===topic}).concat(all.filter(function(i){return BANK[i][0]!==topic})).slice(0,N)}
function left(c){return Math.max(0,MINS*60000-(Date.now()-c.start))}
function when(t){try{return new Intl.DateTimeFormat('en-GB',{timeZone:TZ,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(t))+' (Dubai)'}catch(e){return ''}}
function byTopic(h){var m=T.map(function(){return [0,0]});h.forEach(function(a){a.items.forEach(function(it){var q=BANK[it[0]];m[q[0]][1]++;if(it[1]===q[3])m[q[0]][0]++})});return m}
function weak(S){var m=byTopic(S.exam.hist),k=-1,lo=101;m.forEach(function(x,i){if(x[1]){var p=x[0]*100/x[1];if(p<lo){lo=p;k=i}}});return k}
function best(S){return S.exam.hist.reduce(function(a,h){return Math.max(a,h.score)},0)}
function start(S,topic){var seed=(Date.now()%1000000007)^Math.floor(Math.random()*1e6);S.exam.cur={seed:seed,topic:topic,ids:pick(seed,topic),ans:{},flag:{},i:0,start:Date.now()};S.exam.show=-1}
function submit(S,auto){var c=S.exam.cur;if(!c)return;var items=c.ids.map(function(id){return [id,c.ans[id]==null?-1:c.ans[id]]}),right=items.filter(function(it){return it[1]===BANK[it[0]][3]}).length,score=Math.round(right*100/items.length),
 h={t:Date.now(),score:score,pass:score>=PASS,topic:c.topic,auto:!!auto,items:items};S.exam.hist.push(h);S.exam.cur=null;S.exam.show=S.exam.hist.length-1;
 if(h.pass){var sk=(window.SUITE&&window.SUITE.skills)||[];byTopic([h]).forEach(function(x,ti){if(!x[1]||x[0]*100/x[1]<PASS)return;var k=-1;sk.forEach(function(s,i){if(s[0]===T[ti])k=i});
  if(k>-1&&Array.isArray(S.skills)&&typeof S.skills[k]==='number')S.skills[k]=Math.min(100,S.skills[k]+5)})}}
function bar(v,c){return '<div class="bar '+(c||'')+'"><i data-w="'+Math.max(0,Math.min(100,Math.round(v)))+'"></i></div>'}
R.tabs.push(['exam','📝 Practice exam']);
R.compare.push(['Exam','exam','Practice tests','Timed mock tests with score reports','D: 12-question demo bank, 5-question timed practice, flag for review, score, topic breakdown, answer review, history','Practise my weak topic in one tap; a pass also lifts your skill map']);
R.views.exam=function(S,esc){init(S);var E=S.exam,c=E.cur,h='<h2>Career Launch practice</h2><p class="s">Practice questions on safety, drawings, reporting and customer talk. '+N+' questions, '+MINS+' minutes, pass mark '+PASS+'%. Wrong answers do not lower anything. Demo only, saved in this browser.</p>';
 if(c&&!left(c)){submit(S,true);c=null}
 if(c){var id=c.ids[c.i],q=BANK[id],ml=Math.ceil(left(c)/60000);
  h+='<div class="card"><div class="row"><b class="grow">Question '+(c.i+1)+' of '+c.ids.length+'</b><span id="ex_left" class="pill'+(ml<=2?' bad':'')+'">'+ml+' min left</span></div>'+
  '<div class="row mt6">'+c.ids.map(function(x,k){return '<button class="'+(k===c.i?'':'o')+'" data-a="ex_go" data-i="'+k+'">'+(k+1)+(c.ans[x]!=null?' ✓':'')+(c.flag[x]?' ⚑':'')+'</button>'}).join(' ')+'</div>'+
  '<p class="small mt14">Topic: '+esc(T[q[0]])+'</p><h3 id="ex_q">'+esc(q[1])+'</h3>'+q[2].map(function(o,k){return '<div class="mt6"><button class="'+(c.ans[id]===k?'g':'o')+'" data-a="ex_pick" data-v="'+k+'">'+'ABCD'.charAt(k)+'. '+esc(o)+'</button></div>'}).join('')+
  '<div class="row mt14"><button class="o" data-a="ex_back">Back</button><button class="o" data-a="ex_flag">'+(c.flag[id]?'Unflag':'Flag for review')+'</button><button class="o" data-a="ex_next">Next</button><button data-a="ex_submit">Submit</button></div>'+
  '<p class="small">Answered '+Object.keys(c.ans).length+' of '+c.ids.length+' · Flagged '+Object.keys(c.flag).filter(function(k){return c.flag[k]}).length+'</p></div>'}
 else{var w=weak(S);h+='<div class="card"><div class="row"><button data-a="ex_start">Start practice ('+N+' questions)</button>'+(w>-1?'<button class="o" data-a="ex_weak">Practise my weak topic: '+esc(T[w])+'</button>':'<span class="small">Finish one practice to unlock "Practise my weak topic".</span>')+'</div></div>'}
 var a=E.hist[E.show];if(!c&&a){var bt=byTopic([a]);
  h+='<div class="card mt14" id="ex_res"><h3>Your score: <span class="'+(a.pass?'ok':'bad')+'">'+a.score+'% · '+(a.pass?'Pass':'Not yet')+'</span></h3>'+(a.auto?'<p class="small warn">Time ran out, so it was submitted for you.</p>':'')+(a.pass?'<p class="small">A pass adds +5 to the matching skills on your skill map.</p>':'<p class="small">Pass mark is '+PASS+'%. Try again any time.</p>')+
  bt.map(function(x,i){if(!x[1])return '';var p=Math.round(x[0]*100/x[1]);return '<div class="row"><span class="grow">'+esc(T[i])+'</span>'+bar(p,p<PASS?'r':'')+'<b>'+x[0]+'/'+x[1]+'</b></div>'}).join('')+
  '<h3 class="mt14">Review</h3>'+a.items.map(function(it,k){var q=BANK[it[0]],r=it[1]===q[3];return '<div class="task"><b>'+(k+1)+'. '+esc(q[1])+'</b><div class="small">Your answer: <span class="'+(r?'ok':'bad')+'">'+(it[1]<0?'(none)':esc(q[2][it[1]]))+'</span>'+(r?'':' · Right answer: <b>'+esc(q[2][q[3]])+'</b>')+'</div><div class="small">Why: '+esc(q[4])+'</div></div>'}).join('')+
  '<button class="o mt6" data-a="ex_close">Close result</button></div>'}
 h+='<div class="card mt14"><h3>Attempts</h3><p class="small">Attempts: <b id="ex_n">'+E.hist.length+'</b> · Best score: <b id="ex_best">'+best(S)+'%</b></p>'+(E.hist.length?'<div class="ov"><table><tr><th>When</th><th>Focus</th><th>Score</th><th></th></tr>'+E.hist.slice().reverse().map(function(x,k){var i=E.hist.length-1-k;return '<tr><td>'+esc(when(x.t))+'</td><td>'+(x.topic>-1?esc(T[x.topic]):'Mixed')+'</td><td class="'+(x.pass?'ok':'bad')+'">'+x.score+'%</td><td><button class="o" data-a="ex_view" data-i="'+i+'">Review</button></td></tr>'}).join('')+'</table></div>':'<p class="small">No attempts yet.</p>')+'</div>';
 return h};
var A=R.acts;
function cur(S){init(S);return S.exam.cur}
A.ex_start=function(S){init(S);if(S.exam.cur)return false;start(S,-1)};
A.ex_weak=function(S){init(S);var w=weak(S);if(S.exam.cur||w<0)return false;start(S,w)};
A.ex_pick=function(S,b){var c=cur(S);if(!c)return false;var v=+b.dataset.v;if(!(v>=0&&v<4))return false;c.ans[c.ids[c.i]]=v};
A.ex_next=function(S){var c=cur(S);if(!c)return false;if(c.i<c.ids.length-1)c.i++};
A.ex_back=function(S){var c=cur(S);if(!c)return false;if(c.i>0)c.i--};
A.ex_go=function(S,b){var c=cur(S),i=+b.dataset.i;if(!c||!(i>=0&&i<c.ids.length))return false;c.i=i};
A.ex_flag=function(S){var c=cur(S);if(!c)return false;var id=c.ids[c.i];if(c.flag[id])delete c.flag[id];else c.flag[id]=1};
A.ex_submit=function(S){if(!cur(S))return false;submit(S,false)};
A.ex_view=function(S,b){init(S);var i=+b.dataset.i;if(S.exam.cur||!S.exam.hist[i])return false;S.exam.show=i};
A.ex_close=function(S){init(S);S.exam.show=-1};
window.SUITE_PULSE_exam=function(S){init(S);var n=S.exam.hist.length,b=best(S);return [['Practice exam','Attempts',n,Math.min(100,n*20)],['Practice exam','Best score',b+'%',b,n?(b>=PASS?'':'w'):'']]};
})();
