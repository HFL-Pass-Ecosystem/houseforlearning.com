// HFL ONLY. Connects the Suite to member sign-in (same settings as member home: ../config.js + ../auth.js)
// and to the lesson player's saved progress. Never copied to other sites (make-copy.sh leaves it out).
// Signed out or no settings: demo mode, browser only. Signed in: progress is kept per member and,
// once the table in supabase/suite_state.sql exists, saved to the member's own row (only they can read it).
(function(){'use strict';
var C=window.SUITE_CONNECT={user:null,name:'',live:false,cloud:'off',lessons:[]};
// 1) Lesson player progress (same browser). Keys look like hfl.lp.<lesson id>.
try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf('hfl.lp.')===0){var v=JSON.parse(localStorage.getItem(k))||{};
 C.lessons.push({id:k.slice(7),done:!!v.done,answered:Object.keys(v.answers||{}).length,notes:(v.notes||[]).length,pos:Math.round(v.pos||0)})}}}catch(e){}
C.lessons.sort(function(a,b){return a.id<b.id?-1:1});
function bar(){var h=document.querySelector('header'),el=document.getElementById('who');if(!h)return;if(!el){el=document.createElement('span');el.id='who';el.className='pill';h.insertBefore(el,document.getElementById('reset'))}
 if(window.SUITE_KEY==='hfl'&&!document.getElementById('karma')){var a=document.createElement('a');a.id='karma';a.className='pill';a.href='../tools/karma/';a.textContent='Karma';h.insertBefore(a,el)}
 el.textContent=C.user?('Signed in: '+C.name+(C.cloud==='on'?' · saved to your account':C.cloud==='local'?' · saved on this device':'')):'Demo mode · not signed in'}
document.addEventListener('DOMContentLoaded',bar);
// 2) Sign-in
var A=window.HFLAuth;if(!A||!A.live||!A.client){return}
C.live=true;var cl=A.client,timer=null,SITE=window.SUITE_KEY||'hfl';
function push(S){if(!C.user||C.cloud!=='on')return;clearTimeout(timer);timer=setTimeout(function(){
 cl.from('suite_state').upsert({user_id:C.user.id,site:SITE,state:S,updated_at:new Date().toISOString()},{onConflict:'user_id,site'}).then(function(r){if(r&&r.error){C.cloud='local';bar()}})},800)}
window.SUITE_ONSAVE=function(S){push(S)};
function ready(f){if(window.HFLSuite)f();else document.addEventListener('DOMContentLoaded',f)}
cl.auth.getSession().then(function(r){var s=r&&r.data&&r.data.session;if(!s){bar();return}
 C.user=s.user;C.name=A.nameOf?A.nameOf(s.user):(s.user.email||'Member');A.user=s.user;
 ready(function(){cl.from('suite_state').select('state').eq('user_id',C.user.id).eq('site',SITE).maybeSingle().then(function(q){
  C.cloud=(q&&!q.error)?'on':'local';var cloud=q&&q.data&&q.data.state||null;
  var api=window.HFLSuite;if(api){var st=api.state();if(!st.myName||st.myName==='Demo Member')st.myName=C.name;
   api.useKey(api.key().replace(/\.u\.[^.]+$/,'')+'.u.'+C.user.id,cloud);var n=api.state();if(!n.myName||n.myName==='Demo Member')n.myName=C.name;api.refresh()}
  bar()})})},function(){bar()});
})();
