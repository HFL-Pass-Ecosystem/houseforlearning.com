#!/usr/bin/env node
/* Quality gate for the public sites. Opens every page in a real browser at computer and phone size, checks that every control can be
   reached, presses every toggle, button, menu, filter and form, and records what each one did. Anything not tested is listed with the reason.
   Nothing is ever sent: requests that could change something (all but GET and HEAD) are answered here and never leave this program.
   See README.md. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(process.env.PLAYWRIGHT_DIR || '/opt/node22/lib/node_modules', 'playwright')); }

const args = {}; for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) { const [k, v] = a.slice(2).split('='); args[k] = v ?? (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true); } }
const all = JSON.parse(fs.readFileSync(args.config || path.join(here, 'sites.json'))).sites;
const site = all[args.site]; if (!site) { console.error('Use --site with one of: ' + Object.keys(all).join(', ')); process.exit(2); }
const out = path.resolve(args.out || `quality-report/${args.site}`); fs.mkdirSync(path.join(out, 'shots'), { recursive: true });
const SIZES = { computer: { width: 1440, height: 900 }, phone: { width: 390, height: 844, touch: true } };
const sizes = String(args.sizes || 'computer,phone').split(',');
const WORKERS = +(args.workers || 4), BUDGET = +(args.budget || 120) * 1000, WAIT = +(args.wait || 500);
const press = args.press !== 'no';
const HOSTING = 'onrender\\.com|netlify\\.app|vercel\\.app|github\\.io|pages\\.dev|herokuapp\\.com|localhost';
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);

/* ---------- the site: live, or a folder served here ---------- */
let base = (args.base || site.base).replace(/\/$/, ''), server;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', txt: 'text/plain', xml: 'application/xml', pdf: 'application/pdf', webmanifest: 'application/manifest+json', mp4: 'video/mp4', mp3: 'audio/mpeg' };
if (args.dir) {
  const root = path.resolve(args.dir);
  server = http.createServer((q, s) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, p);
    if (!f.startsWith(root)) { s.writeHead(403).end(); return; }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!p.endsWith('/')) { s.writeHead(301, { location: p + '/' }).end(); return; } f = path.join(f, 'index.html'); }
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f)) { const n = path.join(root, '404.html'); s.writeHead(404, { 'content-type': TYPES.html }).end(fs.existsSync(n) ? fs.readFileSync(n) : 'not found'); return; }
    s.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }).end(fs.readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
}
const own = [base, site.base, ...(site.aliases || [])].map(u => new URL(u).origin);
const mine = u => { try { return own.includes(new URL(u).origin); } catch { return false; } };
const home = u => { const x = new URL(u, base); return base + x.pathname + x.search; };
const page0 = u => { const x = new URL(u, base); let p = x.pathname.replace(/\/index\.html$/, '/'); return base + p; };
const short = u => u.replace(base, '') || '/';

/* ---------- one shared store of fetched files, so a page set is asked for once ---------- */
const store = new Map(); let fetched = 0;
let slots = 24; const queue = [];
const slot = async () => { if (slots > 0) slots--; else await new Promise(r => queue.push(r)); };
const free = () => { const n = queue.shift(); if (n) n(); else slots++; };
async function get(url, tries = 3) {
  const key = url.split('#')[0];
  if (store.has(key)) return store.get(key);
  const job = (async () => {
    await slot();
    try {
      for (let t = 1; ; t++) {
        try {
          fetched++;
          const r = await fetch(key, { redirect: 'manual', headers: { 'user-agent': 'SiteQualityCheck/1.0', accept: '*/*' }, signal: AbortSignal.timeout(40000) });
          const body = Buffer.from(await r.arrayBuffer());
          if ((r.status === 429 || r.status >= 500) && t < tries) { await new Promise(x => setTimeout(x, 1500 * t)); continue; }
          const headers = {}; r.headers.forEach((v, k) => { if (!/^(content-encoding|content-length|transfer-encoding|connection|set-cookie|strict-transport-security|alt-svc)$/i.test(k)) headers[k] = v; });
          return { status: r.status, headers, body };
        } catch (e) { if (t >= tries) return { status: 0, headers: {}, body: Buffer.alloc(0), error: String(e.cause?.code || e.cause?.message || e.message) }; await new Promise(x => setTimeout(x, 800 * t)); }
      }
    } finally { free(); }
  })();
  store.set(key, job); return job;
}
async function follow(url) { let u = url; for (let i = 0; i < 6; i++) { const r = await get(u); if (r.status >= 300 && r.status < 400 && r.headers.location) { const n = new URL(r.headers.location, u).href; if (!mine(n)) return { ...r, url: n, outside: true }; u = home(n); continue; } return { ...r, url: u }; } return { status: 0, error: 'goes round in circles', url: u, headers: {}, body: Buffer.alloc(0) }; }

/* ---------- the full list of pages: site map, every internal link, and every file of the folder ---------- */
async function listPages() {
  const seen = new Map(), todo = [];
  const add = (u, from) => { const x = u.replace(/&amp;/g, '&'); let k; try { if (!mine(new URL(x, from).href)) return; k = page0(new URL(x, from).href); } catch { return; } if (/\.(?!html?$)[a-z0-9]{2,5}$/i.test(k)) return; if (site.skip && new RegExp(site.skip).test(short(k))) return; if (!seen.has(k)) { seen.set(k, from); todo.push(k); } };
  add(base + '/', base);
  const map = await get(base + '/sitemap.xml'); const sm = map.status === 200 ? map.body.toString() : '';
  for (const m of sm.matchAll(/<loc>\s*([^<\s]+)/g)) if (/\.xml$/.test(m[1])) { const s = await get(home(m[1])); for (const n of s.body.toString().matchAll(/<loc>\s*([^<\s]+)/g)) add(n[1], base + '/sitemap.xml'); } else add(m[1], base + '/sitemap.xml');
  if (args.dir) { const root = path.resolve(args.dir); (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.html$/.test(f.name)) add('/' + path.relative(root, p), base + '/'); } })(root); }
  if (args.pages) { seen.clear(); todo.length = 0; for (const p of (fs.existsSync(args.pages) ? fs.readFileSync(args.pages, 'utf8').split('\n') : String(args.pages).split(',')).filter(Boolean)) add(p.trim(), base + '/'); return { pages: [...seen.keys()].sort(), bad: [], from: seen }; }
  const good = [], bad = [];
  await Promise.all(Array.from({ length: 16 }, async function run() {
    for (; ;) {
      const u = todo.shift(); if (!u) { if (busy) { await new Promise(r => setTimeout(r, 50)); continue; } return; }
      busy++;
      try {
        const r = await follow(u);
        if (r.outside) { bad.push({ u, moved: r.url }); continue; }
        if (r.status !== 200) { bad.push({ u, status: r.status, error: r.error }); continue; }
        if (page0(r.url) !== u) { add(r.url, u); continue; }
        if (!/html/.test(r.headers['content-type'] || 'html')) continue;
        good.push(u);
        for (const m of r.body.toString().matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']+)["']/gi)) add(m[1], r.url);
      } finally { busy--; }
    }
  }));
  return { pages: good.sort(), bad, from: seen };
}
let busy = 0;

/* ---------- results ---------- */
const faults = [], coverage = [], pagesDone = [], linkUse = new Map(), idsOf = new Map(), jumps = [];
const HARD = new Set(['page-missing', 'dead-link', 'script-error', 'file-missing', 'covered', 'dead-control', 'stuck-on', 'mode-blocks', 'mode-trap', 'pointer-off', 'wide', 'placeholder', 'host-shown', 'bar-missing', 'dead-jump', 'crash']);
const WORDS = { 'page-missing': 'Page does not open', 'dead-link': 'Link goes nowhere', 'script-error': 'Page code fails', 'file-missing': 'Missing file', covered: 'Control is covered, cannot be pressed', 'dead-control': 'Control does nothing', 'stuck-on': 'Cannot be switched off again', 'mode-blocks': 'Other controls stop working while this is on', 'mode-trap': 'No way out once it is open', 'pointer-off': 'Drawn pointer is not where the press lands', wide: 'Page slides sideways', placeholder: 'Unfinished text shows', 'host-shown': 'Hosting address shows', 'host-link': 'Link uses a hosting address', 'bar-missing': 'Services bar missing', 'dead-jump': 'Jump link has no target', crash: 'Page could not be tested', 'maybe-dead': 'May do nothing (value changes, page does not)', 'half-covered': 'Middle is covered, edge can be pressed' };
function fault(rule, u, size, what, detail, name) { faults.push({ rule, hard: HARD.has(rule), page: short(u), size, control: what || '', name: name || '', detail: String(detail || '').slice(0, 300) }); }

/* ---------- one page at one size ---------- */
async function testPage(browser, u, size) {
  const t0 = Date.now(), S = SIZES[size], left = () => BUDGET - (Date.now() - t0);
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, hasTouch: false, serviceWorkers: 'block', reducedMotion: 'reduce', userAgent: undefined });
  const p = await ctx.newPage(); let ready = false, navs = [], errors = [], missing = [], sent = 0, wakeNav = null;
  await ctx.addInitScript({ path: path.join(here, 'inpage.js') });
  if (ctx.routeWebSocket) await ctx.routeWebSocket(/.*/, () => { });
  await ctx.route('**/*', async route => {
    const q = route.request(), url = q.url();
    try {
      if (!/^https?:/.test(url)) return route.continue();
      if (q.isNavigationRequest() && q.frame() === p.mainFrame() && ready) { navs.push({ url, method: q.method() }); wakeNav?.(); return route.fulfill({ status: 204 }); }
      if (!/^(GET|HEAD)$/.test(q.method())) { sent++; return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"id":"TEST","reference":"TEST"}' }); }
      const r = await get(mine(url) ? home(url) : url);
      if (!r.status) { if (mine(url)) missing.push(url + ' (' + r.error + ')'); return route.abort(); }
      if (r.status >= 400 && mine(url) && !/\/api\/|favicon/.test(url)) missing.push(short(url) + ' (' + r.status + ')');
      return route.fulfill({ status: r.status, headers: r.headers, body: r.body });
    } catch { try { await route.abort(); } catch { } }
  });
  p.on('pageerror', e => errors.push(String(e.message).split('\n')[0]));
  p.on('dialog', d => { p.evaluate(() => 0).catch(() => { }); dialogs++; d.dismiss().catch(() => { }); }); let dialogs = 0;
  p.on('download', d => { navs.push({ url: 'download', method: 'GET' }); d.cancel().catch(() => { }); });
  let first = true; const open = async () => { ready = false; navs = []; await p.goto(u, { waitUntil: 'load', timeout: 45000 }); await p.evaluate(ms => __qc.learn(ms), first ? 500 : 120); first = false; if (new URL(p.url()).pathname !== new URL(u).pathname && !settled) settled = p.url(); ready = true; };
  let settled = '';
  const rows = new Map(), result = (c, r, note) => { rows.set(c.sel, { page: short(u), size, kind: c.kind, name: c.name, control: c.sel, result: r, note: note || '' }); };
  let shots = 0; const shot = async tag => { if (shots++ > 1) return; try { await p.screenshot({ path: path.join(out, 'shots', (short(u).replace(/[^a-z0-9]+/gi, '_') || 'home').slice(0, 80) + '-' + size + '-' + tag + '.jpg'), type: 'jpeg', quality: 55 }); } catch { } };
  try {
    await open();
    const L = await p.evaluate(h => __qc.look1(h), HOSTING);
    idsOf.set(u, new Set(L.ids)); for (const l of L.links) { if (!linkUse.has(l)) linkUse.set(l, new Set()); linkUse.get(l).add(u); }
    if (L.over > 1) { fault('wide', u, size, '', L.over + ' px wider than the screen'); await shot('wide'); }
    for (const x of L.placeholders) fault('placeholder', u, size, '', x);
    for (const x of L.hostText) fault('host-shown', u, size, '', x);
    for (const x of L.hostLinks) fault('host-link', u, size, '', x);
    if (site.barEverywhere && L.bar !== 'shown' && !(site.barSkip && new RegExp(site.barSkip).test(short(u)))) fault('bar-missing', u, size, '', L.bar);
    const list = await p.evaluate(() => __qc.collect());
    const R = await p.evaluate(() => __qc.reachAll());
    const bad = new Map(R.bad.map(b => [b.sel, b]));
    /* A cover that is part of a box opened on arrival (welcome or consent box) is reported once, not once per control under it. */
    if (bad.size > 8 && bad.size > R.n * .5) { const by = [...bad.values()][0].by; fault('covered', u, size, by, `${bad.size} of ${R.n} controls are under ${by} when the page opens`, by); await shot('covered'); }
    else for (const b of bad.values()) { fault('covered', u, size, b.sel, 'under ' + b.by, b.name); await shot('covered'); }
    for (const c of list) {
      if (c.kind === 'link') result(c, !c.vis ? 'not tested' : bad.has(c.sel) ? 'fault' : 'reached', !c.vis ? 'not shown yet' : bad.has(c.sel) ? 'covered by ' + bad.get(c.sel).by : 'destination checked in the link list');
      else result(c, c.off && c.vis ? 'not tested' : bad.has(c.sel) ? 'fault' : 'not tested', c.off ? 'switched off by the page' : bad.has(c.sel) ? 'covered by ' + bad.get(c.sel).by : c.vis ? 'time ran out' : 'not shown at this size');
    }
    if (press) await pressAll(list.filter(c => c.vis && !c.off && c.kind !== 'link' && !bad.has(c.sel)), list);
    async function pressAll(first, inv) {
      const known = new Map(inv.map(c => [c.sel, c])), baseVis = new Set(inv.filter(c => c.vis).map(c => c.sel));
      const ok0 = [...baseVis].filter(s => !bad.has(s)), probe = [0, .2, .4, .6, .8, .99].map(f => ok0[Math.floor(f * ok0.length)]).filter(Boolean);
      const work = first.map(c => ({ c, chain: [] })), done = new Set(); let modes = 0;
      let sig0 = await p.evaluate(() => __qc.sig()), at = [], sigAt = sig0;
      const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
      const reset = async chain => {
        await p.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { } }).catch(() => { });
        await open(); at = [];
        for (const s of chain) { await hit(s, known.get(s)); at = [...at, s]; }
        sigAt = await p.evaluate(() => __qc.sig()); if (!chain.length) sig0 = sigAt;
      };
      const hit = async (sel, c) => {
        const r = await p.evaluate(s => __qc.reach(s), sel); if (r.x === undefined) return { r };
        await p.mouse.move(r.x, r.y); await p.evaluate(() => new Promise(x => setTimeout(x, 20)));
        navs = []; dialogs = 0; const before = c && await p.evaluate(s => __qc.state(s), sel); await p.evaluate(() => __qc.arm());
        const nav = new Promise(x => { wakeNav = () => x(['goes to a page']); });
        let eff;
        if (c?.kind === 'select') eff = await p.evaluate(({ s, ms }) => { const e = __qc.find(s); const o = [...e.options].findIndex((x, i) => i !== e.selectedIndex && !x.disabled); if (o < 0) return ['one choice only']; e.selectedIndex = o; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return __qc.wait(ms); }, { s: sel, ms: WAIT });
        else if (c?.kind === 'slider') { await p.mouse.click(r.x, r.y); await p.keyboard.press('ArrowRight'); eff = await p.evaluate(ms => __qc.wait(ms), WAIT); }
        else if (c?.kind === 'field') {
          await p.mouse.click(r.x, r.y);
          const type = await p.evaluate(s => { const e = __qc.find(s); return e ? (e.readOnly ? 'readonly' : e.type || 'text') : ''; }, sel);
          const v = { email: 'test@example.com', tel: '0500000000', number: '2', date: '2027-01-15', time: '10:00', month: '2027-01', week: '2027-W02', 'datetime-local': '2027-01-15T10:00', url: 'https://example.com', color: '#112233' }[type];
          if (type === 'readonly') eff = ['read only'];
          else { if (/date|time|month|week|color/.test(type)) await p.evaluate(({ s, v }) => { const e = __qc.find(s); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, { s: sel, v }); else await p.keyboard.type(v || 'test');
            const has = await p.evaluate(s => { const e = __qc.find(s); return e ? (e.value ?? e.innerText) : ''; }, sel); eff = has ? ['takes text'] : []; }
        } else { await p.mouse.click(r.x, r.y); eff = await Promise.race([p.evaluate(ms => __qc.wait(ms), WAIT), nav]); }
        wakeNav = null; if (dialogs) eff = ['asks a question', ...eff]; if (navs.length) eff = ['goes to ' + short(navs[0].url), ...eff];
        const after = c && await p.evaluate(s => __qc.state(s), sel);
        return { eff, before, after, r };
      };
      while (work.length) {
        if (left() < 0) return;
        const { c, chain } = work.shift(); if (done.has(c.sel)) continue; done.add(c.sel);
        try {
          if (!same(at, chain) || (await p.evaluate(() => __qc.sig())) !== sigAt) await reset(chain);
          if (c.kind === 'file') { result(c, 'not tested', 'asks for a file'); continue; }
          const look = await p.evaluate(() => __qc.look()), sigB = sigAt;
          let h = await hit(c.sel, c);
          if (!h.eff && h.r.covered && !h.r.bar) { await p.waitForTimeout(900); h = await hit(c.sel, c); } // a bar may still be sliding into its place just after the page opened
          if (!h.eff) { if (h.r.covered && !h.r.bar && !chain.length) { fault('covered', u, size, c.sel, 'under ' + h.r.covered, c.name); result(c, 'fault', 'covered by ' + h.r.covered); } else result(c, 'not tested', h.r.covered ? 'covered by ' + h.r.covered + ' after opening' : 'not shown any more'); continue; }
          let flips = h.before !== h.after;
          if (!h.eff.length && !flips && c.on) { /* already on: press a neighbour first, then this one again */
            const mate = await p.evaluate(s => { const e = __qc.find(s); for (let b = e.parentElement, i = 0; b && i < 3; b = b.parentElement, i++) { const m = [...b.querySelectorAll('button,a[href^="#"],[role=tab],[role=radio],input[type=radio]')].find(x => x !== e && x.offsetParent && !x.disabled); if (m) { const all = __qc.collect(); for (const k of all) if (__qc.find(k.sel) === m) return k.sel; } } return null; }, c.sel);
            if (mate) { await hit(mate, known.get(mate) || { kind: 'button' }); h = await hit(c.sel, c); if (h.eff?.length) h.eff.unshift('already chosen at first'); else h.eff = []; sigAt = 'moved'; }
            else h.eff = ['already chosen, the only one'];
          }
          if (c.kind === 'jump' && !h.eff.length) { const okHere = await p.evaluate(s => { const e = __qc.find(s), i = decodeURIComponent((e.hash || '').slice(1)); if (!i || i === 'top') return (e.getAttribute('href') || '') === '#' ? (e.getAttribute('aria-current') ? 'here' : '') : 'top'; const t = document.getElementById(i); return t ? 'here' : ''; }, c.sel); if (okHere) h.eff = ['already at its target']; }
          if (c.kind === 'jump') { const miss = await p.evaluate(s => { const e = __qc.find(s); if (!e) return ''; const i = decodeURIComponent((e.hash || '').slice(1)); return i && i !== 'top' && !/[\/=!]/.test(i) && !document.getElementById(i) && !document.getElementsByName(i).length ? i : ''; }, c.sel); if (miss && !h.eff.some(e => /page|opens|goes/.test(e))) { fault('dead-jump', u, size, c.sel, '#' + miss, c.name); result(c, 'fault', 'no target #' + miss); await reset(chain); continue; } }
          const only = h.eff.length && h.eff.every(e => e === 'remembers' || e === 'forgets');
          if (!h.eff.length && !flips && !h.r?.gone) { const g = await hit(c.sel, c); if (g.eff?.length || g.r?.covered || g.r?.hidden || g.r?.gone) h.eff = g.eff?.length ? g.eff : ['changed the page']; } // pressed twice before it is called dead: some pages answer late
          if (!h.eff.length && !flips) { fault(c.kind === 'select' ? 'maybe-dead' : 'dead-control', u, size, c.sel, 'pressed, nothing changed', c.name); result(c, 'fault', 'does nothing'); await shot('dead'); }
          else if (!c.form && (only || (!h.eff.length && flips)) && c.kind !== 'field') { fault('maybe-dead', u, size, c.sel, 'only its own state changed', c.name); result(c, 'look', 'only its own state changed'); }
          else result(c, 'works', [...new Set(h.eff)].slice(0, 3).join(', ') || 'switches');
          await p.evaluate(() => new Promise(x => setTimeout(x, 40)));
          const look2 = await p.evaluate(() => __qc.look()), nowInv = await p.evaluate(() => __qc.collect()), nowVis = new Set(nowInv.filter(x => x.vis).map(x => x.sel));
          const said = await p.evaluate(h => { const l = __qc.look1(h); return { placeholders: l.placeholders, nulls: l.nulls }; }, HOSTING).catch(() => ({ placeholders: [], nulls: 0 })); // the press may have opened another page
          for (const x of said.placeholders) if (!L.placeholders.includes(x)) fault('placeholder', u, size, c.sel, 'after a press: ' + x, c.name); // a press may write an empty value on the page
          if (said.nulls > (L.nulls || 0)) { fault('placeholder', u, size, c.sel, 'after a press the page says "null"', c.name); L.nulls = said.nulls; }
          const fresh = nowInv.filter(x => x.vis && !baseVis.has(x.sel) && !done.has(x.sel));
          for (const f of fresh) { if (!known.has(f.sel)) known.set(f.sel, f); }
          /* A mode was switched on: is everything else still there, and does it switch off? */
          const modal = [...baseVis].length > 3 && c.kind !== 'field';
          if (modal && (look2 !== look || fresh.length || c.toggle) && !navs.length) {
            const quick = look2 !== look || c.toggle ? true : await p.evaluate(l => { const x = scrollX, y = scrollY; const hid = l.some(s => __qc.reach(s).covered); scrollTo({ left: x, top: y, behavior: 'instant' }); return hid; }, probe.filter(s => nowVis.has(s)));
            const A = quick ? await p.evaluate(s => __qc.reachAll(s), c.sel) : { n: 0, bad: [] }; let newBad = A.bad.filter(b => baseVis.has(b.sel) && !bad.has(b.sel) && b.sel !== c.sel);
            if (newBad.length) { await p.waitForTimeout(450); const B = await p.evaluate(s => __qc.reachAll(s), c.sel); newBad = newBad.filter(b => B.bad.some(x => x.sel === b.sel)); } // seen twice, so not a menu or header that was still moving
            const isBox = newBad.length > 0 && (newBad.length >= Math.min(5, (A.n || 1) * .3) || newBad.every(b => b.full)); // a window or a full-screen view: it must have a way out
            const f1 = look2 !== look && modes < 6 ? await followers() : [];
            for (const f of f1) { fault('pointer-off', u, size, c.sel, `${f.sel} is drawn ${Math.round(f.off)} px from the true pointer${f.moved ? ' (moved by the services bar)' : ''}`, c.name); result(c, 'fault', 'drawn pointer is off'); await shot('pointer'); }
            if (look2 !== look && !isBox && modes++ < 6) {
              const vis = nowInv.filter(x => x.vis && !x.off && x.sel !== c.sel && baseVis.has(x.sel) && !A.bad.some(b => b.sel === x.sel) && !bad.has(x.sel)); const lost = [];
              await p.evaluate(() => __qc.trap(true));
              for (const v of vis.slice(0, 80)) { if (left() < 0) break; const r = await p.evaluate(s => __qc.reach(s), v.sel); if (r.x === undefined) continue; await p.mouse.move(r.x, r.y); await p.mouse.click(r.x, r.y); const l = await p.evaluate(s => __qc.landed(s), v.sel); if (l) lost.push(v.name + ' (press went to ' + l + ')'); }
              await p.evaluate(() => __qc.trap(false));
              if (lost.length > 0) { fault('mode-blocks', u, size, c.sel, `${lost.length} of ${vis.length}: ${lost.slice(0, 3).join('; ')}`, c.name); result(c, 'fault', 'blocks other controls'); }
              if (newBad.length) { fault('mode-blocks', u, size, c.sel, `${newBad.length} covered: ${newBad.slice(0, 3).map(b => b.name + ' under ' + b.by).join('; ')}`, c.name); result(c, 'fault', 'covers other controls'); }
            }
            if (isBox) { /* a box over the page must be closable */
              let ok = false; const again = async () => { const B = await p.evaluate(() => __qc.reachAll()); return B.bad.filter(b => baseVis.has(b.sel) && !bad.has(b.sel)).length < newBad.length * .3; };
              const shuts = x => /^close\b|^[×✕✖x]$/i.test(x.name); // an open panel's own Close was already there, or is scrolled away inside the panel, when a choice in it was pressed
              const closers = nowInv.filter(x => shuts(x) || x.vis && (x.sel === c.sel || (!baseVis.has(x.sel) && /\b(close|cancel|done|back|dismiss|no thanks|not now|skip)\b/i.test(x.name)))).sort((x, y) => /close|^[×✕✖x]$/i.test(y.name) - /close|^[×✕✖x]$/i.test(x.name)); // the box's own Close comes first
              for (const k of closers.slice(0, 3)) { const z = await hit(k.sel, k); if (z.eff && await again()) { ok = true; break; } }
              let esc = false; if (!ok) { await p.keyboard.press('Escape'); await p.waitForTimeout(250); esc = ok = await again(); }
              if (!ok) { await p.mouse.click(S.width - 3, S.height / 2); await p.waitForTimeout(250); ok = await again(); }
              if (!ok) { fault('mode-trap', u, size, c.sel, `${newBad.length} controls stay covered by ${newBad[0].by}`, c.name); result(c, 'fault', 'no way to close it'); await shot('trap'); }
              else if (esc && size === 'phone') { fault('maybe-dead', u, size, c.sel, 'closes only with the Escape key, which a phone does not have', c.name); }
            } else if (c.toggle && flips) {
              let o = await hit(c.sel, c), st = await p.evaluate(s => __qc.state(s), c.sel);
              if (st === h.after && c.kind !== 'tick' && !o.r?.covered) { await p.waitForTimeout(450); st = await p.evaluate(s => __qc.state(s), c.sel); if (st === h.after) { o = await hit(c.sel, c); await p.waitForTimeout(300); st = await p.evaluate(s => __qc.state(s), c.sel); } }
              if ((o.r?.covered && !o.r.bar) || (!o.r?.hidden && st === h.after && c.kind !== 'tick')) { const radio = nowInv.find(x => x.sel === c.sel)?.on && !/expanded/.test('') && nowInv.filter(x => x.on && x.vis).length === nowInv.filter(x => x.on && x.vis).length && await p.evaluate(s => { const e = __qc.find(s); return !!(e && e.parentElement && e.getAttribute('aria-pressed') && [...e.parentElement.querySelectorAll('[aria-pressed]')].length > 1); }, c.sel); if (!radio) { fault('stuck-on', u, size, c.sel, o.r?.covered ? 'covered by ' + o.r.covered : 'second press does not switch it back', c.name); result(c, 'fault', 'cannot be switched off'); } }
            }
          }
          if (fresh.length && chain.length < 3) { const next = [...chain, c.sel]; for (const f of fresh) { if (f.kind === 'link') { if (!done.has(f.sel)) { done.add(f.sel); result(f, 'reached', 'shown after pressing ' + c.name); if (f.href) { if (!linkUse.has(f.href)) linkUse.set(f.href, new Set()); linkUse.get(f.href).add(u); } } } else if (!f.off) { if (rows.get(f.sel)?.result !== 'works') result(f, 'not tested', 'time ran out'); work.unshift({ c: f, chain: next }); } else result(f, 'not tested', 'switched off by the page'); } }
          const s2 = await p.evaluate(() => __qc.sig()); if (s2 === sigB) { at = chain; sigAt = sigB; } else sigAt = 'moved';
        } catch (e) { if (/Target .*closed|crash/i.test(e.message)) throw e; result(c, 'not tested', 'checker error: ' + e.message.split('\n')[0].slice(0, 80)); sigAt = 'moved'; }
      }
      async function followers() {
        const P = [[S.width * .3, S.height * .4], [S.width * .6, S.height * .65]]; const seen = [];
        for (const [x, y] of P) { await p.mouse.move(x - 4, y); await p.mouse.move(x, y, { steps: 3 }); await p.waitForTimeout(320); seen.push(await p.evaluate(() => __qc.floaters())); }
        const outp = []; for (const b of seen[1]) { const a = seen[0].find(z => z.sel === b.sel); if (!a) continue; const dx = b.x - a.x, dy = b.y - a.y; if (Math.abs(dx - (P[1][0] - P[0][0])) > 60 || Math.abs(dy - (P[1][1] - P[0][1])) > 60) continue; const gx = Math.max(b.x - P[1][0], 0, P[1][0] - b.x - b.w), gy = Math.max(b.y - P[1][1], 0, P[1][1] - b.y - b.h), off = Math.hypot(gx, gy); if (off > 24) outp.push({ sel: b.sel, off, moved: b.moved }); }
        return outp;
      }
    }
    for (const e of new Set(errors)) fault('script-error', u, size, '', e);
    for (const m of new Set(missing)) fault('file-missing', u, size, '', m);
  } catch (e) { fault('crash', u, size, '', e.message.split('\n')[0]); }
  finally { await ctx.close().catch(() => { }); }
  coverage.push(...rows.values()); pagesDone.push({ page: short(u), size, ms: Date.now() - t0, controls: rows.size, late: left() < 0, moved: settled && short(settled) });
}

/* ---------- run ---------- */
const T = Date.now(); let { pages, bad, from } = await listPages();
const total = pages.length; if (args.shard) { const [i, n] = args.shard.split('/').map(Number); pages = pages.filter((_, k) => k % n === i - 1); } if (args.limit) pages = pages.slice(0, +args.limit);
log(`${site.name}: ${total} pages listed (${bad.length} do not open), testing ${pages.length} at ${sizes.join(' and ')} size`);
fs.writeFileSync(path.join(out, 'pages.txt'), pages.map(short).join('\n'));
for (const b of bad) if (!b.moved) fault('page-missing', b.u, 'all', '', (b.status || b.error) + ', linked from ' + short(from.get(b.u) || ''));
const jobs = pages.flatMap(u => sizes.map(s => [u, s])); let n = 0;
await Promise.all(Array.from({ length: Math.min(WORKERS, jobs.length) }, async () => {
  let b = await pw.chromium.launch({ args: ['--disable-dev-shm-usage'] }), k = 0;
  while (jobs.length) { const [u, s] = jobs.shift(); if (++k % 60 === 0 || !b.isConnected()) { await b.close().catch(() => { }); b = await pw.chromium.launch({ args: ['--disable-dev-shm-usage'] }); } await testPage(b, u, s); if (++n % 100 === 0) log(`${n} done, ${jobs.length} to go, ${faults.length} findings`); }
  await b.close();
}));
/* Links: every inside address must open, every jump on another page must have its target. Outside addresses are checked with --outside. */
const outside = [];
await Promise.all([...linkUse].map(async ([l, where]) => {
  const w = [...where]; const tell = (r, d) => fault(r, w[0], 'all', l.replace(base, ''), d + (w.length > 1 ? `, on ${w.length} pages` : ''), '');
  if (!/^https?:/.test(l)) return; if (!mine(l)) { outside.push([l, w]); return; }
  if (args.dir && (site.server || []).some(x => new URL(l).pathname === x)) return; // answered by the live server, not by a file
  const r = await follow(home(l)); if (r.outside) return; if (r.status !== 200) { tell('dead-link', r.status || r.error); return; }
  const h = decodeURIComponent((l.split('#')[1] || '')); if (h && h !== 'top' && !/[\/=!:~]/.test(h)) { const ids = idsOf.get(page0(r.url)); if (ids && !ids.has(h) && !w.includes(page0(l))) tell('dead-jump', '#' + h + ' is not on that page'); }
}));
if (args.outside) await Promise.all(outside.map(async ([l, w]) => { const r = await get(l.split('#')[0], 2); if (r.status === 404 || r.status === 410) fault('dead-link', w[0], 'all', l, r.status + (w.length > 1 ? `, on ${w.length} pages` : '')); }));
const mins = ((Date.now() - T) / 60000).toFixed(1);
const count = (l, f) => l.reduce((m, x) => (m[f(x)] = (m[f(x)] || 0) + 1, m), {});
const id = f => [f.rule, f.page, f.size, f.control, f.rule === 'covered' || f.rule === 'wide' ? '' : f.detail.replace(/\d+/g, '#')].join('|');
/* Known faults (the live site today) are shown, but only new ones stop a change. */
const known = args.known && fs.existsSync(args.known) ? new Set(JSON.parse(fs.readFileSync(args.known)).map(id)) : null;
const seen = new Set(), uniq = faults.filter(f => !seen.has(id(f)) && seen.add(id(f)));
const fresh = uniq.filter(f => f.hard && !(known && known.has(id(f))));
const byR = count(coverage, r => r.result), tested = (byR.works || 0) + (byR.reached || 0) + (byR.fault || 0) + (byR.look || 0);
const sum = { site: site.name, base, when: new Date().toISOString(), minutes: +mins, pagesListed: total, pagesTested: new Set(pagesDone.map(p => p.page)).size, sizes, controls: coverage.length, tested, coverage: byR, notTested: count(coverage.filter(r => r.result === 'not tested'), r => r.note.replace(/by .*/, 'by something')), ranOutOfTime: pagesDone.filter(p => p.late).map(p => p.page + ' ' + p.size), faults: count(uniq, f => f.rule), stops: fresh.length, passed: fresh.length === 0, outsideLinks: outside.length };
fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(sum, null, 1)); fs.writeFileSync(path.join(out, 'faults.json'), JSON.stringify(uniq, null, 0).replace(/\},\{/g, '},\n{'));
const q = s => '"' + String(s).replace(/"/g, '""') + '"'; fs.writeFileSync(path.join(out, 'coverage.csv'), 'page,size,kind,name,result,note,control\n' + coverage.sort((a, b) => a.page < b.page ? -1 : a.page > b.page ? 1 : a.size < b.size ? -1 : 1).map(r => [r.page, r.size, r.kind, r.name, r.result, r.note, r.control].map(q).join(',')).join('\n'));
let md = `## ${site.name}: ${sum.passed ? 'PASS' : 'FAIL'}\n\n${sum.pagesTested} of ${total} pages tested at ${sizes.join(' and ')} size. ${tested} of ${coverage.length} controls tested, ${coverage.length - tested} not tested (listed with the reason in coverage.csv). ${mins} minutes.\n\n`;
for (const r of Object.keys(sum.faults).sort((a, b) => HARD.has(b) - HARD.has(a) || sum.faults[b] - sum.faults[a])) { const l = uniq.filter(f => f.rule === r), nn = l.filter(f => fresh.includes(f)); md += `- **${WORDS[r] || r}**: ${l.length}${HARD.has(r) ? known ? `, ${nn.length} new` : '' : ' (to look at, does not stop the change)'}\n`; for (const f of (nn.length ? nn : l).slice(0, 5)) md += `  - ${f.page} (${f.size}) ${f.name || f.control}: ${f.detail}\n`; }
fs.writeFileSync(path.join(out, 'report.md'), md); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
console.log(md); server?.close(); process.exit(sum.passed ? 0 : 1);
