
const D = window.PATHWAYS;
const tabs = [["courses","Course pathways"],["careers","Career pathways"],["levels","L1 to L7 levels"],["sources","Sources"]];
let state = {tab:"courses", route:null, q:"", lens:""};

document.getElementById("meta").textContent = `Routes: ${D.routes.length}. Courses: ${D.courses.length}. Sources: ${D.sources.length}.`;

function esc(s){return String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}

function drawTabs(){
  document.getElementById("tabs").innerHTML = tabs.map(([k,l])=>`<button class="${state.tab===k?"on":""}" data-go="${k}">${l}</button>`).join("");
}
function go(t){state.tab=t; state.route=null; render();}
function openRoute(id){state.tab="courses"; state.route=id; render();}

function courseList(){
  const q=state.q.toLowerCase(), lens=state.lens;
  const rs=D.routes.filter(r=>(!lens||r.lens===lens)&&(!q||(r.title+" "+r.case+" "+r.career.join(" ")).toLowerCase().includes(q)));
  return `<input placeholder="Search routes" value="${esc(state.q)}" id="q">
  <select id="lens"><option value="">All lenses</option>${[...new Set(D.routes.map(r=>r.lens))].sort().map(l=>`<option ${l===lens?"selected":""}>${esc(l)}</option>`).join("")}</select>
  <p class="muted">${rs.length} of ${D.routes.length} routes</p>
  ${rs.map(r=>`<div class="card" data-route="${esc(r.id)}"><h3>${esc(r.id)} · ${esc(r.title)}</h3><p>${esc(r.lens)} · ${esc(r.case)}</p></div>`).join("")}`;
}
// A price still written as "[...]" in data.js is not set yet: visitors ask for it instead.
function price(p){return p&&!/^\[.*\]$/.test(p)?`Price ${esc(p)}.`:`<a href="../contact.html#message-form">Ask us for the price</a>.`}
function routeDetail(id){
  const r=D.routes.find(x=>x.id===id); const cs=D.courses.filter(c=>c.route===id);
  return `<p><a href="#" data-back="1">Back to routes</a></p>
  <h2>${esc(r.id)} · ${esc(r.title)}</h2>
  <p><strong>Case:</strong> ${esc(r.case)}</p>
  <p><strong>Career roles:</strong> ${r.career.map(c=>`<span class="tag">${esc(c)}</span>`).join("")}</p>
  <p><strong>Marketplace:</strong> ${esc(r.marketplace?.id)} ${esc(r.marketplace?.offer)}. ${price(r.marketplace?.price)} Payment by bank transfer or UPI.</p>
  <p><strong>Workplace:</strong> ${esc(r.workplace?.id)} ${esc(r.workplace?.assignment)}</p>
  <table><tr><th>Level</th><th>Course</th><th>Title</th><th>Portfolio</th><th>Assessment</th><th>Role</th><th>Minutes</th></tr>
  ${cs.map(c=>`<tr><td>${esc(c.level)}</td><td>${esc(c.name)}</td><td>${esc(c.title)}</td><td>${esc(c.portfolio)}</td><td>${esc(c.assessment)}</td><td>${esc(c.role)}</td><td>${esc(c.minutes)} + ${esc(c.practiceMinutes)} practice</td></tr>`).join("")}</table>`;
}
function careers(){
  const roles={};
  D.routes.forEach(r=>r.career.forEach((c,i)=>{(roles[c]=roles[c]||[]).push(r.id+" (step "+(i+1)+")")}));
  const names=Object.keys(roles).sort();
  return `<p class="muted">${names.length} career roles across ${D.routes.length} routes.</p>
  <table><tr><th>Role</th><th>Routes</th></tr>${names.map(n=>`<tr><td>${esc(n)}</td><td>${roles[n].map(esc).join(", ")}</td></tr>`).join("")}</table>`;
}
function levels(){
  return `<table><tr><th>Level</th><th>Name</th><th>Outcome</th><th>Practice min</th><th>Exercise</th><th>Evidence</th><th>Gate</th></tr>
  ${D.levels.map(l=>`<tr><td>${esc(l.id)}</td><td>${esc(l.name)}</td><td>${esc(l.outcome)}</td><td>${esc(l.practiceMinutes)}</td><td>${esc(l.exercise)}</td><td>${esc(l.evidence)}</td><td>${esc(l.gate)}</td></tr>`).join("")}</table>
  <h3>Career identity by level</h3>
  <table><tr><th>Level</th><th>Career identity</th><th>Evidence</th><th>Commercial bridge</th></tr>
  ${(D.levelIdentities||[]).map(l=>`<tr><td>${esc(l.level)}</td><td>${esc(l.identity)}</td><td>${esc(l.evidence)}</td><td>${esc(l.bridge)}</td></tr>`).join("")}</table>
  <h3>Progression rule</h3><p>${esc(D.progression)}</p><h3>Practice rule</h3><p>${esc(D.practice)}</p>`;
}
function sources(){
  return `<table><tr><th>ID</th><th>Name</th><th>Use</th><th>Link</th></tr>${D.sources.map(s=>`<tr><td>${esc(s.id)}</td><td>${esc(s.name)}</td><td>${esc(s.use)}</td><td><a href="${esc(s.url)}" target="_blank" rel="noopener">open</a></td></tr>`).join("")}</table>`;
}
function render(){
  drawTabs();
  const v=document.getElementById("view");
  if(state.tab==="courses") v.innerHTML = state.route?routeDetail(state.route):courseList();
  else if(state.tab==="careers") v.innerHTML=careers();
  else if(state.tab==="levels") v.innerHTML=levels();
  else v.innerHTML=sources();
}
function setTopH(){document.documentElement.style.setProperty("--top-h",document.getElementById("topbar").offsetHeight+"px")}
window.addEventListener("resize",setTopH);
document.addEventListener("click",e=>{
  const g=e.target.closest("[data-go]"); if(g){go(g.dataset.go);return}
  const r=e.target.closest("[data-route]"); if(r){openRoute(r.dataset.route);window.scrollTo(0,0);return}
  const k=e.target.closest("[data-back]"); if(k){e.preventDefault();state.route=null;render()}
});
document.addEventListener("input",e=>{ if(e.target.id==="q"){state.q=e.target.value;const p=e.target.selectionStart;render();const n=document.getElementById("q");n.focus();n.setSelectionRange(p,p)} });
document.addEventListener("change",e=>{ if(e.target.id==="lens"){state.lens=e.target.value;render()} });
render();
setTopH();
