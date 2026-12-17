// Member home sign-in. Uses our own /api/auth (a secure cookie the page cannot read), the same sign-in as the Log in page.
// When the members area is not switched on (the server answers 503), the member home runs in demo mode.
(function(){
'use strict';
function $(s){return document.querySelector(s)}
function say(t,bad){var m=$('#authmsg');if(m){m.textContent=t;m.style.color=bad?'#b3261e':'#5b6770'}}
function call(body){
 return fetch('/api/auth',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  .then(function(r){return r.json().catch(function(){return{}}).then(function(d){d.status=r.status;return d})})
  .catch(function(){return{status:0}});
}
var state={checked:false,user:null,demo:false};
function me(){
 return call({action:'me'}).then(function(d){
  state.checked=true;
  if(d.status===200){state.user={id:d.email,email:d.email,email_confirmed_at:d.since||'yes',user_metadata:{full_name:d.name||''}};state.demo=false}
  else{state.user=null;state.demo=(d.status===503||d.status===0)}
  window.HFLAuth.user=state.user;
  return state;
 });
}
var A=window.HFLAuth={live:true,client:null,user:null};
// the small shape the tool pages ask for: getSession() says whether somebody is signed in (or the area is in demo mode)
A.client={auth:{getSession:function(){return me().then(function(s){return{data:{session:(s.user||s.demo)?{user:s.user}:null}}})}}};
function nameOf(u){var m=u.user_metadata||{};return m.full_name||m.name||(u.email||'Member').split('@')[0]}
A.nameOf=nameOf;
A.signOut=function(){call({action:'logout'}).then(function(){document.cookie='hfl_in=; Max-Age=0; Path=/';location.reload()})};
A.gate=function(start){
 me().then(function(s){
  if(s.user){start(s.user);return}
  if(s.demo){start(null);return}
  showForm(start);
 });
};
function showForm(start){
 $('#skeleton').hidden=true;var g=$('#gate');g.hidden=false;
 var box='width:100%;padding:10px;border:1px solid var(--line);border-radius:10px;font:inherit';
 g.innerHTML='<div class="card" style="max-width:440px;margin:40px auto"><div class="logo">HFL <span>Member</span></div><h2>Sign in</h2>'
  +'<p class="small">Use your HFL email.</p>'
  +'<label class="small">Email<br><input id="em" type="email" autocomplete="username" style="'+box+'"></label>'
  +'<label class="small"><br>Password<br><input id="pw" type="password" autocomplete="current-password" style="'+box+'"></label>'
  +'<p><button class="btn" id="signin" type="button" style="width:100%">Sign in</button></p>'
  +'<p><button class="btn o" id="link" type="button" style="width:100%">Email me a sign-in code instead</button></p>'
  +'<label class="small" id="codewrap" hidden>6-digit code from the email<br><input id="cd" inputmode="numeric" autocomplete="one-time-code" style="'+box+'"></label>'
  +'<p id="authmsg" class="small" role="status"></p></div>';
 function done(){me().then(function(s){if(s.user){$('#gate').hidden=true;start(s.user)}})}
 $('#signin').onclick=function(){var e=$('#em').value.trim(),p=$('#pw').value;if(!e||!p){say('Please enter your email and password.',1);return}
  say('Signing in…');call({action:'login',email:e,password:p}).then(function(d){
   if(d.status!==200){say('That did not work. Check your email and password, or use a sign-in code.',1);return}
   done()})};
 $('#link').onclick=function(){var e=$('#em').value.trim();if(!e){say('Type your email first.',1);return}
  say('Sending…');call({action:'magic',email:e}).then(function(d){
   if(d.status!==200){say('Could not send the code. Please try again.',1);return}
   $('#codewrap').hidden=false;say('Done. Type the 6-digit code from the email below.')})};
 $('#gate').addEventListener('input',function(ev){
  if(ev.target.id!=='cd')return;var v=ev.target.value.replace(/\s/g,'');
  if(/^\d{6}$/.test(v)){call({action:'verify',email:$('#em').value.trim(),code:v}).then(function(d){
   if(d.status!==200){say('That code did not work or has expired. Please ask for a new one.',1);return}
   done()})}});
}
})();
