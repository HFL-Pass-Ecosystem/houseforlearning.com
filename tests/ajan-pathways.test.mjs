// What the Ajan SNS desk knows: the library of public pages and the course-to-career pathways.
// The rule under test throughout: only pages the site itself shows to the public may be named by the desk.
import test from 'node:test'; import assert from 'node:assert';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.env.AJAN_REFRESH = 'off';
import { pageFacts, buildIndex, buildPathways, buildKnowledge, matchPathway, pathwayAnswer, searchIndex, PATHWAY_NOTE, knowledge, norm, terms } from '../netlify/functions/_ajan_know.mjs';
import { answer } from '../netlify/functions/_ajan_core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = (title, about, body, extra = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><meta name="description" content="${about}">${extra}</head><body><header>Menu</header><main><h1>${title}</h1><p>${body}</p></main></body></html>`;
function tempSite() { // a small site of its own: public pages, drafts, a page that only sends the visitor on, and folders that hold no pages
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ajan-site-')), put = (rel, text) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
  put('site/index.html', page('Home', 'Welcome to the school', 'Courses for work and life.'));
  put('site/welding.html', page('Welding basics &amp; safety', 'Learn to weld safely', 'Welding welding torch torch steel joints safety.'));
  put('site/nursing.html', page('Nursing care', 'Care of patients', 'Nursing patients wards care hygiene.'));
  put('site/draft.html', page('Secret draft about welding', 'Not ready', 'Welding plans that are not public yet.', '<meta name="robots" content="noindex,nofollow">'));
  put('site/draft2.html', page('Second draft', 'Not ready', 'Welding again.', '<META NAME=ROBOTS CONTENT=NOINDEX>'));
  put('site/draft3.html', page('Third draft', 'Not ready', 'Welding again.', `<style>${'a{}'.repeat(20000)}</style><meta content="none" name='googlebot'>`));
  put('site/moved.html', page('Moved', '', 'Old welding page.', '<meta http-equiv="refresh" content="0; url=/welding.html">'));
  put('site/404.html', page('Page not found', '', 'Nothing here about welding.'));
  put('site/studio/index.html', page('Studio', 'Tools to make things', 'Draw and edit.'));
  put('site/studio/draw.html', page('Draw', 'Drawing tool', 'Lines and shapes.'));
  put('site/assets/widget.html', page('Widget part', '', 'welding'));
  put('site/_parts/menu.html', page('Menu part', '', 'welding'));
  put('site/.hidden/x.html', page('Hidden', '', 'welding'));
  put('site/pathway-course-welding.html', page('Welding for Fabrication: Foundation course', 'A first course in welding', 'Arc welding in the workshop.'));
  put('site/pathway-course-draft.html', page('Robot Welding: Advanced course', 'Not ready', 'Robots.', '<meta name="robots" content="noindex">'));
  const pw = { code: 'PT-MFG', name: 'Manufacturing and factories', sector: 'Manufacturing (factories)', match: 'keyword' };
  put('site/assets/levels/catalogue.json', JSON.stringify({ courses: [
    { title: 'Welding for Fabrication: Foundation course', page: 'pathway-course-welding.html', collection: 'Trades', pathway: pw },
    { title: 'Robot Welding: Advanced course', page: 'pathway-course-draft.html', collection: 'Trades', pathway: pw },
    { title: 'Ghost course with no page', page: 'pathway-course-missing.html', collection: 'Trades', pathway: pw },
    { title: 'Ward Care: Foundation course', page: 'nursing.html', collection: 'Health', pathway: { code: 'PT-HEALTH' } },
    { title: 'No pathway at all', page: 'welding.html' }] }));
  put('data/levels/pathways_snapshot.json', JSON.stringify({ slugs: { 'Manufacturing (factories)': 'manufacturing', 'Healthcare and family wellness': 'healthcare' }, pathways: [
    { code: 'PT-MFG', name: 'Manufacturing and factories', sector: 'Manufacturing (factories)', site: 'hfl', levels: 'L1 to L7', careers_by_level: { 'L1-L2 Doer': ['Welder', 'Machine operator'], 'L4 Specialist': ['R&D engineer', 'Production engineer'] } },
    { code: 'PT-HEALTH', name: 'Healthcare services', sector: 'Healthcare and family wellness', site: 'ahfl', levels: 'L1 to L7', careers_by_level: { 'L3 Process owner': ['Nurse'], 'L4 Specialist': ['Pharmacist'], empty: [] } }] }));
  return root;
}

test('a page says for itself whether it is public', () => {
  const f = (extra) => pageFacts(page('T', 'A', 'B', extra));
  assert.equal(f('').hidden, false); assert.equal(f('<meta name="robots" content="index, follow">').hidden, false); assert.equal(f('<meta name="description" content="we have none of those noindex pages">').hidden, false);
  for (const tag of ['<meta name="robots" content="noindex">', '<meta content="NOINDEX" name="ROBOTS">', '<meta name=robots content=noindex>', '<META NAME = "googlebot" CONTENT = "none">', `<style>${'x'.repeat(50000)}</style><meta name="robots" content="noindex">`]) assert.equal(f(tag).hidden, true, tag);
  assert.equal(f('<meta http-equiv="refresh" content="0;url=/x">').moved, true);
  const g = pageFacts(page('Fees &amp; dates', 'When &quot;to&quot; pay', 'B')); assert.equal(g.title, 'Fees & dates'); assert.equal(g.about, 'When "to" pay'); });

test('the library holds public pages only', () => {
  const root = tempSite();
  try {
    const { rows, hidden } = buildIndex(path.join(root, 'site')), urls = rows.map((r) => r.u);
    assert.deepEqual(urls, ['/', '/nursing.html', '/pathway-course-welding.html', '/studio/', '/studio/draw.html', '/welding.html']); // a folder's own page is listed by the folder's address
    for (const h of ['/draft.html', '/draft2.html', '/draft3.html', '/moved.html', '/404.html', '/pathway-course-draft.html']) assert.ok(hidden.has(h), h);
    const w = rows.find((r) => r.u === '/welding.html'); assert.equal(w.t, 'Welding basics & safety'); assert.equal(w.d, 'Learn to weld safely'); assert.match(w.k, /welding/); assert.ok(!/menu/.test(w.k)); // key words come from the main part of the page
    const found = searchIndex(rows, 'welding'); assert.ok(found.length >= 2); assert.ok(found.every((x) => !/draft|moved|404|assets|_parts|hidden/.test(x.url)));
    assert.equal(searchIndex(rows, 'secret draft').length, 0);
  } finally { fs.rmSync(root, { recursive: true, force: true }); } });

test('pathways list a course only when its page exists and is public', () => {
  const root = tempSite();
  try {
    const K = buildKnowledge(root), P = K.pathways;
    assert.equal(P.pathways.length, 2); assert.deepEqual(P.courses.map((c) => c.t), ['Welding for Fabrication: Foundation course', 'Ward Care: Foundation course']);
    assert.equal(P.pathways[0].page, 'https://hfl-phygital-markets.com/pathways-hfl.html#PT-MFG'); assert.equal(P.pathways[0].marketplace, 'https://hfl-phygital-markets.com/d-manufacturing-marketplace.html'); assert.equal(P.pathways[1].workplace, 'https://hfl-phygital-markets.com/d-healthcare-workplace.html');
    assert.deepEqual(P.pathways[1].careers, [['L3 Process owner', ['Nurse']], ['L4 Specialist', ['Pharmacist']]]); // a level with no careers is left out
    const a = pathwayAnswer(P, 'I want to become a welder');
    assert.match(a.output, /^Pathway: Manufacturing and factories\nL1 to L7 · opens onto Manufacturing\n\nYour words matched: Welder \(a role at L1-L2 Doer\)/); assert.match(a.output, /1\. Welding for Fabrication: Foundation course \(Trades\)/);
    assert.ok(!/Robot Welding|Ghost course/.test(JSON.stringify(a))); assert.ok(a.output.endsWith(PATHWAY_NOTE));
    assert.deepEqual(a.links.map((l) => l.url), ['https://hfl-phygital-markets.com/pathways-hfl.html#PT-MFG', '/pathway-course-welding.html', 'https://hfl-phygital-markets.com/d-manufacturing-marketplace.html', 'https://hfl-phygital-markets.com/d-manufacturing-workplace.html', 'https://hfl-phygital-markets.com/pathways.html']);
    const b = pathwayAnswer(P, 'where does the Ward Care foundation course lead'); assert.match(b.output, /^Course: Ward Care: Foundation course \(Health\)\nThis course is suggested for the pathway below\.\n\nPathway: Healthcare services/);
    assert.equal(matchPathway(P, 'engineer'), null); assert.equal(matchPathway(P, 'R&D engineer').pathway, 0); // a career of several words is matched as a whole, not by one common word
    assert.equal(matchPathway(P, 'hello there'), null); assert.equal(matchPathway(P, ''), null); assert.equal(matchPathway(P, 'course career job role work'), null);
    assert.match(pathwayAnswer(P, 'zzz').output, /I could not match your words to one pathway yet/); assert.match(pathwayAnswer(null, 'nurse').output, /not loaded/);
    assert.equal(buildPathways(path.join(root, 'nowhere')), null);
  } finally { fs.rmSync(root, { recursive: true, force: true }); } });

test('words in every script are kept whole', () => {
  assert.equal(norm('Fees: ₹500, नर्स & தமிழ்!').trim().replace(/\s+/g, ' '), 'fees 500 नर्स தமிழ்'); assert.deepEqual(terms('The nurses and the engineers'), ['nurse', 'engineer']); });

// ---------- the files this repository ships with ----------
const K = knowledge();
test('the shipped library and pathway list are loaded from the files in data/', () => {
  assert.equal(K.from, 'file'); assert.ok(K.index.length > 3000); assert.equal(K.pathways.pathways.length, 54); assert.ok(K.pathways.courses.length > 300);
  assert.ok(K.index.every((r) => typeof r.t === 'string' && r.t && typeof r.u === 'string' && r.u.startsWith('/') && !r.u.includes('//'))); });
test('every page the shipped library names is on the site today and is not marked as a draft', () => {
  const stale = [];
  for (const r of K.index) { const rel = r.u.endsWith('/') ? r.u + 'index.html' : r.u; let html = null; try { html = fs.readFileSync(path.join(ROOT, 'site', rel), 'utf8'); } catch { /* gone */ } if (html === null || pageFacts(html).hidden || pageFacts(html).moved) stale.push(r.u); }
  assert.deepEqual(stale, [], 'run: node tools/build_ajan_index.mjs');
  const listed = new Set(K.index.map((r) => r.u)); assert.deepEqual(K.pathways.courses.filter((c) => !listed.has(c.u)).map((c) => c.u), [], 'run: node tools/build_ajan_index.mjs');
  assert.ok(!K.index.some((r) => r.u.startsWith('/ajan-sns/'))); }); // the desk's own pages are drafts until the founder certifies them
test('the shipped files are what the builder makes from the site today', () => {
  const fresh = buildKnowledge(ROOT); assert.equal(fresh.index.length, K.index.length); assert.deepEqual(fresh.index.map((r) => r.u), K.index.map((r) => r.u)); assert.deepEqual(fresh.pathways, K.pathways); });
test('every address the pathway list can show is one of our own', () => {
  const P = K.pathways, ok = (u) => /^https:\/\/hfl-phygital-markets\.com\/[A-Za-z0-9._#/-]+$/.test(u);
  assert.ok(ok(P.all)); for (const p of P.pathways) { assert.ok(ok(p.page), p.page); assert.ok(!p.marketplace || ok(p.marketplace)); assert.ok(!p.workplace || ok(p.workplace)); assert.ok(p.careers.length > 0, p.code); }
  for (const c of P.courses) { assert.match(c.u, /^\/[a-z0-9-]+\.html$/); assert.ok(c.p >= 0 && c.p < P.pathways.length); } });
test('plain questions reach the right pathway', () => {
  const name = (q) => { const m = matchPathway(K.pathways, q); return m ? K.pathways.pathways[m.pathway].name : null; };
  assert.equal(name('I want to become a data engineer'), 'Data, AI and analytics'); assert.equal(name('which course should I study to become a nurse'), 'Healthcare services');
  assert.equal(name('how do I become a lawyer'), 'Legal, compliance and governance'); assert.equal(name('chartered accountant audit tax'), 'Accounting, audit and tax'); assert.equal(name('yoga teacher'), 'Sport, fitness and wellbeing');
  assert.equal(name('manager'), null); assert.equal(name('hello there'), null);
  const c = K.pathways.courses[0], m = matchPathway(K.pathways, c.t); assert.equal(K.pathways.courses[m.course].t, c.t); assert.equal(m.pathway, c.p); }); // a course named in full leads to its own pathway
test('the desk answers a career question with the Pathway Studio, and a long hostile one quickly', () => {
  const a = answer({ message: 'Which courses lead to a career as a nurse?' }, K); assert.equal(a.studio, 'Pathway Studio'); assert.match(a.output, /(?:^|\n)Pathway: Healthcare services\n/); assert.ok(a.links.length >= 3); assert.ok(a.output.endsWith(PATHWAY_NOTE));
  assert.ok(a.links.every((l) => l.url.startsWith('/') || l.url.startsWith('https://hfl-phygital-markets.com/')));
  const t = performance.now(); for (const p of ['career ', 'nurse engineer ', 'r&d ', 'a b c d e ']) { pathwayAnswer(K.pathways, p.repeat(20000)); answer({ message: p.repeat(2000) }, K); } assert.ok(performance.now() - t < 2000); });
test('the note under a pathway answer is the note of the public pathway pages, word for word', () => {
  // Copied from https://hfl-phygital-markets.com/pathways.html (read on 1 January 2027). Wording from pages that are still drafts
  // ("on quote", "not yet checked", "being checked") must not come back without the founder's yes.
  assert.equal(PATHWAY_NOTE, 'A level never replaces a licence the law requires. Pathways are routes, not vacancies or promises of a job. Prices are shown only where an offer has one.');
  const a = answer({ message: 'I want to become a nurse' }, K);
  assert.ok(a.reply.endsWith(PATHWAY_NOTE)); assert.ok(!/on quote|not yet checked|being checked|not a credential|list price/i.test(a.reply)); });
