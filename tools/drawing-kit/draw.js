// The drawing kit: gives data, gets a drawing. Icons, cards, steps, a line from one to the next, a question with ways,
// two boxes side by side, an organisation chart, two charts side by side, and long text behind a tap.
// Plain HTML with classes: real text (read aloud, translated, enlarged), no style attributes, no outside files, no AI.
// Works in a browser and in Node:  drawing(spec, options) gives a string, element(spec, options) gives a node.
// In a terminal:  node draw.js drawings.json [en|hi|ar] [path of icons.svg]
const WORDS = {
  en: { step: 'Step {k} of {n}', done: 'Done', here: 'You are here', later: 'Still to come', yes: 'Yes', no: 'No', then: 'then',
    s_cards: '{n} cards.', s_steps: '{n} steps.', s_at: 'You are at step {k}.', s_line: 'A line through {n} places, from {a} to {b}.', s_choice: 'One question with {n} answers.',
    s_compare: 'Two boxes side by side: {a} and {b}.', s_org: 'A chart from top to bottom. At the top: {a}.', s_charts: 'Two charts side by side: {a} and {b}.', s_more: '{n} short lines. Each one opens a longer text.' },
  hi: { step: 'चरण {k} / {n}', done: 'पूरा हुआ', here: 'आप यहाँ हैं', later: 'अभी बाकी', yes: 'हाँ', no: 'नहीं', then: 'फिर',
    s_cards: '{n} कार्ड।', s_steps: '{n} चरण।', s_at: 'आप चरण {k} पर हैं।', s_line: '{n} जगहों से होती रेखा, {a} से {b} तक।', s_choice: 'एक सवाल, {n} जवाब।',
    s_compare: 'दो डिब्बे साथ-साथ: {a} और {b}।', s_org: 'ऊपर से नीचे का चार्ट। सबसे ऊपर: {a}।', s_charts: 'दो चार्ट साथ-साथ: {a} और {b}।', s_more: '{n} छोटी पंक्तियाँ। हर एक से लंबा पाठ खुलता है।' },
  ar: { step: 'الخطوة {k} من {n}', done: 'تم', here: 'أنت هنا', later: 'لاحقًا', yes: 'نعم', no: 'لا', then: 'ثم',
    s_cards: 'عدد البطاقات: {n}.', s_steps: 'عدد الخطوات: {n}.', s_at: 'أنت في الخطوة {k}.', s_line: 'خط يمر عبر {n} محطات، من {a} إلى {b}.', s_choice: 'سؤال واحد، عدد الإجابات: {n}.',
    s_compare: 'مربعان جنبًا إلى جنب: {a} و{b}.', s_org: 'مخطط من الأعلى إلى الأسفل. في الأعلى: {a}.', s_charts: 'مخططان جنبًا إلى جنب: {a} و{b}.', s_more: 'عدد الأسطر القصيرة: {n}. كل سطر يفتح نصًا أطول.' },
};
export const TONES = ['main', 'learn', 'money', 'people', 'care', 'tech', 'land', 'calm'];
export const ICONS = ['yes','no','go','down','question','info','warning','start','finish','here','map','home','search','menu','settings','time','date','fast','person','team','family','add','member','owner','staff','helper','robot','code','machine','hand','approve','handshake','password','key','lock','open','shield','fingerprint','passport','signin','signout','phone','computer','devices','call','message','email','bell','voice','video','language','globe','travel','signal','data','usage','report','wallet','card','cash','topup','bill','refund','price','gift','bank','transfer','shop','cart','order','delivery','bundle','addon','plan','service','support','article','document','certificate','sign','download','upload','photo','learn','book','teach','career','work','project','idea','design','factory','city','house-build','health','food','farm','energy','water','car','science','law','star','target','link','repeat','stop','trash','edit','eye','apps','partner','stairs'];
const KNOWN = new Set(ICONS);
let count = 0;

const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fail = m => { throw new Error('drawing kit: ' + m); };
const need = (x, what) => typeof x === 'string' && x.trim() ? x : fail(what + ' has no text');
const list = (x, what, min, max) => Array.isArray(x) && x.length >= min && x.length <= max ? x : fail(`${what} needs ${min} to ${max} entries`);
const tone = x => !x ? 'main' : TONES.includes(x) ? x : fail('unknown colour ' + x);
const goes = to => /^(#|\/(?!\/)|\.\/|https:\/\/|mailto:|tel:)/.test(to) ? esc(to) : fail('this address is not allowed: ' + to);

export function drawing(spec, opt = {}) {
  const lang = WORDS[opt.lang] ? opt.lang : 'en', W = { ...WORDS[lang], ...opt.words }, sprite = opt.sprite ?? './icons.svg';
  const num = n => lang === 'en' ? String(n) : new Intl.NumberFormat(lang === 'ar' ? 'ar-AE' : 'hi-IN').format(n);
  const say = (k, v = {}) => W[k].replace(/\{(\w)\}/g, (_, x) => typeof v[x] === 'number' ? num(v[x]) : v[x]);
  const H = opt.level >= 2 && opt.level <= 5 ? opt.level : 3;
  const svg = (name, cls = '') => (KNOWN.has(name) || fail('unknown icon ' + name)) && `<svg class="dk-i${cls}" aria-hidden="true" focusable="false"><use href="${esc(sprite)}#${name}"/></svg>`;
  const tile = x => x.icon ? `<span class="dk-tile">${svg(x.icon)}</span>` : '';
  const line = x => x.line ? `<span class="dk-line">${esc(x.line)}</span>` : '';
  const name = (x, what) => `<b class="dk-name">${esc(need(x.title, what))}</b>`;
  const mark = v => v === true ? `<span class="dk-yes">${svg('yes')}${esc(W.yes)}</span>` : v === false ? `<span class="dk-no">${svg('no')}${esc(W.no)}</span>` : esc(need(v, 'a compared value'));
  const box = (x, what, cls) => { // a box with a picture, a name and one line; the whole box is the link
    const inside = tile(x) + `<span class="dk-text">${name(x, what)}${line(x)}</span>`;
    return x.to ? `<a class="${cls} dk-${tone(x.tone)}" href="${goes(x.to)}">${inside}${svg('go', ' dk-flip dk-go')}</a>` : `<div class="${cls} dk-${tone(x.tone)}">${inside}</div>`;
  };
  const people = (top, depth = 1) => {
    if (depth > 4) fail('a chart has at most 4 levels');
    const under = top.under ? list(top.under, 'a chart level', 1, 12) : [];
    return `<li>${box(top, 'a chart box', 'dk-box')}${under.length ? `<ul${depth === 1 ? ` class="dk-row dk-n${under.length}"` : ''}>${under.map(u => people(u, depth + 1)).join('')}</ul>` : ''}</li>`;
  };
  const chart = top => `<ul class="dk-tree">${people(top || fail('a chart needs a top box'))}</ul>`;

  const KINDS = {
    cards(s) { const l = list(s.items, 'cards', 1, 24);
      return [say('s_cards', { n: l.length }), `<ul class="dk-cards">${l.map(x => `<li class="dk-card dk-${tone(x.tone)}">${tile(x)}<span class="dk-text">${name(x, 'a card')}${line(x)}</span>${x.to ? `<a class="dk-btn" href="${goes(x.to)}">${esc(need(x.button, 'the button of a card'))}<span class="dk-vh">: ${esc(x.title)}</span></a>` : ''}</li>`).join('')}</ul>`]; },
    steps(s) { const l = list(s.items, 'steps', 2, 12), n = l.length, now = s.now ?? 0; // now: 1 is the first step; n + 1 means all done; left out means no place is shown
      if (!Number.isInteger(now) || now < 0 || now > n + 1) fail('now is outside the steps');
      return [say('s_steps', { n }) + (now && now <= n ? ' ' + say('s_at', { k: now }) : ''), `<ol class="dk-steps dk-n${n}">${l.map((x, i) => {
        const k = i + 1, st = !now ? '' : k < now ? 'done' : k === now ? 'here' : 'later';
        return `<li class="dk-step dk-${tone(x.tone)}${st && ' dk-is-' + st}"${st === 'here' ? ' aria-current="step"' : ''}><span class="dk-dot">${svg(st === 'done' ? 'yes' : x.icon || fail('a step needs an icon'))}</span><span class="dk-text"><small>${esc(say('step', { k, n }))}${st ? `<span class="dk-state">${esc(W[st])}</span>` : ''}</small>${x.to ? `<a href="${goes(x.to)}">${name(x, 'a step')}</a>` : name(x, 'a step')}${line(x)}</span></li>`; }).join('')}</ol>`]; },
    line(s) { const l = list(s.items, 'a line', 2, 6);
      return [say('s_line', { n: l.length, a: l[0].title, b: l.at(-1).title }), `<ol class="dk-path dk-n${l.length}">${l.map((x, i) => `<li>${i ? `<span class="dk-wire"><span>${x.by ? esc(x.by) : `<span class="dk-vh">${esc(W.then)}</span>`}</span>${svg('go', ' dk-flip dk-turn')}</span>` : ''}${box(x, 'a place on a line', 'dk-box')}</li>`).join('')}</ol>`]; },
    choice(s) { const l = list(s.ways, 'a question', 2, 4);
      return [say('s_choice', { n: l.length }), `<div class="dk-ask dk-main"><span class="dk-tile">${svg(s.icon || 'question')}</span><b class="dk-name">${esc(need(s.question, 'a question'))}</b></div><ul class="dk-ways dk-n${l.length}">${l.map(x => `<li><span class="dk-answer">${esc(need(x.answer, 'an answer'))}</span>${box(x, 'a way', 'dk-box')}</li>`).join('')}</ul>`]; },
    compare(s) { const l = list(s.rows, 'a comparison', 1, 14), a = s.left || fail('left is missing'), b = s.right || fail('right is missing');
      const head = (x, side) => `<th scope="col" role="columnheader" class="dk-${tone(x.tone)}${s.best === side ? ' dk-best' : ''}">${tile(x)}${name(x, 'a side')}${line(x)}${s.best === side ? `<span class="dk-badge">${esc(need(s.why, 'why (the words of the mark)'))}</span>` : ''}</th>`;
      return [say('s_compare', { a: a.title, b: b.title }), `<table class="dk-vs" role="table"><thead role="rowgroup"><tr role="row"><td role="cell" class="dk-corner"></td>${head(a, 'left')}${head(b, 'right')}</tr></thead><tbody role="rowgroup">${l.map(r => `<tr role="row"><th scope="row" role="rowheader">${r.icon ? svg(r.icon) : ''}<span>${esc(need(r.label, 'a row'))}</span></th><td role="cell">${mark(r.left)}</td><td role="cell">${mark(r.right)}</td></tr>`).join('')}</tbody></table>`]; },
    org(s) { return [say('s_org', { a: s.top?.title }), chart(s.top)]; },
    charts(s) { const [a, b] = [s.left || fail('left is missing'), s.right || fail('right is missing')], one = x => `<section class="dk-half dk-${tone(x.tone)}"><h${H + 1}>${esc(need(x.title, 'a chart'))}</h${H + 1}>${chart(x.top)}</section>`;
      return [say('s_charts', { a: a.title, b: b.title }), `<div class="dk-halves">${one(a)}${one(b)}</div>`]; },
    more(s) { const l = list(s.items, 'the list', 1, 40);
      return [say('s_more', { n: l.length }), `<div class="dk-more">${l.map(x => `<details class="dk-${tone(x.tone)}"><summary>${tile(x)}<span class="dk-text">${name(x, 'a line of the list')}${line(x)}</span>${svg('down', ' dk-down')}</summary><div>${[].concat(x.text || fail('the longer text is missing')).map(p => `<p>${esc(p)}</p>`).join('')}${x.to ? `<a class="dk-btn" href="${goes(x.to)}">${esc(need(x.button, 'the button'))}</a>` : ''}</div></details>`).join('')}</div>`]; },
  };
  if (!Object.hasOwn(KINDS, spec?.kind)) fail('unknown kind ' + spec?.kind);
  const [short, body] = KINDS[spec.kind](spec), id = `${opt.id || 'dk'}-${++count}`;
  // about: your own words for people who listen to the page. Without them the kit says what kind of drawing it is.
  return `<section class="dk dk-k-${spec.kind}" lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" aria-labelledby="${id}" aria-describedby="${id}-a"><h${H} class="dk-title" id="${id}">${esc(need(spec.title, 'the drawing'))}</h${H}><p class="dk-vh" id="${id}-a">${esc(spec.about || short)}</p>${body}</section>`;
}
export function icon(name, { label = '', sprite = './icons.svg', tone: c = 'main', size = '' } = {}) { // one icon alone; give a label when no word stands beside it
  if (!KNOWN.has(name)) fail('unknown icon ' + name);
  if (size && size !== 'small' && size !== 'big') fail('size is small or big');
  return `<span class="dk-tile dk-${tone(c)}${size && ' dk-' + size}"${label ? ` role="img" aria-label="${esc(label)}"` : ''}><svg class="dk-i" aria-hidden="true" focusable="false"><use href="${esc(sprite)}#${name}"/></svg></span>`;
}
export const element = (spec, opt) => { const t = document.createElement('template'); t.innerHTML = drawing(spec, opt); return t.content.firstChild; };

if (typeof process !== 'undefined' && process.argv?.[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  const { readFileSync } = await import('node:fs'), [, , file, lang, sprite] = process.argv;
  console.log([].concat(JSON.parse(readFileSync(file, 'utf8'))).map(s => drawing(s, { lang, sprite })).join('\n'));
}
