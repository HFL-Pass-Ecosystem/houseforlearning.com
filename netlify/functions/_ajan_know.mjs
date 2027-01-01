// Ajan SNS: what the desk knows. Our own search and our own pathway matcher; no outside service is used.
// The desk knows two things, and both are made only from pages that are already public:
//   data/ajan-index.json     one small row for each public page of the site (title, address, description, key words)
//   data/ajan-pathways.json  the course pathways, the careers each level opens, and the public course pages on each pathway
// A page marked "noindex" (an internal draft) is never included, so the desk cannot show a page that is not yet public.
// Both files are made by: node tools/build_ajan_index.mjs. On a server that holds the site/ folder, the same builder
// refreshes them in the background when the server starts (see _ajan_worker.mjs), so the desk follows the live pages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlToText, decodeEntities, oneLine } from './_ajan_scan.mjs';

// ---------- words ----------
// Letters, marks and digits are kept (marks matter: Indian scripts write vowels as marks), everything else is a space.
export const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ');
export const words = (s) => norm(s).split(/\s+/).filter((w) => w.length > 1 && w.length <= 40);
export const STOP = new Set('the a an and or of to in on for with is are was were be been it this that as at by from we you i me my our your their they them his her he she not no yes can will would should could do does did have has had if then than so but about into over under up down out more most some any all each per via also just very'.split(' '));
// "courses" and "course" are the same word to the search. English only; other scripts are left as they are.
export function fold(w) {
  if (w.length < 4 || !/^[a-z]+$/.test(w)) return w;
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (/(?:ss|ch|sh|x|z)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !/(?:ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}
export const terms = (s) => words(s).filter((w) => !STOP.has(w)).map(fold);

// ---------- search over the page index ----------
// "pause" (optional) is called now and then while the list is made ready, which happens once: a worker on a small host rests there.
const prepared = new WeakMap();
function prepare(index, pause) {
  let p = prepared.get(index); if (p) return p;
  const post = new Map(); // word -> { rows: [row numbers], w: [3 for a word of the title, 1 for a key word] }
  index.forEach((row, i) => {
    const inTitle = new Set(terms(row && row.t));
    const put = (w, weight) => { let e = post.get(w); if (!e) post.set(w, e = { rows: [], w: [] }); e.rows.push(i); e.w.push(weight); };
    for (const w of inTitle) put(w, 3);
    for (const w of new Set(terms(`${(row && row.k) || ''} ${(row && row.d) || ''}`))) if (!inTitle.has(w)) put(w, 1);
    if (pause && (i & 63) === 63) pause();
  });
  p = { post, n: index.length }; prepared.set(index, p); return p;
}
// Words that frame a question and say nothing about its subject ("what", "how", "want", "tell"). They are left out of what is
// searched for, so that "I want to be a chef" looks for "chef" and not for the pages with "want" in their title. The pages
// themselves keep every word.
const ASK = new Set('what which where when who whom whose why how want need tell please give show know find look looking like get let thank hello hi hey ok okay much many'.split(' '));
const LEADS = /\bwhere (?:does|do|will|can|would|could|might) .{1,160}?\blead\b|\bleads? (?:to|on to|up to)\b|\bleading to\b/; // "where does this course lead" is not about lead
const PRICED = /\bhow much\b|\b(?:price|prices|cost|costs|fee|fees|charge|charges) (?:of|for|to)\b|\bwhat (?:is|are|s) the (?:price|prices|cost|costs|fee|fees|charge|charges)\b|\bdo(?:es)? .{1,120}? cost\b/; // "how much does a course cost" asks about the course
const HOW = /\bhow (long|far|often|old|big|soon)\b/; // "how long is the course" is not about long things
export function askTerms(query) {
  const s = String(query || '').slice(0, 2000), m = norm(s).replace(/\s+/g, ' ');
  let t = terms(s).filter((w) => !ASK.has(w));
  if (LEADS.test(m)) t = t.filter((w) => w !== 'lead' && w !== 'leading');
  if (PRICED.test(m)) t = t.filter((w) => !/^(?:price|pricing|cost|fee|charge)$/.test(w));
  const how = HOW.exec(m); if (how) t = t.filter((w) => w !== how[1]);
  return t;
}
const BRAND = new Set(['house', 'learning', 'hfl']), ABOUT_US = ['/about.html', '/'];
// "info" (optional) is filled with whether the best page is worth showing (info.show). It is when the page holds at least
// half of what was asked for (by weight: a rare word counts more, and a word that no page holds counts as much as the rarest)
// and either has a telling word of the question in its title or holds two of them. So "bank transfer" does not bring up a
// page on heat transfer, and "HFL Pass" does not bring up a course that says "pass" once in its description.
export function searchIndex(index, query, n = 5, pause, info) {
  if (info) info.show = false;
  if (!Array.isArray(index) || !index.length) return [];
  const q = [...new Set(askTerms(query))].slice(0, 24); if (!q.length) return [];
  const { post, n: total } = prepare(index, pause), score = new Map(), idf = new Map();
  let all = 0;
  for (const w of q) {
    const e = post.get(w), v = Math.log(1 + total / (e ? e.rows.length : 0.5)); idf.set(w, v); all += v; // a word no page holds weighs as much as the rarest
    if (!e) continue;
    for (let j = 0; j < e.rows.length; j++) score.set(e.rows[j], (score.get(e.rows[j]) || 0) + e.w[j] * v);
  }
  const top = [...score.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, Math.max(0, Math.min(20, n))).map((x) => x[0]);
  let show = false;
  if (q.every((w) => BRAND.has(w))) { // a question about the house itself ("tell me about House for Learning"): the pages about us come first
    const us = ABOUT_US.map((u) => index.findIndex((r) => r && r.u === u)).filter((i) => i >= 0);
    if (us.length) { top.unshift(...us); show = true; }
  }
  if (!show && top.length) {
    const telling = (w) => idf.get(w) >= 2 && !BRAND.has(w); // a word that fewer than one page in seven holds
    let got = 0, inTitle = false, tellTitle = false, tells = 0;
    for (const w of q) { const e = post.get(w), j = e ? e.rows.indexOf(top[0]) : -1; if (j < 0) continue; got += idf.get(w); if (e.w[j] === 3) inTitle = true; if (telling(w)) { tells++; if (e.w[j] === 3) tellTitle = true; } }
    show = got >= all / 2 && (tellTitle || tells >= 2 || (inTitle && !q.some(telling))); // with only everyday words ("courses"), a title that has one will do
  }
  if (info) info.show = show;
  return [...new Set(top)].slice(0, Math.max(0, Math.min(20, n))).map((i) => ({ title: index[i].t, url: index[i].u, about: index[i].d || '' }));
}
// Is this page in the library (so that the desk may point to it)?
const urls = new WeakMap();
export function hasPage(index, url) {
  if (!Array.isArray(index)) return false;
  let u = urls.get(index); if (!u) urls.set(index, u = new Set(index.map((r) => r && r.u)));
  return u.has(url);
}

// ---------- reading the site (the builder) ----------
const attr = (tag, name) => { // the value of name="..." inside one tag
  const low = tag.toLowerCase(); let i = low.indexOf(name + '=');
  while (i > 0 && /[\w-]/.test(low[i - 1])) i = low.indexOf(name + '=', i + 1); // "name=" must not be the end of another word
  if (i < 0) return '';
  const q = tag[i + name.length + 1]; if (q !== '"' && q !== "'") return '';
  const end = tag.indexOf(q, i + name.length + 2); return end < 0 ? '' : tag.slice(i + name.length + 2, end);
};
// What the head of a page says about itself: is it public, and how is it described.
export function pageFacts(html) {
  // the whole head of the page is looked at, however long it is: a page that says "do not list me" must never be missed
  const headEnd = html.search(/<\/head/i), head = html.slice(0, headEnd > 0 ? Math.min(headEnd, 600000) : 120000); let hidden = false, moved = false, about = '';
  const META = /<meta\b/gi;
  for (let n = 0, m; n < 5000 && (m = META.exec(head)); n++) {
    const a = m.index, b = head.indexOf('>', a); if (b < 0) break;
    const tag = head.slice(a, Math.min(b, a + 2000)), low = tag.toLowerCase(), name = attr(low, 'name');
    // read generously, so that a tag written in an unusual way (capitals, no quotes, spaces round the "=") still hides its page
    if (/\bname\s{0,8}=\s{0,8}["']?(?:robots|googlebot)\b/.test(low) && /\b(?:noindex|none)\b/.test(low)) hidden = true;
    if (/\bhttp-equiv\s{0,8}=\s{0,8}["']?refresh\b/.test(low)) moved = true;
    if (!about && name === 'description') about = attr(tag, 'content');
    META.lastIndex = b + 1;
  }
  let title = ''; const t0 = head.search(/<title\b/i), t1 = t0 < 0 ? -1 : head.indexOf('>', t0), rest = t1 < 0 ? '' : head.slice(t1 + 1, t1 + 2000), t2 = rest.search(/<\/title/i);
  if (t2 > 0) title = rest.slice(0, t2);
  return { hidden, moved, title: oneLine(decodeEntities(title)), about: oneLine(decodeEntities(about)).slice(0, 160) };
}
// Every page of the site: the top folder and the folders inside it, except those that hold no pages of their own.
function htmlFiles(dir, out = [], depth = 0) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < 8 && e.name !== 'assets' && e.name !== 'node_modules') htmlFiles(p, out, depth + 1); }
    else if (e.isFile() && e.name.endsWith('.html')) out.push(p);
  }
  return out;
}
// The library: one row for each public page. A page marked "noindex" (a draft), a page that only sends the visitor on, and the
// "not found" page are left out, and their addresses are returned as "hidden" so nothing else lists them either.
export function buildIndex(siteDir, pause = () => {}) {
  const rows = [], hidden = new Set();
  for (const file of htmlFiles(siteDir)) {
    pause(); // a worker that must leave the processor to the pages rests here
    const rel = path.relative(siteDir, file).split(path.sep).join('/');
    const url = '/' + (rel === 'index.html' ? '' : rel.endsWith('/index.html') ? rel.slice(0, -10) : rel);
    let html; try { html = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const f = pageFacts(html);
    if (f.hidden || f.moved || rel === '404.html') { hidden.add('/' + rel); continue; }
    const m0 = html.indexOf('<main'), m1 = m0 < 0 ? -1 : html.indexOf('</main>', m0);
    const body = htmlToText(m0 < 0 ? html : html.slice(m0, m1 < 0 ? m0 + 60000 : Math.min(m1, m0 + 60000)), 3000);
    const count = new Map(); for (const w of words(body)) if (w.length > 3 && !STOP.has(w)) count.set(w, (count.get(w) || 0) + 1);
    const key = [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 14).map((x) => x[0]).join(' ');
    rows.push({ t: (f.title || rel).slice(0, 90), u: url, d: f.about, k: key });
  }
  rows.sort((a, b) => (a.u < b.u ? -1 : a.u > b.u ? 1 : 0));
  return { rows, hidden };
}

// ---------- pathways ----------
const MARKET = 'https://hfl-phygital-markets.com/';
// The note under every pathway answer. It is, word for word, the note already shown on the public pathway pages
// (hfl-phygital-markets.com/pathways.html), so the desk says nothing about levels, jobs or prices that those pages do not say.
export const PATHWAY_NOTE = 'A level never replaces a licence the law requires. Pathways are routes, not vacancies or promises of a job. Prices are shown only where an offer has one.';
const readJsonFile = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
// The pathways with their careers, and the public course pages suggested for each. "hidden" holds the pages that are not public.
export function buildPathways(root, hidden = new Set()) {
  const cat = readJsonFile(path.join(root, 'site', 'assets', 'levels', 'catalogue.json')), snap = readJsonFile(path.join(root, 'data', 'levels', 'pathways_snapshot.json'));
  if (!cat || !snap || !Array.isArray(cat.courses) || !Array.isArray(snap.pathways)) return null;
  const slug = snap.slugs || {}, at = new Map();
  const pathways = snap.pathways.map((p, i) => {
    at.set(p.code, i); const s = slug[p.sector];
    return { code: p.code, name: p.name, sector: p.sector, levels: p.levels || '', careers: Object.entries(p.careers_by_level || {}).filter((x) => Array.isArray(x[1]) && x[1].length),
      page: `${MARKET}pathways-${p.site}.html#${p.code}`, marketplace: s ? `${MARKET}d-${s}-marketplace.html` : '', workplace: s ? `${MARKET}d-${s}-workplace.html` : '' };
  });
  const courses = [];
  for (const c of cat.courses) {
    const i = c && c.pathway ? at.get(c.pathway.code) : undefined; if (i === undefined || !c.page || !c.title) continue;
    if (hidden.has('/' + c.page) || !fs.existsSync(path.join(root, 'site', c.page))) continue; // a course whose page is not public is left out
    if (c.pathway.marketplace && c.pathway.marketplace.startsWith(MARKET)) pathways[i].marketplace = c.pathway.marketplace;
    if (c.pathway.workplace && c.pathway.workplace.startsWith(MARKET)) pathways[i].workplace = c.pathway.workplace;
    courses.push({ t: String(c.title).slice(0, 120), u: '/' + c.page, c: String(c.collection || '').slice(0, 60), p: i });
  }
  return { all: MARKET + 'pathways.html', pathways, courses, atlas: buildAtlas(root, hidden) };
}
// The course pathways of this site, as its public page "Pathways by sector" shows them (site/assets/pathways/pathways-v2.json):
// for each pathway a ladder of roles and its courses from Foundation to Professional. Only a course whose own page is public
// is kept, a pathway with no such course is left out, and nothing is kept at all when the atlas page itself is not public.
const ATLAS_PAGE = 'pathways-atlas.html', COURSE_LEVELS = ['Foundation', 'Diploma', 'Advanced', 'Professional'];
export function buildAtlas(root, hidden = new Set()) {
  if (hidden.has('/' + ATLAS_PAGE) || !fs.existsSync(path.join(root, 'site', ATLAS_PAGE))) return null;
  const d = readJsonFile(path.join(root, 'site', 'assets', 'pathways', 'pathways-v2.json'));
  if (!d || !Array.isArray(d.pathways)) return null;
  const pathways = [], courses = [];
  for (const p of d.pathways) {
    if (!p || !p.name || !Array.isArray(p.ladder) || !Array.isArray(p.courses)) continue;
    const mine = [];
    for (const c of p.courses) {
      if (!c || !c.title || typeof c.page !== 'string' || !/^[\w.-]+\.html$/.test(c.page)) continue;
      if (hidden.has('/' + c.page) || !fs.existsSync(path.join(root, 'site', c.page))) continue; // a course whose page is not public is left out
      mine.push({ t: String(c.title).slice(0, 120), u: '/' + c.page, l: Math.max(0, COURSE_LEVELS.indexOf(c.level)), h: Number(c.hours) > 0 ? Number(c.hours) : 0 });
    }
    if (!mine.length) continue;
    mine.sort((a, b) => a.l - b.l); // Foundation first; within a level the order of the atlas is kept
    const i = pathways.length;
    pathways.push({ code: /^P\d{1,4}$/.test(p.code || '') ? p.code : '', name: String(p.name).slice(0, 90), sector: String(p.sector || '').slice(0, 90), sc: /^S\d{1,3}$/.test(p.sector_code || '') ? p.sector_code : '',
      ladder: p.ladder.slice(0, 5).map((r) => String(r).slice(0, 60)), n: mine.length, hours: mine.reduce((a, c) => a + c.h, 0) });
    for (const c of mine) courses.push({ t: c.t, u: c.u, l: c.l, p: i });
  }
  return pathways.length ? { page: '/' + ATLAS_PAGE, pathways, courses } : null;
}

// ---------- matching a request to a pathway ----------
const GENERIC = new Set(['course', 'career', 'pathway', 'job', 'role', 'become', 'becoming', 'want', 'work', 'working', 'level', 'learn', 'learning', 'study', 'studying', 'lead', 'take', 'need', 'like', 'best', 'good', 'after', 'next', 'start', 'what', 'which', 'where', 'how', 'who', 'please', 'tell', 'show', 'give', 'make', 'help', 'find', 'house', 'hfl', 'ajan', 'sns']); // the last four are our own name: "jobs at House for Learning" is not about "Commercial houses"
// Everyday words for roles that the list names differently. Kept short on purpose: the list itself is the owner's data.
const ALSO = new Map([['programmer', 'developer'], ['programming', 'developer'], ['coding', 'developer']]);
const shortSector = (s) => String(s || '').replace(/\s*\([^)]*\)\s*$/, '');
const phrase = (s) => ' ' + norm(s).split(/\s+/).filter(Boolean).map(fold).join(' ') + ' '; // every word is kept, so "R&D engineer" is not just "engineer"
// Word forms. "nursing" and "nurse", "welding" and "welder", "teaching" and "teacher", "accounting" and "accountant" share a
// root. It is used only for a word of the request that the pathway list does not hold: that word is then read as the listed
// words with the same root. A word the list holds is never changed. A root has at least four letters ("caring" is not "car").
export function roots(w) {
  const out = [w]; if (!/^[a-z]+$/.test(w)) return out.filter((x) => x.length >= 4);
  const single = (x) => (x.length > 3 && x[x.length - 1] === x[x.length - 2] && !/[aeiou]/.test(x[x.length - 1]) ? x.slice(0, -1) : x); // "programm" -> "program"
  if (w.length >= 6 && w.endsWith('ing')) { const x = w.slice(0, -3); out.push(x, single(x), single(x) + 'e'); }
  else if (w.length >= 5 && /(?:er|or)$/.test(w)) { const x = w.slice(0, -2); out.push(x, single(x), single(x) + 'e'); }
  else if (w.length >= 7 && /(?:ian|ant|ist)$/.test(w)) out.push(w.slice(0, -3), w.slice(0, -3) + 'y');
  return [...new Set(out)].filter((x) => x.length >= 4);
}
const matcher = new WeakMap();
function prepareMatcher(P) {
  let m = matcher.get(P); if (m) return m;
  const weight = P.pathways.map(() => new Map()); // for each pathway: word -> how strongly the word points to it
  const put = (i, s, w) => { for (const t of terms(s)) if (!GENERIC.has(t) && (weight[i].get(t) || 0) < w) weight[i].set(t, w); };
  const careers = []; // { i: pathway, level, title, key: ' folded words ' }
  P.pathways.forEach((p, i) => {
    put(i, p.name, 6); put(i, shortSector(p.sector), 3);
    for (const [level, list] of p.careers) for (const title of list) { put(i, title, 2); const key = phrase(title); if (key.length > 3) careers.push({ i, level, title, key }); }
  });
  const courseTerms = P.courses.map((c) => { const t = [...new Set(terms(c.t))].filter((x) => !GENERIC.has(x)); for (const x of t) if (!weight[c.p].has(x)) weight[c.p].set(x, 1); return t; });
  const df = new Map(); for (const w of weight) for (const t of w.keys()) df.set(t, (df.get(t) || 0) + 1);
  const cdf = new Map(); for (const t of courseTerms) for (const x of t) cdf.set(x, (cdf.get(x) || 0) + 1);
  const shared = new Map(); for (const c of careers) { let set = shared.get(c.key); if (!set) shared.set(c.key, set = new Set()); set.add(c.i); }
  for (const c of careers) c.bonus = 12 / Math.sqrt(shared.get(c.key).size); // a title found on many pathways says less about each one
  const byRoot = new Map(); for (const t of df.keys()) for (const r of roots(t)) { let set = byRoot.get(r); if (!set) byRoot.set(r, set = []); set.push(t); }
  m = { weight, careers, courseTerms, df, cdf, byRoot, names: P.pathways.map((p) => phrase(p.name)) }; matcher.set(P, m); return m;
}
// The listed words that share a root with a word the list does not hold, shortest first (at most four).
function sameRoot(m, w) {
  if (m.df.has(w) || m.cdf.has(w) || GENERIC.has(w) || STOP.has(w)) return null;
  const found = new Set(); for (const r of roots(w)) for (const t of m.byRoot.get(r) || []) found.add(t);
  return found.size ? [...found].sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).slice(0, 4) : null;
}
// The pathway that fits the words best, with the reasons. Returns null when nothing fits.
// sure: the match rests on a role or a pathway named in the request, on a course named in it, or on words that point to this
// pathway clearly more than to any other. bare: the request is nothing but that role or pathway ("welder", "data engineer").
export function matchPathway(P, text) {
  if (!P || !P.pathways || !P.pathways.length) return null;
  const m = prepareMatcher(P), raw = String(text || '').slice(0, 24000), swap = new Map();
  const asked = [...new Set(terms(raw))].filter((t) => !GENERIC.has(t)).slice(0, 400);
  for (const t of asked) { const same = sameRoot(m, t); if (same) swap.set(t, same); }
  for (const [word, role] of ALSO) if (asked.includes(word) && !asked.includes('plc')) swap.set(word, [role]); // "PLC programmer" is a listed role of its own
  if (/\bIT\b|\bI\.T\./.test(raw.slice(0, 4000))) asked.push('software'); // "IT" in capitals is the trade; "it" is a stop word
  const q = [...new Set(asked.flatMap((t) => swap.get(t) || [t]))];
  if (!q.length) return null;
  const said0 = phrase(raw), said1 = swap.size ? ' ' + said0.trim().split(' ').map((t) => (swap.has(t) ? swap.get(t)[0] : t)).join(' ') + ' ' : said0;
  const says = (key) => said0.includes(key) || (said1 !== said0 && said1.includes(key));
  const n = P.pathways.length, score = new Array(n).fill(0), why = P.pathways.map(() => []), strong = new Array(n).fill(false), named2 = new Array(n).fill(false), inPhrase = P.pathways.map(() => new Set());
  for (const t of q) { const d = m.df.get(t); if (!d) continue; const idf = Math.log(1 + n / d); for (let i = 0; i < n; i++) { const w = m.weight[i].get(t); if (w) { score[i] += w * idf; if (w >= 3) strong[i] = true; } } }
  for (let i = 0; i < n; i++) if (m.names[i].length > 3 && says(m.names[i])) { score[i] += 10; strong[i] = true; named2[i] = true; for (const t of m.names[i].trim().split(' ')) inPhrase[i].add(t); }
  for (const c of m.careers) if (says(c.key)) { score[c.i] += c.bonus; strong[c.i] = true; named2[c.i] = true; for (const t of c.key.trim().split(' ')) inPhrase[c.i].add(t); if (why[c.i].length < 4 && !why[c.i].some((x) => x.title === c.title)) why[c.i].push({ title: c.title, level: c.level }); }
  // a course named in the request points to its own pathway
  const qs = new Set(q), ranked = [];
  m.courseTerms.forEach((t, k) => {
    if (!t.length) return; let hit = 0, s = 0;
    for (const x of t) if (qs.has(x)) { hit++; s += Math.log(1 + P.courses.length / (m.cdf.get(x) || 1)); }
    if (hit) ranked.push({ k, hit, s, all: hit === t.length && t.length >= 2 });
  });
  ranked.sort((a, b) => Number(b.all) - Number(a.all) || b.s - a.s || a.k - b.k);
  const named = ranked.length && (ranked[0].all || ranked[0].hit >= 3) ? ranked[0].k : -1;
  if (named >= 0) score[P.courses[named].p] += 20;
  const order = score.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  if (order[0][0] < 4) return null;
  const best = order[0][1], second = order.length > 1 ? order[1][0] : 0;
  const sure = named2[best] || (named >= 0 && P.courses[named].p === best) || (order[0][0] >= 6 && order[0][0] >= 1.5 * second);
  const bare = named2[best] && q.length <= 6 && q.every((t) => inPhrase[best].has(t));
  // via: the words of the request, as typed, that point to this pathway by its name, its sector or one of its roles
  const via = asked.filter((t) => (swap.get(t) || [t]).some((x) => (m.weight[best].get(x) || 0) >= 2 || inPhrase[best].has(x)));
  return { pathway: best, sure, bare, via, why: why[best], course: named, courses: ranked.filter((r) => P.courses[r.k].p === best).map((r) => r.k),
    also: order.slice(1, 4).filter((x) => strong[x[1]] && x[0] >= Math.max(6, order[0][0] * 0.5)).slice(0, 2).map((x) => x[1]) };
}

// ---------- matching a request to a course pathway of this site ----------
// A course pathway is shown only on plain evidence, because a wrong one misleads. The evidence is what the public page
// "Pathways by sector" itself shows: the name of the pathway, its ladder of roles and the titles of its courses.
//   1. its name said in full ("nursing", "data analysis", "renewable energy");
//   2. one of its roles said in full ("site supervisor", "staff nurse", "project manager"). A role made only of words found
//      on many ladders ("lab technician", "plant operator") is too general, unless the name of the pathway has one of them;
//   3. a trade word: a role of one word, or the last word of two roles of one ladder, found on one or two ladders ("nurse",
//      "plumber", "chef", "electrician"), and so "plumbing" by its root. A word that ends roles on many ladders is a rank:
//      it counts only for the pathways whose own name has the same root ("teacher" and School teaching, "developer" and
//      Software development), and only when those are three or fewer. "manager", "engineer" or "technician" say nothing;
//   4. one of its courses named in full, in a short request;
//   5. every word of a short request found in its name, and in no other name ("water treatment", "public health");
//   6. a request about one thing only ("courses for accounting", "work in a hotel", "sales jobs"), when that word is a part
//      of the name by itself (Accounting and finance, Marketing and sales) or leads a name of two words (Hotel operations),
//      and is in no other name and on no other ladder.
// When pathways have the same evidence, the other words of the request decide ("solar installer", "primary school teacher").
// A broad word that names one sector ("energy", "space", "healthcare") gives the sector and its pathways.
const atlasReady = new WeakMap();
const nameRoots = (w) => (w.length >= 9 && w.endsWith('ment') ? [...roots(w), w.slice(0, -4)] : roots(w)); // "development" and "developer"
// Words that say a request is about work or study in general, not about one field.
const FILLER = new Set(('job career course pathway profession vocation occupation employment ladder field sector industry area training class diploma degree certificate general ' +
  'get go going look looking interested interest join apply enter move change switch grow future new option opportunity vacancy position hiring much many kind type thing way path route step ' +
  'information info detail list suggest recommend advice idea scope today now son daughter child friend brother sister myself really someone people person available offer open there here one ' +
  'am doing know think year month online').split(' '));
// Words of a sector's name that say nothing by themselves, or mean something else in most questions ("a communication course").
const SECTOR_SKIP = new Set(['including', 'outer', 'micro', 'small', 'medium', 'life', 'science', 'connected', 'device', 'communication', 'development', 'enterprise', 'management']);
// Everyday words that are a part of a pathway's name but mean something else in most questions ("what should I study after school").
const EVERYDAY = new Set(['school', 'test', 'language', 'content', 'market', 'control', 'contract', 'drive', 'starting']);
function prepareAtlas(A) {
  let m = atlasReady.get(A); if (m) return m;
  const n = A.pathways.length, names = A.pathways.map((p) => phrase(p.name)), nameTerms = A.pathways.map((p) => new Set(terms(p.name)));
  const near = A.pathways.map((p, i) => new Set(nameTerms[i])), titles = A.pathways.map(() => new Set()); // the words of its name and ladder, and of its course titles
  const roles = [], heads = new Map(), nameAt = new Map(), ladderAt = new Map();
  const at = (map, w, i) => { let set = map.get(w); if (!set) map.set(w, set = new Set()); set.add(i); };
  A.pathways.forEach((p, i) => {
    for (const w of nameTerms[i]) at(nameAt, w, i);
    p.ladder.forEach((role, step) => {
      for (const w of new Set(terms(role))) { at(ladderAt, w, i); near[i].add(w); }
      for (const alt of String(role).split(/\s+or\s+/i)) { // "Journalist or producer" is two roles
        const ws = phrase(alt).trim().split(' ').filter(Boolean); if (!ws.length) continue;
        if (ws.length > 1) roles.push({ i, step: step + 1, title: role, key: ' ' + ws.join(' ') + ' ', ws });
        const h = ws[ws.length - 1]; if (h.length < 4 || GENERIC.has(h) || STOP.has(h)) continue;
        let mp = heads.get(h); if (!mp) heads.set(h, mp = new Map());
        const e = mp.get(i) || { i, count: 0, alone: false, title: role, step: step + 1 }; e.count++; if (ws.length === 1) e.alone = true; mp.set(i, e);
      }
    });
  });
  const sameRootAsName = (i, w) => [...nameTerms[i]].some((x) => x === w || nameRoots(x).some((r) => roots(w).includes(r)));
  const trade = new Map(), rank = new Set(), byRoot = new Map(); // trade word -> [{ i, title, step }]
  for (const [h, mp] of heads) {
    const all = [...mp.values()];
    if (all.length <= 2) { if (all.some((e) => e.alone || e.count >= 2)) trade.set(h, all); continue; } // "planner" ends one role on two ladders: it says too little
    const mine = all.filter((e) => [...nameTerms[e.i]].some((x) => x !== h && nameRoots(x).some((r) => roots(h).includes(r)))); // the rank and the name share a root
    if (mine.length && mine.length <= 3) trade.set(h, mine); else rank.add(h);
  }
  for (const h of trade.keys()) for (const r of roots(h)) { let a = byRoot.get(r); if (!a) byRoot.set(r, a = []); a.push(h); }
  // a role of general words only says nothing about its pathway
  const shared = new Map(), kept = [];
  for (const r of roles) {
    const h = r.ws[r.ws.length - 1], general = rank.has(h) && r.ws.slice(0, -1).every((w) => STOP.has(w) || (ladderAt.get(w) || new Set()).size >= 4) && !r.ws.some((w) => w.length >= 4 && sameRootAsName(r.i, w));
    if (general) continue;
    kept.push(r); let set = shared.get(r.key); if (!set) shared.set(r.key, set = new Set()); set.add(r.i);
  }
  for (const r of kept) r.bonus = 12 / Math.sqrt(shared.get(r.key).size);
  const general = new Set(); for (const [w, set] of nameAt) if (set.size >= 4) general.add(w); // "management", "engineering", "energy", "water": in four names or more
  // a word that is a part of a name by itself ("Accounting" and "finance" in "Accounting and finance") or leads a name of two words ("Hotel operations")
  const lead = new Map();
  A.pathways.forEach((p, i) => {
    const parts = String(p.name).split(/,|\s+and\s+/i).map((x) => terms(x)), whole = terms(p.name), found = parts.filter((x) => x.length === 1).map((x) => x[0]);
    if (whole.length === 2) found.push(whole[0]);
    for (const w of new Set(found)) {
      if (w.length < 4 || GENERIC.has(w) || FILLER.has(w) || EVERYDAY.has(w) || general.has(w) || rank.has(w) || nameAt.get(w).size !== 1) continue;
      const lad = ladderAt.get(w); if (!lad || [...lad].every((x) => x === i)) lead.set(w, i);
    }
  });
  const courseTerms = A.courses.map((c) => { const t = [...new Set(terms(c.t))].filter((x) => !GENERIC.has(x)); for (const w of t) titles[c.p].add(w); return t; });
  const sectors = new Map(); // code -> { code, name, terms, pathways }
  A.pathways.forEach((p, i) => { const code = p.sc || p.sector; if (!code) return; let s = sectors.get(code); if (!s) sectors.set(code, s = { code: p.sc || '', name: p.sector, terms: new Set(terms(p.sector)), pathways: [] }); s.pathways.push(i); });
  const sectorAt = new Map(); for (const s of sectors.values()) for (const w of s.terms) { let a = sectorAt.get(w); if (!a) sectorAt.set(w, a = []); a.push(s); }
  m = { names, nameTerms, near, titles, roles: kept, trade, rank, byRoot, general, lead, courseTerms, nameAt, ladderAt, sectors: [...sectors.values()], sectorAt }; atlasReady.set(A, m); return m;
}
// The course pathways that fit the words, best first, at most three:
//   { pathways: [{ pathway, score, why: [{ title, step }], course }], sector, strict, bare }
// sector: the one sector the words name, { code, name, pathways: [indexes] }, or null.
// strict: the best pathway rests on its name, a role, a trade word or a course (1 to 4). bare: the request is nothing else.
export function matchAtlas(A, text) {
  const none = { pathways: [], sector: null, strict: false, bare: false };
  if (!A || !Array.isArray(A.pathways) || !A.pathways.length || !Array.isArray(A.courses)) return none;
  const m = prepareAtlas(A), raw = String(text || '').slice(0, 24000), n = A.pathways.length;
  const asked = [...new Set(terms(raw))].filter((t) => !GENERIC.has(t)).slice(0, 400); if (!asked.length) return none;
  const swap = new Map(); for (const [word, role] of ALSO) if (asked.includes(word) && !asked.includes('plc')) swap.set(word, role);
  const said0 = phrase(raw), said = swap.size ? ' ' + said0.trim().split(' ').map((t) => swap.get(t) || t).join(' ') + ' ' : said0;
  const says = (key) => said0.includes(key) || (said !== said0 && said.includes(key));
  const score = new Array(n).fill(0), strict = new Array(n).fill(false), why = A.pathways.map(() => []), course = new Array(n).fill(-1), used = A.pathways.map(() => new Set());
  const note = (i, title, step) => { if (why[i].length < 3 && !why[i].some((x) => x.title === title)) why[i].push({ title, step }); };
  for (let i = 0; i < n; i++) if (m.names[i].length > 5 && says(m.names[i])) { score[i] += 10; strict[i] = true; for (const w of m.nameTerms[i]) used[i].add(w); } // 1
  const inRole = new Map(); // a word of a role said in full -> the pathways that have that role
  for (const r of m.roles) if (says(r.key)) { // 2
    score[r.i] += r.bonus; strict[r.i] = true; note(r.i, r.title, r.step);
    for (const w of r.ws) { used[r.i].add(w); let set = inRole.get(w); if (!set) inRole.set(w, set = new Set()); set.add(r.i); }
  }
  const seen = new Set();
  for (const t0 of asked) { // 3
    const t = swap.get(t0) || t0, mine = m.nameAt.get(t);
    const known = m.nameAt.has(t) || m.ladderAt.has(t) || m.rank.has(t); // a word the atlas itself uses is read as another only when both point to the same pathways ("teaching" and "teacher")
    const hs = m.trade.has(t) ? [t] : [...new Set(roots(t).flatMap((r) => m.byRoot.get(r) || []))].filter((h) => !known || (mine && !m.rank.has(t) && [...mine].every((i) => m.trade.get(h).some((e) => e.i === i))));
    for (const h of hs) {
      if (seen.has(h)) continue; seen.add(h);
      const within = inRole.get(t); // "curriculum developer" is a role of its own: "developer" in it does not point to Software development
      const list = m.trade.get(h).filter((e) => !within || within.has(e.i));
      for (const e of list) { score[e.i] += 10 / Math.sqrt(list.length); strict[e.i] = true; note(e.i, e.title, e.step); used[e.i].add(t0); }
    }
  }
  const qs = new Set(asked);
  if (asked.length <= 12) m.courseTerms.forEach((t, k) => { if (t.length >= 2 && t.every((x) => qs.has(x))) { const i = A.courses[k].p; if (course[i] < 0) { course[i] = k; score[i] += 8; strict[i] = true; for (const w of t) used[i].add(w); } } }); // 4
  // what the request is about, once the words about work in general and the ranks are set aside
  const subject = asked.filter((t) => !FILLER.has(t) && !m.rank.has(t)), distinct = subject.filter((t) => !m.general.has(t));
  let sector = null;
  if (subject.length >= 2 && subject.length <= 4) { // 5
    const inSector = m.sectors.filter((s) => subject.every((w) => s.terms.has(w)));
    const inName = []; for (let i = 0; i < n; i++) if (subject.every((w) => m.nameTerms[i].has(w))) inName.push(i);
    if (inSector.length === 1) sector = inSector[0]; // "project management" is a whole sector, not one of its pathways
    else if (inName.length === 1 && distinct.length) { score[inName[0]] += 8; for (const w of subject) used[inName[0]].add(w); }
  }
  if (distinct.length === 1) { const i = m.lead.get(distinct[0]); if (i !== undefined) { score[i] += 6; used[i].add(distinct[0]); } } // 6
  if (!sector && subject.length && subject.length <= 3) { // a word that belongs to one sector's name, with nothing beside it but general words
    const named = new Set(); for (const w of subject) { const list = m.sectorAt.get(w); if (list && list.length === 1 && w.length >= 4 && !SECTOR_SKIP.has(w)) named.add(list[0]); }
    if (named.size === 1) { const s = [...named][0]; if (subject.every((w) => s.terms.has(w) || m.general.has(w))) sector = s; }
  }
  const sectorOut = sector ? { code: sector.code, name: sector.name, pathways: sector.pathways.slice() } : null;
  let found = []; for (let i = 0; i < n; i++) if (score[i] >= 5.5) found.push(i);
  if (found.length > 1) { // the other words of the request decide between pathways with the same evidence
    const extra = new Map(found.map((i) => [i, asked.reduce((a, w) => a + (FILLER.has(w) ? 0 : m.near[i].has(w) ? 3 : m.titles[i].has(w) ? 1 : 0), 0)]));
    found = found.filter((j) => !found.some((i) => i !== j && Math.abs(score[i] - score[j]) < 0.01 && extra.get(i) > extra.get(j)));
  }
  if (!found.length) return sectorOut ? { pathways: [], sector: sectorOut, strict: false, bare: false } : none;
  found.sort((a, b) => score[b] - score[a] || a - b);
  const best = found[0], top = score[best];
  return { pathways: found.filter((i) => score[i] >= Math.max(5.5, top * 0.6)).slice(0, 3).map((i) => ({ pathway: i, score: score[i], why: why[i], course: course[i] })),
    sector: null, strict: strict[best], bare: strict[best] && asked.length <= 6 && asked.every((w) => used[best].has(w) || FILLER.has(w)) };
}
const listOf = (a, max) => (a.length > max ? `${a.slice(0, max).join(', ')} and ${a.length - max} more` : a.join(', '));
// The course pathways of this site in an answer: the lines and the links for what matchAtlas found.
function atlasPart(A, own) {
  const out = [], links = [], ladder = (p) => p.ladder.join(', then ');
  // The sector is named in the link as well: with no sector chosen the page lists only its first 60 pathways, and a card that is not listed cannot open.
  const card = (p) => `${A.page}${p.sc ? `?sector=${p.sc}` : ''}${p.code ? `#${p.code}` : ''}`;
  if (own.pathways.length) {
    const first = own.pathways[0], p = A.pathways[first.pathway], mine = [];
    A.courses.forEach((c, k) => { if (c.p === first.pathway) mine.push(k); });
    const named = first.course >= 0 && mine.includes(first.course) ? first.course : -1;
    if (named >= 0) { mine.splice(mine.indexOf(named), 1); mine.unshift(named); out.push(`Course: ${A.courses[named].t} (${COURSE_LEVELS[A.courses[named].l] || 'course'})`, 'This course is a step of the course pathway below.', ''); }
    const levels = COURSE_LEVELS.map((name, l) => [name, mine.filter((k) => A.courses[k].l === l).length]).filter((x) => x[1]);
    out.push(`Course pathway on House for Learning: ${p.name}`, `${p.sector ? p.sector + ' · ' : ''}${mine.length} ${mine.length === 1 ? 'course' : 'courses'}${p.hours ? ` · ${p.hours} learning hours` : ''}`, `Career ladder: ${ladder(p)}`);
    out.push(`Courses by level: ${levels.map(([name, c]) => `${name} ${c}`).join(', ')}`, named >= 0 ? 'The course you named, then the first courses:' : 'First courses:', ...mine.slice(0, 3).map((k, i) => `${i + 1}. ${A.courses[k].t} (${COURSE_LEVELS[A.courses[k].l] || 'course'})`));
    if (mine.length > 3) out.push(`…and ${mine.length - 3} more in this course pathway.`);
    links.push({ title: `Course pathway: ${p.name} (its ladder and ${mine.length} ${mine.length === 1 ? 'course' : 'courses'})`, url: card(p) });
    for (const k of mine.slice(0, 3)) links.push({ title: A.courses[k].t, url: A.courses[k].u });
    const rest = own.pathways.slice(1).map((x) => A.pathways[x.pathway]);
    if (rest.length) { out.push('', 'Other course pathways close to your words', ...rest.map((q) => `• ${q.name}: ${ladder(q)} (${q.n} ${q.n === 1 ? 'course' : 'courses'})`)); for (const q of rest) links.push({ title: `Course pathway: ${q.name}`, url: card(q) }); }
  } else if (own.sector) {
    const list = own.sector.pathways.map((i) => A.pathways[i]);
    out.push(`Sector on House for Learning: ${own.sector.name}`, `Its ${list.length} course pathways, each with a career ladder and its courses: ${list.map((q) => q.name).join('; ')}.`);
    links.push({ title: `Sector: ${own.sector.name} (${list.length} course pathways)`, url: `${A.page}${own.sector.code ? `?sector=${own.sector.code}` : ''}` });
  }
  return { out, links };
}
// The Pathway Studio's answer: { output, links }. The course pathway of this site comes first when the words name one, then the
// career pathway with its levels, roles, marketplace and workplace. A career pathway that is only a guess is left out when a
// course pathway was found.
export function pathwayAnswer(P, text) {
  if (!P || !P.pathways || !P.pathways.length) return { output: 'The pathway list is not loaded on this server yet, so I cannot match a pathway right now. Please try again a little later.', links: [] };
  const hit = matchPathway(P, text);
  const A = P.atlas && P.atlas.page && Array.isArray(P.atlas.pathways) && P.atlas.pathways.length && Array.isArray(P.atlas.courses) ? P.atlas : null;
  const own = A ? matchAtlas(A, text) : { pathways: [], sector: null }, part = A ? atlasPart(A, own) : { out: [], links: [] };
  const bySector = A ? [{ title: 'Pathways by sector on House for Learning', url: A.page }] : [];
  if (!hit && !part.out.length) {
    const sectors = [...new Set(P.pathways.map((p) => shortSector(p.sector)))];
    return { output: `I could not match your words to one pathway yet. Tell me the career you have in mind, for example "data engineer", "nurse" or "solar installer".\n\nThere are ${P.pathways.length} pathways across these sectors: ${sectors.join('; ')}.`, links: [{ title: 'All course and career pathways', url: P.all }, ...bySector] };
  }
  const career = hit && (hit.sure || !own.pathways.length) ? hit : null; // a guess is not put beside a course pathway that was found
  const out = own.pathways.length ? [...part.out] : [], links = own.pathways.length ? [...part.links] : [];
  if (career) {
    const p = P.pathways[career.pathway], mine = [], seen = new Set();
    for (const k of [...(career.course >= 0 && P.courses[career.course].p === career.pathway ? [career.course] : []), ...career.courses]) if (!seen.has(k)) { seen.add(k); mine.push(k); }
    P.courses.forEach((c, k) => { if (c.p === career.pathway && !seen.has(k)) { seen.add(k); mine.push(k); } });
    const named = career.course >= 0 && P.courses[career.course].p === career.pathway ? P.courses[career.course] : null;
    if (out.length) out.push('');
    if (named) out.push(`Course: ${named.t}${named.c ? ` (${named.c})` : ''}`, 'This course is suggested for the pathway below.', '');
    out.push(`Pathway: ${p.name}`, `${p.levels ? p.levels + ' · ' : ''}opens onto ${shortSector(p.sector)}`);
    if (career.why.length) out.push('', `Your words matched: ${career.why.map((w) => `${w.title} (a role at ${w.level})`).join('; ')}`);
    out.push('', 'Careers this pathway opens, level by level', ...p.careers.map(([level, list]) => `• ${level}: ${listOf(list, 8)}`));
    links.push({ title: `Pathway: ${p.name}`, url: p.page });
    const show = own.pathways.length ? 4 : 8; // beside a course pathway the list is kept short
    if (mine.length) {
      out.push('', `Courses on House for Learning suggested for this pathway (${mine.length})`, ...mine.slice(0, show).map((k, i) => `${i + 1}. ${P.courses[k].t}${P.courses[k].c ? ` (${P.courses[k].c})` : ''}`));
      if (mine.length > show) out.push(`…and ${mine.length - show} more on the pathway page.`);
      for (const k of mine.slice(0, show)) links.push({ title: P.courses[k].t, url: P.courses[k].u });
    } else out.push('', 'No course page on House for Learning is linked to this pathway yet. The pathway page lists its courses.');
    if (!own.pathways.length && part.out.length) { out.push('', ...part.out); links.push(...part.links); } // the sector of this site that the words name
    if (p.marketplace) links.push({ title: `Marketplace: ${shortSector(p.sector)}`, url: p.marketplace });
    if (p.workplace) links.push({ title: `Workplace floor: ${shortSector(p.sector)}`, url: p.workplace });
    out.push('', 'Where it leads', `• The pathway page, with its courses and roles: ${p.page}`);
    if (p.marketplace) out.push(`• Marketplace, what you can sell or deliver at your level: ${p.marketplace}`);
    if (p.workplace) out.push(`• Workplace floor, where the work is done: ${p.workplace}`);
    if (A) out.push('• Pathways by sector on House for Learning: every course pathway with its career ladder and its courses (linked below)');
    if (career.also.length) out.push('', `Also close to your words: ${career.also.map((i) => P.pathways[i].name).join('; ')}.`);
  } else {
    if (!own.pathways.length) { out.push(...part.out); links.push(...part.links); }
    out.push('', 'Every course pathway of House for Learning, with its career ladder and its courses, is on the page "Pathways by sector" (linked below).');
  }
  links.push({ title: 'All course and career pathways', url: P.all }, ...bySector);
  out.push('', PATHWAY_NOTE);
  return { output: out.join('\n'), links };
}

// ---------- loading ----------
// The folder of this file. Where a file is packed as CommonJS (the site's copy on Netlify packs the helper files so)
// import.meta is empty: the working folder stands in, and the data files that travel with the function are found from it.
const HERE = (() => { try { return path.dirname(fileURLToPath(import.meta.url)); } catch { return process.cwd(); } })();
const dataDirs = () => [path.join(process.cwd(), 'data'), path.resolve(HERE, '..', '..', 'data'), '/var/task/data'];
function readData(name) { for (const d of dataDirs()) { const j = readJsonFile(path.join(d, name)); if (j) return j; } return null; }
// The folder that holds site/ and data/, when this server has the site on its own disk (it does on the live server).
export function siteRoot() {
  for (const r of [process.cwd(), path.resolve(HERE, '..', '..')]) if (fs.existsSync(path.join(r, 'site', 'index.html')) && fs.existsSync(path.join(r, 'data'))) return r;
  return null;
}
export function buildKnowledge(root, pause) {
  const { rows, hidden } = buildIndex(path.join(root, 'site'), pause);
  return { index: rows, pathways: buildPathways(root, hidden), from: 'site' };
}
let K = null;
export function knowledge() {
  if (!K) { const index = readData('ajan-index.json'); K = { index: Array.isArray(index) ? index : [], pathways: readData('ajan-pathways.json'), from: 'file' }; }
  return K;
}
export function setKnowledge(k) { if (k && Array.isArray(k.index)) K = { index: k.index, pathways: k.pathways || (K && K.pathways) || null, from: k.from || 'site' }; return K; }
