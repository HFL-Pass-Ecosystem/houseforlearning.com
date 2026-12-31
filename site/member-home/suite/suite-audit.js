// Audit log room (staff): tamper-evident activity log for the whole Suite. Brand-neutral, demo only. Nothing leaves the browser.
(function(){'use strict';
var R=window.SUITE_ROOMS;if(!R)return;
var ui={f:'all',chk:'',exp:''};
function hash(s){var a=5381,b=2166136261>>>0,i,c;for(i=0;i<s.length;i++){c=s.charCodeAt(i);a=((a<<5)+a+c)>>>0;b=Math.imul(b^c,16777619)>>>0}return ('00000000'+a.toString(16)).slice(-8)+('00000000'+b.toString(16)).slice(-8)}
function body(e){return JSON.stringify([e.t,e.tab,e.action,e.detail])}
function list(S){if(!Array.isArray(S.audit))S.audit=[];return S.audit}
function verify(S){var L=list(S),i;for(i=0;i<L.length;i++){if(i>0&&L[i].p!==L[i-1].h)return {ok:0,at:i+1};if(hash(L[i].p+body(L[i]))!==L[i].h)return {ok:0,at:i+1}}return {ok:1,n:L.length}}
function say(v){return v.ok?'Chain OK ('+v.n+' entries)':'Chain broken at entry #'+v.at}
function dubai(t){return new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Dubai',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'})}
function record(a,d){var H=window.HFLSuite,S=H&&H.state&&H.state();if(!S)return;var L=list(S),e={t:Date.now(),tab:S.tab||'',action:a,detail:d||''};
 e.p=L.length?L[L.length-1].h:'0';e.h=hash(e.p+body(e));L.push(e);if(L.length>500)L.shift()}
function grab(ev){try{var el=ev.target&&ev.target.closest&&ev.target.closest('[data-a]');if(!el)return;var a=el.dataset.a;if(a.indexOf('au_')===0||a.indexOf('tab')===0)return;
 record(a,el.dataset.v||el.dataset.i||'')}catch(x){}}
document.addEventListener('click',grab,true);
document.addEventListener('change',function(ev){var t=ev.target;if(t&&(t.tagName==='INPUT'||t.tagName==='SELECT'))grab(ev)},true);
R.tabs.push(['audit','🔏 Audit log (staff)']);
R.compare.push(['Audit','audit','Activity log and integrity','Activity logs, change history','D: every action in the Suite is logged with Dubai time, chained by hashes, with a one-click check','Anyone can see if a log was edited; real logs are never edited, only added to']);
function rows(S){var L=list(S).map(function(e,i){return {e:e,n:i+1}});if(ui.f!=='all')L=L.filter(function(x){return x.e.tab===ui.f});return L.slice(-50).reverse()}
R.views.audit=function(S,esc){var L=list(S),rooms=[];L.forEach(function(e){if(rooms.indexOf(e.tab)<0)rooms.push(e.tab)});
 var rs=rows(S);
 return '<h2>Audit log (staff only, demo)</h2><p class="s">Every click on an action in the Suite is written here with the time in Dubai. Each line carries a short code that depends on the line before it, so a changed line is easy to catch. Nothing is sent anywhere.</p>'+
 '<div class="card"><div class="row"><button class="g" data-a="au_check">Check the chain</button><button class="o" data-a="au_tamper">Simulate tampering</button><button class="o" data-a="au_export">Export as text</button><select id="au_f" data-a="au_f" class="mw"><option value="all">All rooms</option>'+rooms.map(function(r){return '<option value="'+esc(r)+'"'+(ui.f===r?' selected':'')+'>'+esc(r||'(none)')+'</option>'}).join('')+'</select></div>'+
 (ui.chk?'<p id="au_res" class="'+(ui.chk.indexOf('OK')>0?'ok':'bad')+'"><b>'+esc(ui.chk)+'</b></p>':'')+
 '<p class="small">Rebuild note: real logs are never edited or rebuilt. If the check fails, keep the log as proof and add a new note instead. "Simulate tampering" only changes a demo entry so you can see the check fail.</p></div>'+
 '<div class="ov mt14"><table><tr><th>#</th><th>Time (Dubai)</th><th>Room</th><th>Action</th><th>Detail</th><th>Code</th></tr>'+(rs.length?rs.map(function(x){return '<tr><td>'+x.n+'</td><td>'+esc(dubai(x.e.t))+'</td><td>'+esc(x.e.tab)+'</td><td>'+esc(x.e.action)+'</td><td>'+esc(x.e.detail)+'</td><td class="small">'+esc(x.e.h.slice(0,8))+'</td></tr>'}).join(''):'<tr><td colspan="6" class="small">No entries yet. Use another room, then come back.</td></tr>')+'</table></div>'+
 '<p class="small">Showing the last 50 of '+L.length+' entries, newest first.</p>'+(ui.exp?'<div class="card mt14"><h3>Text export</h3><pre id="au_pre" class="ov">'+esc(ui.exp)+'</pre></div>':'')};
var A=R.acts;
A.au_check=function(S){ui.chk=say(verify(S))};
A.au_tamper=function(S){var L=list(S);if(!L.length){ui.chk='Nothing to tamper with yet';return}L[Math.floor(L.length/2)].action+=' (edited)';ui.chk='Demo entry edited. Now press "Check the chain".'};
A.au_f=function(S,b){ui.f=b.value};
A.au_export=function(S){ui.exp=list(S).map(function(e,i){return (i+1)+' | '+dubai(e.t)+' | '+e.tab+' | '+e.action+' | '+e.detail+' | '+e.h}).join('\n')||'No entries yet.'};
window.SUITE_PULSE_audit=function(S){var L=list(S),v=verify(S);return [['Audit','Entries · chain',L.length+' · '+(v.ok?'OK':'broken at #'+v.at),Math.min(100,L.length*2),v.ok?'':'r']]};
})();
