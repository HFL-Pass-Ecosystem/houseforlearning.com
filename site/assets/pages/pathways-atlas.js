(function(){
  var DATA_URL = 'assets/pathways/pathways-v2.json';
  var state = { data: null };
  var el = function(tag, attrs, text){
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function(k){ n.setAttribute(k, attrs[k]); });
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  };
  var LEVEL_ORDER = ['Foundation','Diploma','Advanced','Professional'];
  function courseList(p){
    var wrap = el('div');
    LEVEL_ORDER.forEach(function(lv){
      var items = p.courses.filter(function(c){ return c.level === lv; });
      if (!items.length) return;
      wrap.appendChild(el('div', {'class':'pa-lvl'}, lv + ' · ' + items.length + (items.length === 1 ? ' course' : ' courses')));
      items.forEach(function(c){
        var box = el('div', {'class':'pa-course'});
        if (c.page){ var b = el('b'); b.appendChild(el('a', {href: c.page}, c.title)); box.appendChild(b); box.appendChild(el('div', {'class':'pa-meta'}, 'Full course: four lessons, a practice task and check questions')); }
        else box.appendChild(el('b', null, c.title));
        box.appendChild(el('div', {'class':'pa-meta'}, c.hours + ' hours · ' + c.mode));
        if (c.outcomes && c.outcomes.length){
          var ul = el('ul');
          c.outcomes.forEach(function(o){ ul.appendChild(el('li', null, o)); });
          box.appendChild(ul);
        }
        box.appendChild(el('small', null, 'Source: ' + c.source.title + (c.source.year ? ' (' + c.source.year + ')' : '') + ' · ' + c.source.rights));
        wrap.appendChild(box);
      });
    });
    return wrap;
  }
  function card(p){
    var art = el('article', {'class':'pa-card', 'id': p.code});
    art.appendChild(el('p', {'class':'sector'}, p.code + ' · ' + p.sector));
    art.appendChild(el('h3', null, p.name));
    art.appendChild(el('p', {'class':'pa-trade'}, 'Trade for today: ' + p.trade));
    var lad = el('ol', {'class':'pa-ladder', 'aria-label':'Career ladder'});
    p.ladder.forEach(function(step){ lad.appendChild(el('li', null, step)); });
    art.appendChild(lad);
    art.appendChild(el('p', {'class':'pa-meta'}, p.course_count + ' courses · ' + p.hours + ' learning hours'));
    var det = el('details');
    det.appendChild(el('summary', null, 'Show the courses'));
    var loaded = false;
    det.addEventListener('toggle', function(){
      if (det.open && !loaded){ det.appendChild(courseList(p)); loaded = true; }
    });
    art.appendChild(det);
    return art;
  }
  function render(){
    var q = document.getElementById('pa-q').value.trim().toLowerCase();
    var sec = document.getElementById('pa-sector').value;
    var list = document.getElementById('pa-list');
    list.textContent = '';
    var hits = state.data.pathways.filter(function(p){
      if (sec && p.sector_code !== sec) return false;
      if (!q) return true;
      var hay = (p.name + ' ' + p.sector + ' ' + p.trade + ' ' + p.ladder.join(' ') + ' ' + p.code).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    document.getElementById('pa-count').textContent = hits.length + (hits.length === 1 ? ' pathway' : ' pathways') + ' shown';
    if (!hits.length){
      list.appendChild(el('p', {'class':'pa-empty'}, 'No pathways match those filters.'));
      var clear = el('button', {'class':'pa-btn', 'type':'button'}, 'Clear filters and show all pathways');
      clear.addEventListener('click', function(){
        document.getElementById('pa-q').value = '';
        document.getElementById('pa-sector').value = '';
        render();
        document.getElementById('pa-q').focus();
      });
      list.appendChild(clear);
      return;
    }
    hits.slice(0, 60).forEach(function(p){ list.appendChild(card(p)); });
    if (hits.length > 60) list.appendChild(el('p', {'class':'pa-note'}, 'Showing the first 60. Narrow your search to see more.'));
  }
  function prio(){
    var grid = document.getElementById('pa-prio-grid');
    state.data.sectors.filter(function(s){ return s.code === 'S12' || s.code === 'S13'; }).forEach(function(s){
      var count = state.data.pathways.filter(function(p){ return p.sector_code === s.code; }).length;
      var t = el('div', {'class':'pa-tile'});
      t.appendChild(el('span', {'class':'pa-badge'}, 'Priority'));
      t.appendChild(el('h3', null, s.name));
      t.appendChild(el('p', null, count + ' pathways ready to explore.'));
      var b = el('button', {'class':'pa-btn', 'type':'button'}, 'Show these pathways');
      b.addEventListener('click', function(){
        document.getElementById('pa-sector').value = s.code;
        document.getElementById('pa-q').value = '';
        render();
        document.getElementById('pa-ex').scrollIntoView({behavior:'smooth', block:'start'});
      });
      t.appendChild(b);
      grid.appendChild(t);
    });
  }
  function init(d){
    state.data = d;
    document.getElementById('pa-st-p').textContent = d.totals.pathways;
    document.getElementById('pa-st-c').textContent = d.totals.courses.toLocaleString('en-GB');
    document.getElementById('pa-st-s').textContent = d.sectors.length;
    var sel = document.getElementById('pa-sector');
    d.sectors.forEach(function(s){ sel.appendChild(el('option', {value: s.code}, s.name)); });
    prio();
    document.getElementById('pa-q').addEventListener('input', render);
    sel.addEventListener('change', render);
    var m = /[?&]sector=(S\d+)/.exec(location.search);
    if (m && d.sectors.some(function(s){ return s.code === m[1]; })) sel.value = m[1];
    render();
    var card = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (card){
      var dt = card.querySelector('details');
      if (dt) dt.open = true;
      card.scrollIntoView({block:'start'});
    }
  }
  fetch(DATA_URL).then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); })
    .then(init)
    .catch(function(){ document.getElementById('pa-count').textContent = 'The pathway list could not load. Please refresh the page.'; });
})();
