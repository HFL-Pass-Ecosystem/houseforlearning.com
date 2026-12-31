// Lost-features check. Opens the same pages before and after a change, at computer and phone size, and lists everything a visitor
// had before and no longer has: site features (language, privacy bar, search, menu, sign-in, services sidebar, assistant),
// links, buttons, fields and forms, and anything that used to be reachable and is now covered. Nothing is ever sent.
//   node lost.mjs --origin https://site --before DIR|URL|SAVED.json --after DIR|URL [--pages a,b | --list FILE] [--save SAVED.json] [--shard i/n] [--out FILE] [--allow FILE]
// --allow: a JSON list of texts that were removed on purpose, each with the name of the person who agreed.
// Exit code 1 when anything is lost.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const pw = createRequire(import.meta.url)(path.join(process.env.PLAYWRIGHT_DIR || '/opt/node22/lib/node_modules', 'playwright'));
const opt = {};
for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''); opt[k] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true; }
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' };
const isUrl = s => /^https?:/.test(s);
for (const k of ['origin', 'before', 'after']) if (typeof opt[k] !== 'string') { console.error('Please give --' + k + '. Without it nothing can be compared.'); process.exit(2); }
const file = (dir, p) => {
  let f = path.join(dir, decodeURIComponent(p));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
  return fs.existsSync(f) ? f : null;
};
const walk = d => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.html') ? [path.join(d, e.name)] : []);
const listOf = d => walk(d).map(f => '/' + path.relative(d, f));

const look = () => {
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const asks = e => { for (let n = e; n; n = n.parentElement) if (n !== document.body && n !== document.documentElement && /(^|[-_ ])(cookie|consent|site-privacy|privacy-bar)/i.test((typeof n.className === 'string' ? n.className : '') + ' ' + n.id)) return true; return false; };
  const hit = e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null; let t = document.elementFromPoint(x, y); while (t && t.shadowRoot) { const u = t.shadowRoot.elementFromPoint(x, y); if (!u || u === t) break; t = u; } if (t && asks(t) && !asks(e)) return null; return !!t && (e === t || e.contains(t) || t.contains(e)); };
  // What lies under a fixed bar only until the page is scrolled is not covered. The privacy question covers a part until it is answered.
  const under = e => { if (hit(e) !== false) return false; if (asks(e)) return true; const x = scrollX, y = scrollY; const r = ['center', 'start', 'end'].every(block => { e.scrollIntoView({ block, behavior: 'instant' }); return hit(e) === false; }); scrollTo({ left: x, top: y, behavior: 'instant' }); return r; };
  const name = e => (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || e.getAttribute('placeholder') || (e.labels && e.labels[0] && e.labels[0].innerText) || e.getAttribute('name') || (/^(input|select|textarea)$/i.test(e.tagName) ? 'without a label' : e.id) || '').replace(/\s+/g, ' ').trim().replace(/\d+/g, '#').slice(0, 70);
  const all = [];
  const go = root => { for (const e of root.querySelectorAll('a[href],button,select,summary,input:not([type=hidden]),textarea,[role=button],[role=switch],[role=tab]')) all.push(e); for (const e of root.querySelectorAll('*')) if (e.shadowRoot) go(e.shadowRoot); };
  go(document);
  const items = {}, covered = [], blocked = [];
  for (const e of all) {
    if (e.closest('[aria-hidden=true]')) continue;
    const k = (e.tagName === 'A' ? 'link' : /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) ? 'field' : 'button') + ' "' + name(e) + '"' + (e.tagName === 'A' ? ' to ' + (e.getAttribute('href') || '').replace(/^https?:\/\/[^/]+/, '').replace(/#sec-[a-z0-9]{5,7}$/, '#sec-*').slice(0, 80) : '');
    const s = seen(e) ? 'shown' : 'inside a menu';
    if (items[k] !== 'shown') items[k] = s;
    if (s === 'shown' && under(e)) (asks(e) ? blocked : covered).push(k);
  }
  const q = (sel, re) => [...document.querySelectorAll(sel)].filter(e => !re || re.test(((typeof e.className === 'string' ? e.className : '') + ' ' + e.id + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.innerText || '').slice(0, 60)))).filter(e => !e.closest('#one-bar'));
  const state = list => !list.length ? 'none' : !list.some(seen) ? 'in a menu' : list.filter(seen).some(e => hit(e) !== false || !under(e)) ? 'yes' : 'covered';
  const bar = [...document.querySelectorAll('#one-bar > a, #one-bar > button')];
  const said = document.body ? document.body.innerText : '';
  return {
    wide: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    words: [...new Set(said.match(/\[(?:price|name|date|amount|phone|email)\]|lorem ipsum|[\w.-]+\.(?:onrender\.com|netlify\.app|vercel\.app)|\bundefined\b|we don.t have it/gi) || [])],
    items, covered: [...new Set(covered)], blocked: [...new Set(blocked)],
    features: {
      language: state(q('button,a,select,summary', /(^|[-_ ])(auto|h)?lang(s|uage|uages)?([-_ ]|$)|language|العربية/i)),
      privacy: state([...document.querySelectorAll('[class*=cookie],[id*=cookie],[class*=consent],[id*=consent],[class*=privacy-bar],[id*=privacy-bar]')].filter(e => /^(DIV|SECTION|ASIDE|DIALOG)$/.test(e.tagName) && !e.closest('form'))),
      search: state(q('input[type=search],[role=search] input,button,a', /search/i)),
      menu: state(q('header a,nav a,header button,nav button')),
      signin: state(q('a,button', /sign.?in|log.?in|my page|members/i)),
      sidebar: state(bar),
      assistant: state([...document.querySelectorAll('#site-assist,.fab,[id*=assist]')]),
      form: state([...document.querySelectorAll('form')])
    }
  };
};

const b = await pw.chromium.launch();
const snap = opt.before && String(opt.before).endsWith('.json') ? JSON.parse(fs.readFileSync(opt.before, 'utf8')) : null, taken = {};
const visit = async (from, page, size, rest = 900) => {
  if (snap && from === opt.before) return snap[page + ' ' + size] || { gone: 'not seen before' };
  const c = await b.newContext({ viewport: size === 'phone' ? { width: 390, height: 844 } : { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message.split('\n')[0].slice(0, 160)));
  p.on('dialog', d => d.dismiss().catch(() => {}));
  await p.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url());
    if (q.method() !== 'GET' || u.origin !== opt.origin || q.resourceType() === 'media') return r.abort();
    if (isUrl(from)) { try { const x = await fetch(from + u.pathname + u.search, { signal: AbortSignal.timeout(25000) }); return await r.fulfill({ status: x.status, contentType: x.headers.get('content-type') || '', body: Buffer.from(await x.arrayBuffer()) }); } catch { return r.abort().catch(() => {}); } }
    const f = file(from, u.pathname);
    return f ? r.fulfill({ status: 200, contentType: TYPES[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
  });
  try {
    const x = await p.goto(opt.origin + page, { waitUntil: 'load', timeout: 30000 });
    if (x.status() >= 400) return { gone: x.status() };
    await p.waitForTimeout(rest);
    return { ...(await p.evaluate(look)), errs };
  } catch (e) { return { gone: e.message.slice(0, 90) }; } finally { await c.close().catch(() => {}); }
};
let pages = opt.list ? fs.readFileSync(opt.list, 'utf8').split('\n').filter(Boolean) : typeof opt.pages === 'string' ? opt.pages.split(',') : listOf(opt.before);
if (opt.shard) { const [i, n] = opt.shard.split('/').map(Number); pages = pages.filter((_, k) => k % n === i); }
const allow = opt.allow ? JSON.parse(fs.readFileSync(opt.allow, 'utf8')).map(x => x.text || x) : [];
const lost = [], gained = [];
let done = 0;
// "courses.html" and "/courses.html" can lead to the same place: links are compared by where they lead, not by how they are written.
const lead = (k, page) => k.replace(/^(link ".*" to )(?![/#?]|[a-z][a-z0-9+.-]*:)(.+)$/is, (m, to, h) => { const u = new URL(h, opt.origin + page); return to + u.pathname + u.search + u.hash; });
const led = (v, page) => {
  if (!v.items) return v;
  const items = {}; for (const k in v.items) { const n = lead(k, page); if (items[n] !== 'shown') items[n] = v.items[k]; }
  return { ...v, items, covered: (v.covered || []).map(k => lead(k, page)), blocked: (v.blocked || []).map(k => lead(k, page)) };
};
const one = async page => {
  for (const size of ['computer', 'phone']) {
    const [a, z] = (await Promise.all([visit(opt.before, page, size), visit(opt.after, page, size)])).map(v => led(v, page));
    if (++done % 200 === 0) console.error(done + ' of ' + pages.length * 2 + ' comparisons, ' + lost.length + ' lost'); const had = lost.length;
    const add = t => { if (!allow.some(x => t.includes(x))) { if (!lost.some(l => l.what === t)) console.error('found ' + t + ' | ' + page + ' ' + size); lost.push({ page, size, what: t }); } };
    if (a.gone) { if (!z.gone) taken[page + ' ' + size] = z; continue; }
    if (z.gone) { add('the page itself (' + z.gone + ')'); continue; }
    if (z.wide > a.wide + 1) add('page is now ' + z.wide + ' px wider than the screen (before ' + a.wide + ')');
    for (const e of z.errs) if (!a.errs.includes(e)) add('page code now fails: ' + e);
    for (const w of z.words) if (!a.words.includes(w)) add('visitors now see: ' + w);
    const rank = { yes: 3, 'in a menu': 2, covered: 1, none: 0 };
    for (const k in a.items) if (!z.items[k]) add(k); else if (a.items[k] === 'shown' && z.items[k] !== 'shown') add(k + ' is no longer in view');
    // While a page loads, the assistant button can lie over a control for a moment, on the live version too. So open the page once more,
    // wait longer, and report only what is covered both times.
    const over = z.covered.filter(k => !a.covered.includes(k) && a.items[k] === 'shown'), shut = z.blocked.filter(k => !(a.blocked || []).includes(k));
    const less = Object.keys(a.features).filter(k => rank[z.features[k]] < rank[a.features[k]]);
    const second = over.length || shut.length || less.some(k => z.features[k] === 'covered') ? led(await visit(opt.after, page, size, 2500), page) : z, again = second.gone ? z : second;
    for (const k of less) if (rank[again.features[k]] < rank[a.features[k]]) add('feature ' + k + ': ' + a.features[k] + ' before, ' + again.features[k] + ' now');
    for (const k of over) if (again.covered.includes(k)) add(k + ' is now covered');
    for (const k of shut) if (again.blocked.includes(k)) add('privacy choice ' + k + ' is covered, a visitor cannot press it');
    if (lost.length === had) taken[page + ' ' + size] = z;
    for (const k in z.items) if (!a.items[k]) gained.push({ page, size, what: k });
  }
};
const q = pages.slice();
await Promise.all(Array.from({ length: +(opt.workers || 2) }, async () => { while (q.length) await one(q.shift()); }));
await b.close();
// The saved picture of the site only moves forward for pages that lost nothing, so a loss is reported every day until it is repaired.
if (opt.save) fs.writeFileSync(opt.save, JSON.stringify({ ...snap, ...taken }));
if (opt.out) fs.writeFileSync(opt.out, JSON.stringify({ origin: opt.origin, pages: pages.length, opened: done, lost, gained }, null, 1));
console.log(JSON.stringify({ pages: pages.length, comparisons: done, lost: lost.length, new: gained.length }));
const by = new Map();
for (const l of lost) by.set(l.what, [...(by.get(l.what) || []), l.page + ' ' + l.size]);
for (const [w, p] of [...by].slice(0, 30)) console.log('LOST', w, '| on', p.length, '|', p.slice(0, 2).join(', '));
process.exit(lost.length ? 1 : 0);
