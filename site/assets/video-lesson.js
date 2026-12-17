/* Video lesson player: caption language menu, chapters. Audio stays English. */
(function(){
  var v=document.getElementById('vl-video'); if(!v) return;
  var sel=document.getElementById('vl-cc'); var KEY='hfl-cc-lang';
  function setLang(code){
    var t=v.textTracks;
    for(var i=0;i<t.length;i++){ t[i].mode = (t[i].language===code) ? 'showing' : 'disabled'; }
    try{ localStorage.setItem(KEY,code); }catch(e){}
  }
  var saved=null; try{ saved=localStorage.getItem(KEY); }catch(e){}
  if(!saved){ var nl=(navigator.language||'en').toLowerCase();
    for(var j=0;j<sel.options.length;j++){ var o=sel.options[j].value.toLowerCase(); if(o!=='off' && (nl===o || nl.split('-')[0]===o.split('-')[0])){ saved=sel.options[j].value; break; } } }
  if(saved && sel.querySelector('option[value="'+saved+'"]')) sel.value=saved;
  sel.addEventListener('change',function(){ setLang(sel.value); });
  // Tracks load lazily in some browsers: apply once metadata is ready, and again on first play.
  setLang(sel.value);
  v.addEventListener('loadedmetadata',function(){ setLang(sel.value); });
  v.addEventListener('play',function once(){ setLang(sel.value); v.removeEventListener('play',once); });
  var chaps=[].slice.call(document.querySelectorAll('.vl-chap'));
  chaps.forEach(function(b){ b.addEventListener('click',function(){
    v.currentTime=parseFloat(b.getAttribute('data-at'))||0; var p=v.play(); if(p&&p.catch) p.catch(function(){});
    v.scrollIntoView({behavior:'smooth',block:'center'}); }); });
  v.addEventListener('timeupdate',function(){ var now=v.currentTime, cur=null;
    chaps.forEach(function(b){ if(parseFloat(b.getAttribute('data-at'))<=now+0.2) cur=b; });
    chaps.forEach(function(b){ b.classList.toggle('is-now', b===cur); }); });
  // Space / k toggles play when focus is not in a form control.
  document.addEventListener('keydown',function(e){
    if(e.target && /INPUT|SELECT|TEXTAREA|BUTTON|VIDEO/.test(e.target.tagName)) return;
    if(e.key===' '||e.key==='k'){ e.preventDefault(); v.paused ? v.play() : v.pause(); } });
})();
