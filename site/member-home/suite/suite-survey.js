// Surveys and feedback room: answer, build (staff), results. Brand-neutral, demo data only. Nothing is sent anywhere.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var TYPES=[['scale','Scale 0 to 10'],['stars','Stars 1 to 5'],['one','Single choice'],['multi','Multi choice'],['text','Free text']],MAXQ=6;
var REC=[10,9,9,10,8,7,9,10,6,9,10,8,5,9,10,7,9,10,3,9],STR=[5,4,5,4,3,5,4,5,2,4,5,4,3,5,5,4,4,5,2,5],
 TXT=['More practice tasks please.','The live class was great.','Notes could be shorter.','Add more videos on tools.','Good pace.','Please add a quiz at the end.','Clear and simple.'];
function q(k,t,req,o){return {k:k,t:t,req:!!req,o:o||[]}}
function seed(){var s1={id:1,t:'How was your last course?',st:'open',qs:[q('scale','How likely are you to recommend this course to a friend?',1),q('stars','How many stars do you give the course?',1),q('one','Which part helped you most?',1,['Videos','Practice tasks','Live class','Notes']),q('text','Anything we should change?')],rs:[]};
 REC.forEach(function(r,i){s1.rs.push({who:'demo member '+(i+1),a:[r,STR[i],(i*3)%4,i%3===0?TXT[(i/3)|0]:'']})});
 var s2={id:2,t:'What should we teach next?',st:'open',qs:[q('multi','Pick the topics you want next',1,['Safety basics','Digital basics','Reading drawings','Spoken English','Money basics']),q('text','Any other topic?')],rs:[]};
 return [s1,s2]}
function init(S){if(!S.survey)S.survey={me:'Demo Member',v:'ans',sel:1,res:1,ed:0,n:3,msg:'',ok:'',list:seed()};return S.survey}
function get(T,id){return T.list.filter(function(s){return s.id===id})[0]}
function done(T,s){return s.rs.some(function(r){return r.who===T.me.toLowerCase()})}
function bar(v){return '<div class="bar"><i data-w="'+Math.max(0,Math.min(100,Math.round(v)))+'"></i></div>'}
function rec(s,qi){var a=s.rs.map(function(r){return r.a[qi]}).filter(function(x){return typeof x==='number'}),n=a.length;if(!n)return null;
 var p=a.filter(function(x){return x>=9}).length,d=a.filter(function(x){return x<=6}).length;return {n:n,p:Math.round(p/n*100),d:Math.round(d/n*100),s:Math.round(p/n*100)-Math.round(d/n*100)}}
function avg(s,qi){var a=s.rs.map(function(r){return r.a[qi]}).filter(function(x){return typeof x==='number'});return a.length?a.reduce(function(x,y){return x+y},0)/a.length:null}
function field(qq,i){var nm='sv_a'+i,r=function(vals,lab){return '<div class="row">'+vals.map(function(v,k){return '<label class="small"><input type="radio" class="chk" name="'+nm+'" value="'+v+'"> '+lab(v,k)+'</label>'}).join(' ')+'</div>'};
 if(qq.k==='scale')return r([0,1,2,3,4,5,6,7,8,9,10],function(v){return v})+'<div class="small">0 = not at all, 10 = for sure</div>';
 if(qq.k==='stars')return r([1,2,3,4,5],function(v){return v+'★'});
 if(qq.k==='one')return r(qq.o.map(function(o,k){return k}),function(v){return qq.o[v]});
 if(qq.k==='multi')return '<div class="row">'+qq.o.map(function(o,k){return '<label class="small"><input type="checkbox" class="chk" name="'+nm+'" value="'+k+'"> '+o+'</label>'}).join(' ')+'</div>';
 return '<textarea id="'+nm+'" rows="2" placeholder="Your answer"></textarea>'}
function vAns(T,esc){var open=T.list.filter(function(s){return s.st==='open'}),s=get(T,T.sel);if(!s||s.st!=='open')s=open[0];
 if(!s)return '<p class="small">No open surveys right now.</p>';
 return '<div class="card"><div class="row"><label class="small">Answering as</label><input id="sv_me" class="grow" value="'+esc(T.me)+'"><button class="o" data-a="sv_me">Change member</button></div><p class="small">One answer per member per survey.</p></div>'+
 '<p class="mt14">'+open.map(function(o){return '<button class="'+(o.id===s.id?'':'o')+'" data-a="sv_pick" data-i="'+o.id+'">'+esc(o.t)+(done(T,o)?' ✔':'')+'</button> '}).join('')+'</p>'+
 '<div class="card" id="sv_form"><h3>'+esc(s.t)+'</h3>'+(done(T,s)?'<p class="ok" id="sv_done">Thank you, already answered.</p>':
 s.qs.map(function(qq,i){var h=esc(qq.t);if(qq.k==='one'||qq.k==='multi')qq={k:qq.k,o:qq.o.map(esc)};return '<div class="mt14"><b>'+(i+1)+'. '+h+'</b>'+(s.qs[i].req?' <span class="bad">*</span>':' <span class="small">(optional)</span>')+field(qq,i)+'</div>'}).join('')+
 '<p class="small mt6"><span class="bad">*</span> = must answer</p><p><button class="g" data-a="sv_send" data-i="'+s.id+'">Send my answers</button></p>')+'</div>'}
function vBuild(T,esc){var e=get(T,T.ed);
 return '<div class="card"><h3>New survey</h3><div class="row"><input id="sv_t" class="grow" placeholder="Survey title"><button class="g" data-a="sv_new">Create draft</button></div></div>'+
 '<h3 class="mt14">All surveys</h3><div class="ov"><table id="sv_list"><tr><th>Title</th><th>Questions</th><th>Answers</th><th>Status</th><th>Action</th></tr>'+T.list.map(function(s){
  return '<tr><td>'+esc(s.t)+'</td><td>'+s.qs.length+'</td><td>'+s.rs.length+'</td><td><span class="pill">'+({draft:'Draft',open:'Open',closed:'Closed'})[s.st]+'</span></td><td>'+
  (s.st==='draft'?'<button class="o" data-a="sv_edit" data-i="'+s.id+'">Edit</button> <button class="g" data-a="sv_pub" data-i="'+s.id+'">Publish</button>':s.st==='open'?'<button class="o" data-a="sv_close" data-i="'+s.id+'">Close</button>':'<button class="o" data-a="sv_pub" data-i="'+s.id+'">Open again</button>')+'</td></tr>'}).join('')+'</table></div>'+
 (e&&e.st==='draft'?'<div class="card mt14" id="sv_ed"><h3>Editing: '+esc(e.t)+' ('+e.qs.length+' of '+MAXQ+' questions)</h3>'+(e.qs.length?e.qs.map(function(qq,i){
  return '<div class="row"><span class="grow">'+(i+1)+'. '+esc(qq.t)+' <span class="small">('+TYPES.filter(function(t){return t[0]===qq.k})[0][1]+(qq.o.length?': '+esc(qq.o.join(', ')):'')+(qq.req?', must answer':'')+')</span></span><button class="o" data-a="sv_up" data-i="'+i+'">↑</button><button class="o" data-a="sv_dn" data-i="'+i+'">↓</button><button class="o" data-a="sv_rm" data-i="'+i+'">Remove</button></div>'}).join(''):'<p class="small">No questions yet.</p>')+
  (e.qs.length<MAXQ?'<div class="mt14"><input id="sv_qt" placeholder="Question text"><div class="row mt6"><select id="sv_qk">'+TYPES.map(function(t){return '<option value="'+t[0]+'">'+t[1]+'</option>'}).join('')+'</select><input id="sv_qo" class="grow" placeholder="Choices, split by commas (for choice types)"></div><div class="row mt6"><label class="small"><input type="checkbox" class="chk" id="sv_qr"> Must answer</label><button data-a="sv_addq">Add question</button></div></div>':'<p class="small">Six questions is the limit.</p>')+'</div>':'')}
function vRes(T,esc){var s=get(T,T.res)||T.list[0];
 return '<p>'+T.list.map(function(o){return '<button class="'+(o.id===s.id?'':'o')+'" data-a="sv_rpick" data-i="'+o.id+'">'+esc(o.t)+'</button> '}).join('')+'</p>'+
 '<div class="card" id="sv_res"><h3>'+esc(s.t)+'</h3><p><b>Responses: <span id="sv_n">'+s.rs.length+'</span></b></p>'+s.qs.map(function(qq,i){var h='<div class="mt14"><b>'+(i+1)+'. '+esc(qq.t)+'</b>';
  if(qq.k==='scale'){var r=rec(s,i);return h+(r?'<p>Recommend score: <b class="'+(r.s>=30?'ok':r.s>=0?'warn':'bad')+'" id="sv_rec'+i+'">'+r.s+'</b></p><p class="small">How we count it: the % of people who gave 9 or 10 ('+r.p+'%) minus the % who gave 0 to 6 ('+r.d+'%). 7 and 8 are not counted. The score runs from -100 to 100.</p>':'<p class="small">No answers yet.</p>')+'</div>'}
  if(qq.k==='stars'){var a=avg(s,i);return h+(a==null?'<p class="small">No answers yet.</p>':'<p>Average stars: <b id="sv_avg'+i+'">'+a.toFixed(1)+'</b> of 5</p>'+bar(a/5*100))+'</div>'}
  if(qq.k==='text'){var t=s.rs.map(function(r){return r.a[i]}).filter(Boolean);return h+(t.length?'<ul>'+t.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>':'<p class="small">No text answers yet.</p>')+'</div>'}
  var n=s.rs.length||1;return h+qq.o.map(function(o,k){var c=s.rs.filter(function(r){var v=r.a[i];return Array.isArray(v)?v.indexOf(k)>-1:v===k}).length;
   return '<div class="row"><span class="grow">'+esc(o)+'</span>'+bar(c/n*100)+'<b>'+c+'</b></div>'}).join('')+'</div>'}).join('')+'</div>'}
R.tabs.push(['survey','🗳️ Surveys and feedback']);
R.compare.push(['Surveys','survey','Surveys and feedback','Survey and form builders with charts','D: two demo surveys, must-answer checks, one answer per member, staff builder with six question types, live results with recommend score','Results are shown in plain words, with the recommend score formula written out so anyone can check it']);
R.views.survey=function(S,esc){var T=init(S);
 return '<h2>Surveys and feedback (demo)</h2><p class="s">Answer short surveys, build new ones (staff), and see results. Answers stay in this browser. Demo data only.</p>'+
 '<p>'+[['ans','Answer'],['build','Build (staff)'],['res','Results']].map(function(x){return '<button class="'+(T.v===x[0]?'':'o')+'" data-a="sv_v" data-v="'+x[0]+'">'+x[1]+'</button> '}).join('')+'</p>'+
 (T.msg?'<p class="bad" id="sv_msg">'+esc(T.msg)+'</p>':'')+(T.ok?'<p class="ok" id="sv_ok">'+esc(T.ok)+'</p>':'')+
 (T.v==='build'?vBuild(T,esc):T.v==='res'?vRes(T,esc):vAns(T,esc))};
var A=R.acts;function val(id){var e=document.getElementById(id);return e?e.value.trim():''}
function cl(T){T.msg='';T.ok=''}
A.sv_v=function(S,b){var T=init(S);cl(T);T.v=b.dataset.v};
A.sv_pick=function(S,b){var T=init(S);cl(T);T.sel=+b.dataset.i};
A.sv_rpick=function(S,b){var T=init(S);cl(T);T.res=+b.dataset.i};
A.sv_me=function(S){var T=init(S),v=val('sv_me');cl(T);if(v)T.me=v.slice(0,40)};
A.sv_send=function(S,b){var T=init(S),s=get(T,+b.dataset.i),a=[],miss=0;cl(T);if(!s||s.st!=='open'||done(T,s))return;
 s.qs.forEach(function(qq,i){var nm='sv_a'+i,x;
  if(qq.k==='text')x=val(nm).slice(0,300);
  else if(qq.k==='multi')x=[].map.call(document.querySelectorAll('input[name='+nm+']:checked'),function(e){return +e.value});
  else{var e=document.querySelector('input[name='+nm+']:checked');x=e?+e.value:null}
  if(qq.req&&!miss&&(x===null||x===''||(Array.isArray(x)&&!x.length)))miss=i+1;a.push(x)});
 if(miss){T.msg='Please answer question '+miss+' before you send. Questions with * must be answered.';document.getElementById('sv_msg')||(function(){var p=document.createElement('p');p.className='bad';p.id='sv_msg';p.textContent=T.msg;document.getElementById('sv_form').prepend(p)})();
  var m=document.getElementById('sv_msg');m.textContent=T.msg;return false}
 s.rs.push({who:T.me.toLowerCase(),a:a});T.ok='Thank you! Your answers are saved.'};
A.sv_new=function(S){var T=init(S),t=val('sv_t').slice(0,80);cl(T);if(!t){T.msg='Type a survey title first.';return}T.list.push({id:T.n,t:t,st:'draft',qs:[],rs:[]});T.ed=T.n++;T.ok='Draft created. Add questions below.'};
A.sv_edit=function(S,b){var T=init(S);cl(T);T.ed=+b.dataset.i};
A.sv_addq=function(S){var T=init(S),e=get(T,T.ed),t=val('sv_qt').slice(0,120),k=val('sv_qk'),o=val('sv_qo').split(',').map(function(x){return x.trim().slice(0,40)}).filter(Boolean).slice(0,8);cl(T);
 if(!e||e.st!=='draft')return;if(e.qs.length>=MAXQ){T.msg='Six questions is the limit.';return}if(!t){T.msg='Type the question text first.';return}
 if((k==='one'||k==='multi')&&o.length<2){T.msg='A choice question needs at least 2 choices, split by commas.';return}
 e.qs.push(q(k,t,document.getElementById('sv_qr').checked,k==='one'||k==='multi'?o:[]))};
function mvq(S,b,d){var T=init(S),e=get(T,T.ed),i=+b.dataset.i,j=i+d;cl(T);if(!e||e.st!=='draft'||j<0||j>=e.qs.length)return;var x=e.qs[i];e.qs[i]=e.qs[j];e.qs[j]=x}
A.sv_up=function(S,b){mvq(S,b,-1)};A.sv_dn=function(S,b){mvq(S,b,1)};
A.sv_rm=function(S,b){var T=init(S),e=get(T,T.ed);cl(T);if(e&&e.st==='draft')e.qs.splice(+b.dataset.i,1)};
A.sv_pub=function(S,b){var T=init(S),s=get(T,+b.dataset.i);cl(T);if(!s)return;if(!s.qs.length){T.msg='Add at least one question before you publish.';return}s.st='open';if(T.ed===s.id)T.ed=0;T.ok='Published: members can answer now.'};
A.sv_close=function(S,b){var T=init(S),s=get(T,+b.dataset.i);cl(T);if(s&&s.st==='open'){s.st='closed';T.ok='Closed: no new answers.'}};
window.SUITE_PULSE_survey=function(S){var T=init(S),n=0,sc=null;T.list.forEach(function(s){n+=s.rs.length;if(sc===null)s.qs.forEach(function(qq,i){if(sc===null&&qq.k==='scale'){var r=rec(s,i);if(r)sc=r.s}})});
 return [['Surveys','Responses',n,Math.min(100,n*4),''],['Surveys','Recommend score',sc===null?'-':sc,sc===null?0:Math.max(0,sc),sc===null?'':sc<0?'r':sc<30?'w':'']]};
})();
