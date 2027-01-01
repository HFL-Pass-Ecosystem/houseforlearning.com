// TEST ONLY end-to-end run of every course through the House for Learning learning core (netlify/functions/lms.mjs),
// against a local Postgres built from the repository's own supabase/*.sql. No real learners, no real email, no money,
// no blockchain transaction. Usage: node run-e2e.mjs <repo> <units.json> <courses.txt> <outdir>
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { start } from './mock-supabase.mjs';

const [repo, unitsFile, coursesFile, outDir] = process.argv.slice(2);
const units = JSON.parse(fs.readFileSync(unitsFile, 'utf8'));
const courses = fs.readFileSync(coursesFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const PORT = 54999;
const { srv, pool } = await start(PORT);
process.env.SUPABASE_URL = `http://127.0.0.1:${PORT}`;
process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
delete process.env.RESEND_API_KEY; delete process.env.NOTIFY_TO; // never email
const lms = (await import(pathToFileURL(path.join(repo, 'netlify/functions/lms.mjs')).href)).default;
const linksFn = (await import(pathToFileURL(path.join(repo, 'netlify/functions/credential-links.mjs')).href)).default;

const caller = (fn, api) => async (body, uid) => {
  const headers = { 'Content-Type': 'application/json' };
  if (uid) headers.cookie = 'hfl_session=' + Buffer.from(JSON.stringify({ a: 'test-' + uid })).toString('base64url');
  const r = await fn(new Request('http://localhost' + api, { method: 'POST', headers, body: JSON.stringify(body) }));
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  return { status: r.status, body: j };
};
const call = caller(lms, '/api/lms'), linkCall = caller(linksFn, '/api/credential-links');
// One fictional TEST facilitator approves the certificate links (S13-S15).
const facilitator = randomUUID();
await pool.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'e2e-facilitator@test.invalid', $2)", [facilitator, { full_name: 'TEST Facilitator' }]);
await pool.query("insert into public.members (id, full_name, email, role) values ($1,'TEST Facilitator','e2e-facilitator@test.invalid','facilitator') on conflict (id) do update set role = 'facilitator'", [facilitator]);
const LINK_STAGE = { marketplace: 'S13_marketplace_listing', workplace: 'S14_workplace_profile', hfl_pass: 'S15_hfl_pass_membership' };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const canon = (o) => JSON.stringify(o, Object.keys(o).sort());

// A page can be joined when the learning core finds at least one unit on it. A course-list page (LIST) is not a course.
const joinable = (c) => { const [k, t] = units[c] || ['NONE', null]; return k !== 'NONE' && k !== 'LIST' && t >= 1; };

const rows = [], creds = [];
let n = 0;
for (const c of courses) {
  n++;
  const key = c + '.html';
  const [kind, total, links] = units[c] || ['NONE', null];
  const r = { course: c, kind, units: total };
  const fails = [];
  const check = (name, cond, detail) => { r[name] = cond ? 'PASS' : 'FAIL'; if (!cond) fails.push(name + (detail ? ': ' + detail : '')); return cond; };
  try {
    if (kind === 'LIST') {
      // Nothing to enrol on here. L1: every course this list links to must exist in site/ and be joinable.
      // A link to another list page is allowed; a link to a missing page or to a page without units is not.
      const linked = (links || []).filter((l) => (units[l] || [])[0] !== 'LIST');
      const bad = linked.filter((l) => !joinable(l));
      check('L1_list_links_joinable', linked.length >= 1 && !bad.length, `${bad.length} linked course page(s) missing or without units: ${bad.slice(0, 5).join(' ')}`);
      r.units = linked.length;
      r.result = fails.length ? 'FAIL' : `PASS (list of ${linked.length} courses)`; r.fails = fails.join(' | '); rows.push(r); continue;
    }
    if (!check('S1_page_joinable', kind !== 'NONE' && total >= 1, 'no units on page')) { r.result = 'FAIL'; r.fails = fails.join(' | '); rows.push(r); continue; }
    // TEST learner (fictional, .invalid email that can never receive mail)
    const uid = randomUUID();
    await pool.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [uid, `e2e-learner-${n}@test.invalid`, { full_name: `TEST Learner ${String(n).padStart(4, '0')}` }]);
    await pool.query("insert into public.members (id, full_name, email) values ($1,$2,$3) on conflict (id) do nothing", [uid, `TEST Learner ${String(n).padStart(4, '0')}`, `e2e-learner-${n}@test.invalid`]);
    // TEST assessment, local database only: 5 placeholder questions with a random key. Real questions must be authored and reviewed.
    // E2E_USE_LOADED_CHECKS=1: use the real final check already loaded in the local database (loaded from a private file, never from Git).
    const loaded = process.env.E2E_USE_LOADED_CHECKS === '1' ? (await pool.query('select assessment, answer_key from public.lms_quiz_bank where course_key = $1 and active', [key])).rows[0] : null;
    let answerKey = Array.from({ length: 5 }, () => Math.floor(Math.random() * 4)).join('');
    let count = 5;
    if (loaded) { answerKey = loaded.answer_key; count = loaded.assessment.questions.length; } else {
      const assessment = { title: `TEST final check for ${c}`, questions: Array.from({ length: 5 }, (_, i) => ({ q: `TEST placeholder question ${i + 1} for ${c}`, o: ['A', 'B', 'C', 'D'] })) };
      await pool.query("insert into public.lms_quiz_bank (course_key, assessment, answer_key, version) values ($1,$2,$3,'TEST-v1') on conflict (course_key) do update set assessment = excluded.assessment, answer_key = excluded.answer_key, version = excluded.version", [key, assessment, answerKey]);
    }

    const en = await call({ action: 'enrol', course: key, title: c, total, method: 'bank', ref: 'E2E-TEST' }, uid);
    check('S2_enrol', en.status === 200 && en.body.enrolment && en.body.enrolment.total === total && en.body.enrolment.paid === 'test_paid', `${en.status} ${JSON.stringify(en.body).slice(0, 80)}`);
    const early = await call({ action: 'certificate', course: key }, uid);
    check('S3_no_certificate_before_finishing', early.status === 409, String(early.status));
    const as = await call({ action: 'assessment', course: key }, uid);
    const leaked = as.body && JSON.stringify(as.body).includes(answerKey) && answerKey.length > 4 && JSON.stringify(as.body.assessment).includes('"a"');
    check('S4_assessment_served_no_answers', as.status === 200 && as.body.assessment && as.body.assessment.questions.length === count && !leaked, String(as.status));
    const wrong = answerKey.split('').map((d) => (Number(d) + 1) % 4);
    const qw = await call({ action: 'quiz', course: key, answers: wrong, assessment_version: as.body && as.body.version }, uid);
    check('S5_wrong_answers_fail', qw.status === 200 && qw.body.passed === false, String(qw.status));
    const pr = await call({ action: 'progress', course: key, total, done: Array.from({ length: total }, (_, i) => i), last: total - 1 }, uid);
    check('S6_progress_all_units', pr.status === 200 && pr.body.enrolment.status === 'completed', `${pr.status}`);
    const early2 = await call({ action: 'certificate', course: key }, uid);
    check('S7_no_certificate_before_passing', early2.status === 409, String(early2.status));
    const qr = await call({ action: 'quiz', course: key, answers: answerKey.split('').map(Number), assessment_version: as.body && as.body.version }, uid);
    check('S8_pass_final_check', qr.status === 200 && qr.body.passed === true && qr.body.pct === 100, `${qr.status}`);
    const ce = await call({ action: 'certificate', course: key }, uid);
    const cert = ce.body && ce.body.certificate;
    check('S9_certificate_issued', ce.status === 200 && cert && /^HFL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cert.code), `${ce.status}`);
    const vf = await call({ action: 'verify', code: cert && cert.code });
    check('S10_public_verify', vf.status === 200 && vf.body.valid === true && vf.body.certificate.holder === cert.holder, `${vf.status}`);
    const st = await call({ action: 'state' }, uid);
    check('S11_learner_dashboard', st.status === 200 && st.body.certificates.some((x) => x.code === cert.code) && st.body.notifications.length >= 3, `${st.status}`);
    // Accreditation DRY RUN: a hash of the issued record, ready to anchor; nothing is sent to any chain.
    if (cert) {
      const record = { code: cert.code, course: key, title: cert.title, holder: cert.holder, pct: cert.pct, issuedAt: cert.issuedAt, issuer: cert.issuerDomain };
      const digest = sha(canon(record));
      creds.push({ digest, record, credential: {
        '@context': ['https://www.w3.org/ns/credentials/v2', 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json'],
        type: ['VerifiableCredential', 'OpenBadgeCredential'], issuer: { id: 'https://houseforlearning.com', name: cert.issuerName },
        validFrom: cert.issuedAt, credentialSubject: { type: ['AchievementSubject'], name: cert.holder, achievement: { id: `https://houseforlearning.com/${key}`, type: ['Achievement'], name: cert.title } },
        evidence: [{ id: `https://houseforlearning.com/certificate.html?code=${cert.code}`, type: ['Evidence'] }],
        _test: 'UNSIGNED TEST CREDENTIAL. Not anchored. Not valid for real use.' } });
      r.S12_accreditation_digest = digest ? 'PASS (dry run)' : 'FAIL';
      // S13-S15: the holder offers the certificate (consent ticked), a facilitator approves, and it shows publicly.
      for (const [target, stage] of Object.entries(LINK_STAGE)) {
        const lk = await linkCall({ action: 'link', code: cert.code, target, consent: true }, uid);
        const hiddenFirst = !(await linkCall({ action: 'links', code: cert.code })).body.links.some((l) => l.target === target);
        const q = lk.status === 200 && (await linkCall({ action: 'queue' }, facilitator)).body.queue.find((x) => x.code === cert.code && x.target === target);
        const rv = q ? await linkCall({ action: 'review', id: q.id, decision: 'approve' }, facilitator) : { status: 0 };
        const shown = (await linkCall({ action: 'links', code: cert.code })).body.links.some((l) => l.target === target);
        check(stage, lk.status === 200 && hiddenFirst && rv.status === 200 && shown, `${lk.status}/${rv.status}`);
      }
    }
  } catch (e) {
    fails.push('exception: ' + e.message);
  }
  r.result = fails.length ? 'FAIL' : 'PASS (S1-S15)';
  r.fails = fails.join(' | ');
  rows.push(r);
}

// Merkle root over all credential digests (what one anchoring transaction would carry).
let level = creds.map((c) => c.digest).sort();
const leaves = level.length;
while (level.length > 1) { const nx = []; for (let i = 0; i < level.length; i += 2) nx.push(sha(level[i] + (level[i + 1] || level[i]))); level = nx; }
fs.mkdirSync(outDir, { recursive: true });
const cols = ['course', 'kind', 'units', 'L1_list_links_joinable', 'S1_page_joinable', 'S2_enrol', 'S3_no_certificate_before_finishing', 'S4_assessment_served_no_answers', 'S5_wrong_answers_fail', 'S6_progress_all_units', 'S7_no_certificate_before_passing', 'S8_pass_final_check', 'S9_certificate_issued', 'S10_public_verify', 'S11_learner_dashboard', 'S12_accreditation_digest', 'S13_marketplace_listing', 'S14_workplace_profile', 'S15_hfl_pass_membership', 'result', 'fails'];
fs.writeFileSync(path.join(outDir, 'e2e-results.csv'), [cols.join(','), ...rows.map((r) => cols.map((k) => JSON.stringify(r[k] ?? '')).join(','))].join('\n'));
fs.writeFileSync(path.join(outDir, 'e2e-test-credentials.json'), JSON.stringify({ merkleRoot: level[0] || null, leaves, note: 'TEST ONLY. Dry-run accreditation batch: unsigned credentials and the Merkle root one anchoring transaction would carry. Nothing was sent to any blockchain.', credentials: creds.slice(0, 20) }, null, 2));
// Courses and course-list pages are counted apart: a list page never adds to the number of courses that passed.
const courseRows = rows.filter((r) => r.kind !== 'LIST'), listRows = rows.filter((r) => r.kind === 'LIST');
const tally = (set) => ({ pass: set.filter((r) => r.result.startsWith('PASS')).length, fail: set.filter((r) => r.result === 'FAIL').length });
const summary = { courses: courseRows.length, ...tally(courseRows), lists: listRows.length, listsPass: tally(listRows).pass, listsFail: tally(listRows).fail, merkleRoot: level[0] || null, leaves };
fs.writeFileSync(path.join(outDir, 'e2e-summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary));
console.log(rows.filter((r) => r.result === 'FAIL').slice(0, 10).map((r) => r.course + ' ' + r.fails).join('\n'));
await pool.end(); srv.close();
