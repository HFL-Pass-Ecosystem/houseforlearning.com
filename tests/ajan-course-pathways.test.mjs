// The course pathways of this site ("Pathways by sector": a ladder of roles and the courses that build each step), as the
// Ajan SNS desk uses them. Two rules are under test throughout:
//   - only what the site shows to the public is named: a course whose page is hidden or missing is left out, and nothing
//     is listed at all when the page "Pathways by sector" itself is not public;
//   - a course pathway is shown only on plain evidence. A wrong one misleads, so when the words do not clearly name one
//     the desk shows none and links the page where the visitor can pick a sector.
// Run: node --test tests/ajan-course-pathways.test.mjs      (works on the pathway list shipped in data/)
import test from 'node:test'; import assert from 'node:assert';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.env.AJAN_REFRESH = 'off';
import { knowledge, buildAtlas, buildIndex, matchAtlas, matchPathway, pathwayAnswer, hasPage, PATHWAY_NOTE } from '../netlify/functions/_ajan_know.mjs';
import { answer } from '../netlify/functions/_ajan_core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const K = knowledge(), P = K.pathways, A = P.atlas;
const ask = (q) => answer({ message: q }, K);
const found = (q) => matchAtlas(A, q).pathways.map((x) => A.pathways[x.pathway].name);
const sectorOf = (q) => { const r = matchAtlas(A, q); return r.sector ? r.sector.name : null; };

test('the shipped course pathways are the ones the public page shows, with public course pages only', () => {
  assert.equal(A.page, '/pathways-atlas.html'); assert.ok(hasPage(K.index, A.page)); // the page itself is public
  assert.ok(A.pathways.length >= 90); assert.ok(A.courses.length >= 2000);
  for (const c of A.courses) { assert.ok(hasPage(K.index, c.u), c.u); assert.ok(c.t && c.l >= 0 && c.l <= 3 && A.pathways[c.p]); } // every course page is in the library of public pages
  A.pathways.forEach((p, i) => {
    assert.match(p.code, /^P\d+$/); assert.match(p.sc, /^S\d+$/); assert.ok(p.name && p.sector && p.ladder.length >= 2);
    const mine = A.courses.filter((c) => c.p === i); assert.equal(mine.length, p.n); assert.ok(p.n >= 1);
    assert.deepEqual(mine.map((c) => c.l), mine.map((c) => c.l).sort((a, b) => a - b)); // Foundation first
  });
  const file = path.join(ROOT, 'site', 'assets', 'pathways', 'pathways-v2.json');
  if (fs.existsSync(file)) { // the list is the site's own: same pathways, same ladders, and no course that the site does not have
    const d = JSON.parse(fs.readFileSync(file, 'utf8')), byCode = new Map(d.pathways.map((p) => [p.code, p]));
    for (const p of A.pathways) { const s = byCode.get(p.code); assert.ok(s, p.code); assert.equal(p.name, s.name); assert.deepEqual(p.ladder, s.ladder); assert.ok(p.n <= s.courses.length); }
    const pages = new Set(d.pathways.flatMap((p) => p.courses.map((c) => '/' + c.page))); for (const c of A.courses) assert.ok(pages.has(c.u), c.u);
  }
});

const page = (title, extra = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${extra}</head><body><main><h1>${title}</h1><p>Words.</p></main></body></html>`;
const HIDDEN = '<meta name="robots" content="noindex">';
function tempSite(o = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ajan-atlas-')), put = (rel, text) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
  put('site/index.html', page('Home')); put('data/keep.txt', 'x');
  if (!o.noPage) put('site/pathways-atlas.html', page('Pathways by sector', o.hiddenPage ? HIDDEN : ''));
  put('site/c-open-1.html', page('Ward Care Basics')); put('site/c-open-2.html', page('Ward Care in Practice')); put('site/c-draft.html', page('Secret Ward Course', HIDDEN)); put('site/c-weld.html', page('Welding Basics', HIDDEN));
  const course = (title, level, pageName, hours = 10) => ({ code: 'X', title, level, hours, mode: 'phygital', outcomes: ['x'], source: { title: 's' }, page: pageName });
  if (!o.noData) put('site/assets/pathways/pathways-v2.json', o.badData ? '{not json' : JSON.stringify({ generated: '2026-01-01', sectors: [{ code: 'S07', name: 'Health' }], totals: {}, pathways: [
    { code: 'P37', sector_code: 'S07', sector: 'Health', name: 'Nursing', ladder: ['Student nurse', 'Staff nurse', 'Nurse manager'], trade: 'nurse', course_count: 6, hours: 60, courses: [
      course('Ward Care in Practice', 'Diploma', 'c-open-2.html', 30), course('Ward Care Basics', 'Foundation', 'c-open-1.html', 20), course('Secret Ward Course', 'Advanced', 'c-draft.html'),
      course('Ghost Course', 'Foundation', 'c-missing.html'), course('Outside', 'Foundation', '../index.html'), course('Elsewhere', 'Foundation', 'https://example.org/x.html'), course('', 'Foundation', 'c-open-1.html'), null] },
    { code: 'P58', sector_code: 'S10', sector: 'Industry', name: 'Welding', ladder: ['Welder', 'Welding supervisor'], trade: 'welder', course_count: 1, hours: 10, courses: [course('Welding Basics', 'Foundation', 'c-weld.html')] },
    { code: 'bad code', sector_code: 'nope', sector: 'Health', name: 'Care', ladder: ['Carer', 'Senior carer'], courses: [course('Ward Care Basics', 'Unknown level', 'c-open-1.html', -5)] },
    { name: 'No ladder', courses: [] }, null] }));
  return root;
}
const withSite = (o, run) => { const root = tempSite(o); try { return run(root); } finally { fs.rmSync(root, { recursive: true, force: true }); } };
const built = (root) => buildAtlas(root, buildIndex(path.join(root, 'site')).hidden); // as the builder does it: the hidden pages come from reading the site

test('the builder keeps a course only when its own page is public, and nothing when the page of the pathways is not', () => {
  withSite({}, (root) => {
    const a = built(root);
    assert.equal(a.page, '/pathways-atlas.html'); assert.deepEqual(a.pathways.map((p) => p.name), ['Nursing', 'Care']); // Welding has no public course page, so the pathway is left out
    assert.deepEqual(a.courses.filter((c) => c.p === 0).map((c) => [c.t, c.u, c.l]), [['Ward Care Basics', '/c-open-1.html', 0], ['Ward Care in Practice', '/c-open-2.html', 1]]); // Foundation first; the draft, the missing page and the addresses outside the site are gone
    assert.equal(a.pathways[0].n, 2); assert.equal(a.pathways[0].hours, 50); assert.equal(a.pathways[0].code, 'P37'); assert.equal(a.pathways[0].sc, 'S07');
    assert.equal(a.pathways[1].code, ''); assert.equal(a.pathways[1].sc, ''); assert.equal(a.pathways[1].hours, 0); assert.equal(a.courses.find((c) => c.p === 1).l, 0); // a code or a level that is not in the expected form is not passed on
    assert.ok(!/Secret|Ghost|Outside|Elsewhere|Welding|index\.html|example\.org/.test(JSON.stringify(a)));
    const out = pathwayAnswer({ all: 'https://x/', pathways: [{ code: 'C', name: 'Health services', sector: 'Health', levels: 'L1', careers: [['L1', ['Nurse']]], page: 'https://x/p' }], courses: [], atlas: a }, 'I want to become a nurse');
    assert.match(out.output, /^Course pathway on House for Learning: Nursing\nHealth · 2 courses · 50 learning hours\nCareer ladder: Student nurse, then Staff nurse, then Nurse manager\nCourses by level: Foundation 1, Diploma 1\nFirst courses:\n1\. Ward Care Basics \(Foundation\)\n2\. Ward Care in Practice \(Diploma\)\n\nPathway: Health services\n/);
    assert.deepEqual(out.links.slice(0, 3).map((l) => l.url), ['/pathways-atlas.html?sector=S07#P37', '/c-open-1.html', '/c-open-2.html']);
  });
  withSite({ hiddenPage: true }, (root) => assert.equal(built(root), null)); // the page is a draft: its pathways are not public yet
  withSite({ noPage: true }, (root) => assert.equal(built(root), null));
  withSite({ noData: true }, (root) => assert.equal(built(root), null));
  withSite({ badData: true }, (root) => assert.equal(built(root), null));
  withSite({}, (root) => { // whatever the site marks as hidden later is left out the next time the list is built
    const hidden = buildIndex(path.join(root, 'site')).hidden;
    assert.equal(buildAtlas(root, new Set([...hidden, '/pathways-atlas.html'])), null); assert.deepEqual(buildAtlas(root, new Set([...hidden, '/c-open-1.html'])).courses.map((c) => c.u), ['/c-open-2.html']);
    assert.equal(buildAtlas(path.join(root, 'nowhere')), null); });
});

// [what the visitor types, the course pathways it must bring, best first]
const RIGHT = [
  ['I want to become a nurse', ['Nursing']], ['nursing', ['Nursing']], ['staff nurse', ['Nursing']], ['How do I become a data analyst?', ['Data analysis']],
  ['how to become an electrician', ['Power and electrical engineering', 'Electrical wiring and installation']], ['how do I become a plumber', ['Plumbing and building water services']], ['plumbing course', ['Plumbing and building water services']],
  ['how to become a pharmacist', ['Pharmacy and medicines']], ['courses for accounting', ['Accounting and finance']], ['cost accountant', ['Accounting and finance']],
  ['I want to be a chef', ['Hospitality and food service', 'Culinary arts']], ['I want to become a coach', ['Coaching and conditioning', 'Team sports coaching']],
  ['I want to become a teacher', ['School teaching', 'Language and literacy teaching', 'Physical education teaching']], ['teaching jobs', ['School teaching', 'Language and literacy teaching', 'Physical education teaching']],
  ['primary school teacher', ['School teaching']], ['PE teacher', ['Physical education teaching']], // the other words of the request decide between pathways with the same evidence
  ['solar installer', ['Renewable energy']], ['telecom installer', ['Telecom and radio']], ['installer', ['Renewable energy', 'Telecom and radio']],
  ['I want to become a programmer', ['Software development']], ['I want to be a software developer', ['Software development']], ['curriculum developer', ['Mathematics and STEM tutoring']], // a role of its own, not a "developer" of software
  ['What does a site supervisor do and how do I get there?', ['Skilled trades and construction']], ['project manager career', ['Project planning and control']], ['I want to become a civil engineer', ['Civil and structural engineering']],
  ['quantity surveyor', ['Cost estimating and quantity surveying']], ['network engineer', ['Network engineering']], ['How can I move from cashier to store manager?', ['Retail and store management']],
  ['what should I study to work in a hotel', ['Hotel operations']], ['hotel management career', ['Hotel operations']], ['marketing manager', ['Marketing and sales']], ['sales jobs', ['Marketing and sales']],
  ['water treatment operator', ['Water treatment operations']], ['public health', ['Public health and hygiene']], ['I want to start a small business', ['Starting and running a small business']], ['PCB assembly', ['Electronics manufacturing and PCB assembly']],
  ['renewable energy', ['Renewable energy']], ['early childhood education', ['Early childhood education']], ['nursing assistant', ['Care assistance', 'Nursing']], ['nurse or data analyst', ['Data analysis', 'Nursing']],
  ['plant manager', ['Mechanical and plant engineering']], ['general manager', ['General management', 'Hotel operations']], ['care assistant', ['Care assistance']], ['safety officer', ['Quality, health and safety']],
];
// No course pathway is named for these: the words do not clearly name one, and a wrong one would mislead.
const NONE = ['I want to work as a truck driver', 'driver jobs', 'security guard jobs', 'I want a job to support my family', 'how much does a course cost', 'privacy policy', 'manager', 'I want to be an engineer', 'technician', 'analyst',
  'lab technician', 'plant operator', 'process engineer', 'public sector jobs', 'building jobs', 'health jobs', 'supply jobs', 'planning jobs', 'support jobs', 'what should I study after school', 'how do I take the test', 'which course has the best content',
  'contract jobs', 'lead generation course', 'I lost my job and need help', 'what is the role of AI in healthcare', 'machine learning', 'hello', 'jobs', 'courses', 'What is HFL Pass?', 'a communication course', 'science jobs', ''];
const SECTORS = [['careers in space', 'Outer space projects'], ['careers in healthcare', 'Technology for life sciences and healthcare'], ['energy jobs', 'Energy (including oil and gas)'], ['water jobs', 'Water enterprises and development'],
  ['jobs in tourism', 'Tourism and hospitality'], ['semiconductor jobs', 'Semiconductors and electronics'], ['project management course', 'Project management and contracting'], ['sports management', 'Sport enterprises and development'],
  ['data engineer', 'Sustainability (rural technology, data and cloud)'], ['space engineer', 'Outer space projects'], ['education', 'Education and development']];

test('a course pathway is named only on plain evidence', () => {
  const wrong = [];
  for (const [q, want] of RIGHT) { const got = found(q); if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`"${q}": wanted ${want.join(' + ')}, got ${got.join(' + ') || 'none'}`); }
  for (const q of NONE) { const got = found(q); if (got.length) wrong.push(`"${q}": wanted none, got ${got.join(' + ')}`); }
  assert.deepEqual(wrong, []);
});

test('a broad word that names one sector gives the sector, and only when no pathway fits', () => {
  for (const [q, want] of SECTORS) { assert.equal(sectorOf(q), want, q); assert.deepEqual(found(q), [], q); }
  for (const q of ['I want to become a nurse', 'hospitality', 'cloud jobs', 'truck driver', 'management', 'engineering jobs', 'a communication course', 'small jobs']) assert.equal(sectorOf(q), null, q);
  const r = matchAtlas(A, 'careers in space'); assert.ok(r.sector.pathways.length >= 2); assert.ok(r.sector.pathways.every((i) => A.pathways[i].sector === 'Outer space projects')); assert.match(r.sector.code, /^S\d+$/);
});

test('the matcher says what the match rests on, and is safe on anything it is given', () => {
  const r = matchAtlas(A, 'staff nurse'); assert.equal(r.strict, true); assert.equal(r.bare, true); assert.deepEqual(r.pathways[0].why.map((w) => w.title).sort(), ['Staff nurse', 'Student nurse']);
  assert.equal(matchAtlas(A, 'I want to become a nurse and also ask about refunds, fees and my account').bare, false);
  assert.equal(matchAtlas(A, 'courses for marketing').strict, false); // a word of the name alone is not a role, a trade or a course
  const c = A.courses[0], byCourse = matchAtlas(A, c.t); assert.equal(byCourse.pathways[0].pathway, c.p); assert.equal(A.courses[byCourse.pathways[0].course].p, c.p); assert.equal(byCourse.strict, true); // a course named in full leads to its own pathway
  for (const bad of [null, undefined, {}, { pathways: [] }, { pathways: [{}], courses: 'x' }]) assert.deepEqual(matchAtlas(bad, 'nurse'), { pathways: [], sector: null, strict: false, bare: false });
  for (const text of [null, undefined, 42, {}, '\u0000\uffff', '   ', '???']) assert.deepEqual(matchAtlas(A, text).pathways, []);
  const t = performance.now(); for (const p of ['nurse teacher chef coach ', 'staff nurse project manager ', 'r&d engineer ', 'a b c d e ', 'wind energy basics ']) matchAtlas(A, p.repeat(20000)); assert.ok(performance.now() - t < 2000);
});

test('the answer puts the course pathway of this site first, then the career pathway it connects to', () => {
  const a = ask('I want to become a nurse'); assert.equal(a.studio, 'Pathway Studio'); assert.equal(a.desk, 'Career Desk');
  assert.match(a.output, /^Course pathway on House for Learning: Nursing\nTechnology for life sciences and healthcare · \d+ courses · \d+ learning hours\nCareer ladder: Student nurse, then Staff nurse, then Nurse manager\nCourses by level: Foundation \d+, Diploma \d+(?:, Advanced \d+)?(?:, Professional \d+)?\nFirst courses:\n1\. .+ \(Foundation\)\n2\. /);
  assert.match(a.output, /\n\nPathway: Healthcare services\n/); assert.match(a.output, /\nWhere it leads\n/); assert.match(a.output, /\n• Pathways by sector on House for Learning: every course pathway with its career ladder and its courses \(linked below\)\n/); assert.ok(a.output.endsWith(PATHWAY_NOTE));
  assert.ok(a.output.indexOf('Course pathway on House for Learning') < a.output.indexOf('\nPathway: Healthcare services'));
  assert.equal(a.links[0].url, '/pathways-atlas.html?sector=S07#P37'); assert.match(a.links[0].title, /^Course pathway: Nursing \(its ladder and \d+ courses\)$/); // the sector is in the link: the page lists only its first 60 pathways when no sector is chosen
  assert.deepEqual(a.links.slice(-2).map((l) => l.url), ['https://hfl-phygital-markets.com/pathways.html', '/pathways-atlas.html']);
  const n = a.links.filter((l) => /^\/learn-|^\/pathway-course-/.test(l.url)).length; assert.ok(n >= 3 && n <= 7); assert.ok(a.links.length <= 14);

  const two = ask('I want to be a chef'); assert.match(two.output, /^Course pathway on House for Learning: Hospitality and food service\n/);
  assert.match(two.output, /\n\nOther course pathways close to your words\n• Culinary arts: Commis chef, then Chef de partie, then Executive chef \(\d+ courses\)\n/); assert.ok(two.links.some((l) => l.title === 'Course pathway: Culinary arts' && /^\/pathways-atlas\.html\?sector=S\d+#P\d+$/.test(l.url)));

  const named = pathwayAnswer(P, `where does the course ${A.courses[5].t} lead`), first = A.pathways[A.courses[5].p];
  assert.ok(named.output.startsWith(`Course: ${A.courses[5].t} (`)); assert.match(named.output, /\nThis course is a step of the course pathway below\.\n\nCourse pathway on House for Learning: /); assert.ok(named.output.includes(`Course pathway on House for Learning: ${first.name}\n`));
  assert.match(named.output, /\nThe course you named, then the first courses:\n1\. /); assert.equal(named.links[1].url, A.courses[5].u);
});

test('a career the pathway list is not sure about still gets its course pathway, without a guessed career pathway beside it', () => {
  assert.equal(matchPathway(P, 'I want to become a coach').sure, false); // the reason for this test: the career list only guesses here
  const a = ask('I want to become a coach'); assert.equal(a.studio, 'Pathway Studio'); assert.equal(a.desk, 'Career Desk');
  assert.match(a.output, /^Course pathway on House for Learning: Coaching and conditioning\n/); assert.ok(!/\nPathway: /.test(a.output)); assert.ok(!/Where it leads|Careers this pathway opens/.test(a.output));
  assert.match(a.output, /\n\nEvery course pathway of House for Learning, with its career ladder and its courses, is on the page "Pathways by sector" \(linked below\)\.\n\n/); assert.ok(a.output.endsWith(PATHWAY_NOTE));
  assert.deepEqual(a.links.slice(-2).map((l) => l.url), ['https://hfl-phygital-markets.com/pathways.html', '/pathways-atlas.html']);
});

test('with no course pathway to name, the answer keeps the career pathway and links the page of all course pathways', () => {
  const a = ask('I want to work as a truck driver'); assert.equal(a.studio, 'Pathway Studio'); assert.match(a.output, /^Pathway: Transport and mobility\n/); assert.ok(!/Course pathway on House for Learning|Sector on House for Learning/.test(a.output));
  assert.equal(a.links[a.links.length - 1].url, '/pathways-atlas.html'); assert.equal(a.links[a.links.length - 1].title, 'Pathways by sector on House for Learning');
  const s = ask('careers in space'); assert.match(s.output, /^Pathway: Space and satellites\n/);
  assert.match(s.output, /\n\nSector on House for Learning: Outer space projects\nIts \d+ course pathways, each with a career ladder and its courses: Space science; .+\.\n\nWhere it leads\n/); assert.ok(s.links.some((l) => l.url === '/pathways-atlas.html?sector=S03' && /^Sector: Outer space projects \(\d+ course pathways\)$/.test(l.title)));
  const none = pathwayAnswer(P, 'pathway for zzzz'); assert.match(none.output, /^I could not match your words to one pathway yet\./); assert.deepEqual(none.links.map((l) => l.url), ['https://hfl-phygital-markets.com/pathways.html', '/pathways-atlas.html']);
  // a server whose pathway list has no course pathways answers as before
  const old = { ...P, atlas: null }, b = pathwayAnswer(old, 'I want to become a nurse'); assert.match(b.output, /^Pathway: Healthcare services\n/); assert.ok(!/Pathways by sector|Course pathway on/.test(b.output)); assert.ok(b.links.every((l) => !l.url.startsWith('/pathways-atlas')));
  assert.deepEqual(pathwayAnswer({ ...P, atlas: { page: '/pathways-atlas.html', pathways: 'broken', courses: [] } }, 'I want to become a nurse').links.filter((l) => l.url.startsWith('/pathways-atlas')), []);
});

test('every page a pathway answer links on this site is a public page of the library', () => {
  const asked = [...RIGHT.map((x) => x[0]), ...SECTORS.map((x) => x[0]), 'I want to work as a truck driver', 'jobs in solar', 'pathway for zzzz'];
  let links = 0;
  for (const q of asked) for (const l of pathwayAnswer(P, q).links) {
    if (!l.url.startsWith('/')) { assert.ok(l.url.startsWith('https://hfl-phygital-markets.com/'), l.url); continue; }
    const bare = l.url.replace(/[?#].*$/, ''); assert.ok(hasPage(K.index, bare), `${q}: ${l.url}`); links++;
    if (bare === '/pathways-atlas.html' && l.url !== bare) assert.match(l.url, /^\/pathways-atlas\.html\?sector=S\d+(?:#P\d+)?$/); // a card is opened through its sector
  }
  assert.ok(links > 100);
});

test('only a career question is sent to the Pathway Studio on the word of a course pathway', () => {
  for (const q of ['I want to become a coach', 'how do I become a trainer', 'jobs for a tailor']) assert.equal(ask(q).studio, 'Pathway Studio', q);
  for (const q of ['IT support', 'I need IT support for my laptop', 'how do I take the test', 'what is your role?', 'privacy policy', 'How do I reset my password?']) assert.notEqual(ask(q).studio, 'Pathway Studio', q);
  assert.equal(ask('write a cover letter for a nurse job').studio === 'Pathway Studio', false); // another studio was asked for by name
});
