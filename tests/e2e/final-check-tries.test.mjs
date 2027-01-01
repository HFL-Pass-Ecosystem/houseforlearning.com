// TEST ONLY. Final-check tries (netlify/functions/lms.mjs): what a member is told after a try, how many tries count in
// 24 hours, and practice marking. Runs against the local Postgres described in README.md (port 5499, database e2e, all
// supabase/*.sql applied). Fictional @test.invalid learners and placeholder final checks, in the local database only.
// No email, no money, nothing sent. Run: cd tests/e2e && node --test final-check-tries.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { start } from './mock-supabase.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 54997;
const { srv, pool } = await start(PORT);
process.env.SUPABASE_URL = `http://127.0.0.1:${PORT}`;
process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
delete process.env.RESEND_API_KEY; delete process.env.NOTIFY_TO;
const lms = (await import(pathToFileURL(path.join(repo, 'netlify/functions/lms.mjs')).href)).default;

// Any call other than the local mock database fails the test. `breakNext` makes one chosen database call fail, once.
// `holds` lets a test take over one chosen database call, once each, to hold it back while another try runs.
const realFetch = globalThis.fetch;
const outbound = [];
let breakNext = null;
const holds = [];
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith(process.env.SUPABASE_URL)) { outbound.push(String(url)); return Promise.reject(new Error('outbound blocked in test')); }
  if (breakNext && breakNext(String(url), init || {})) { breakNext = null; return new Response('{"message":"test: database call failed"}', { status: 500 }); }
  const h = holds.findIndex((x) => x.match(String(url), init || {}));
  if (h >= 0) return holds.splice(h, 1)[0].run(url, init);
  return realFetch(url, init);
};
const attempts = (method) => (url, init) => init.method === method && url.includes('/rest/v1/lms_attempts');
const signal = () => { let go; const done = new Promise((ok) => { go = ok; }); return { done, go }; };
// Saves a try's row in a database transaction that stays open, so no other request can see the row until `let.go()`.
function unseenSave(client, saved, letGo) {
  return async (url, init) => {
    const b = JSON.parse(init.body); delete b.integrity;
    const cols = Object.keys(b);
    await client.query('begin');
    const r = await client.query(`insert into public.lms_attempts (${cols.map((x) => `"${x}"`).join(',')}) values (${cols.map((_, i) => '$' + (i + 1)).join(',')}) returning *`,
      cols.map((k) => (typeof b[k] === 'object' && b[k] !== null ? JSON.stringify(b[k]) : b[k])));
    saved.go(r.rows[0]);
    await letGo.done;
    await client.query('commit');
    return new Response(JSON.stringify(r.rows), { status: 201, headers: { 'Content-Type': 'application/json' } });
  };
}
test.after(async () => { globalThis.fetch = realFetch; await pool.end(); srv.close(); });

const L = async (body, uid) => {
  const headers = { 'Content-Type': 'application/json' };
  if (uid) headers.cookie = 'hfl_session=' + Buffer.from(JSON.stringify({ a: 'test-' + uid })).toString('base64url');
  const r = await lms(new Request('http://localhost/api/lms', { method: 'POST', headers, body: JSON.stringify(body) }));
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  return { status: r.status, body: j };
};

// The owner's two settings. undefined means "not set", which is how the live site starts.
function rule(feedback, perDay) {
  if (feedback === undefined) delete process.env.LMS_CHECK_FEEDBACK; else process.env.LMS_CHECK_FEEDBACK = feedback;
  if (perDay === undefined) delete process.env.LMS_CHECK_TRIES_PER_DAY; else process.env.LMS_CHECK_TRIES_PER_DAY = String(perDay);
}

const tag = randomUUID().slice(0, 8);
const KEY = '0123012301', V1 = 'TEST-v1';       // ten questions, four options each, placeholder answers for this test only
const DAY = 24 * 60 * 60 * 1000;
// An answer sheet with exactly n right answers.
const sheet = (n) => KEY.split('').map((k, i) => (i < n ? Number(k) : (Number(k) + 1) % 4));
const all = (option) => KEY.split('').map(() => option);
let seq = 0;

async function course() {
  const key = `tries-${tag}-${++seq}.html`;
  await pool.query('insert into public.lms_quiz_bank (course_key, assessment, answer_key, version) values ($1,$2,$3,$4)',
    [key, { title: 'TEST final check', questions: KEY.split('').map((_, i) => ({ q: `TEST question ${i + 1}`, o: ['A', 'B', 'C', 'D'] })) }, KEY, V1]);
  return key;
}
async function learner(key) {
  const id = randomUUID(), email = `tries-${tag}-${++seq}@test.invalid`;
  await pool.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [id, email, { full_name: 'TEST Learner' }]);
  await pool.query("insert into public.members (id, full_name, email, role) values ($1,$2,$3,'learner') on conflict (id) do update set full_name = excluded.full_name", [id, 'TEST Learner', email]);
  assert.equal((await L({ action: 'enrol', course: key, title: 'TEST course', total: 2, method: 'bank', ref: 'TRIES-TEST' }, id)).status, 200);
  assert.equal((await L({ action: 'progress', course: key, total: 2, done: [0, 1], last: 1 }, id)).status, 200);
  return id;
}
const sit = (uid, key, answers, version = V1) => L({ action: 'quiz', course: key, answers, assessment_version: version }, uid);
const tries = async (uid, key) => (await pool.query('select id, score, pct, passed, created_at from public.lms_attempts where user_id = $1 and course_key = $2 order by created_at, id', [uid, key])).rows;
const mine = async (uid, key) => { const s = await L({ action: 'state' }, uid); assert.equal(s.status, 200); return { state: s.body, en: s.body.enrolments.find((e) => e.course === key) }; };
const keys = (o) => Object.keys(o).sort();
const near = (iso, ms) => Math.abs(Date.parse(iso) - ms) < 2000;

test('by default a try that is not passed says only "not passed yet"', async () => {
  rule();
  const c = await course(), u = await learner(c);
  const r = await sit(u, c, sheet(6));
  assert.equal(r.status, 200);
  assert.deepEqual(keys(r.body), ['max', 'pass', 'passed', 'triesLeft', 'triesPerDay']);
  assert.deepEqual(r.body, { passed: false, pass: 70, max: 10, triesPerDay: 3, triesLeft: 2 });
  // The true score stays on the member's record for staff, and is not sent to the member.
  const rows = await tries(u, c);
  assert.equal(rows.length, 1); assert.deepEqual([rows[0].score, rows[0].pct, rows[0].passed], [6, 60, false]);
  const { state, en } = await mine(u, c);
  assert.deepEqual(state.check, { feedback: 'result', triesPerDay: 3 });
  assert.deepEqual(en.quiz, { passed: false });
  assert.deepEqual([en.attempts, en.triesLeft, en.nextTryAt], [1, 2, null]);
  const note = state.notifications.map((n) => n.body).find((b) => /final check/.test(b));
  assert.match(note, /not passed yet/); assert.doesNotMatch(note, /scored|60%/); assert.match(note, /Tries left in this 24 hours: 2/);
});

test('three tries in 24 hours: the fourth is refused and told nothing, even with every answer right', async () => {
  rule();
  const c = await course(), u = await learner(c);
  const left = [];
  for (let i = 0; i < 3; i++) { const r = await sit(u, c, sheet(i)); assert.equal(r.status, 200); assert.equal(r.body.passed, false); left.push(r.body.triesLeft); if (i === 2) assert.ok(r.body.nextTryAt); else assert.equal('nextTryAt' in r.body, false); }
  assert.deepEqual(left, [2, 1, 0]);
  const before = await tries(u, c);
  const opens = Date.parse(before[0].created_at.toISOString()) + DAY;
  const r4 = await sit(u, c, sheet(10));
  assert.equal(r4.status, 429);
  assert.deepEqual(keys(r4.body), ['error', 'nextTryAt', 'triesLeft', 'triesPerDay']);
  assert.match(r4.body.error, /3 tries at this final check in the last 24 hours/);
  assert.ok(near(r4.body.nextTryAt, opens), 'the next try opens 24 hours after the oldest of the three');
  // The refused try leaves no record, so there is no pass and no certificate.
  const after = await tries(u, c);
  assert.deepEqual(after.map((x) => x.id), before.map((x) => x.id));
  assert.equal(after.some((x) => x.passed), false);
  const cert = await L({ action: 'certificate', course: c }, u);
  assert.equal(cert.status, 409); assert.match(cert.body.error, /Pass the final check/);
  const { en } = await mine(u, c);
  assert.equal(en.triesLeft, 0); assert.ok(near(en.nextTryAt, opens)); assert.equal(en.attempts, 3);

  // 24 hours after the oldest try, one try opens again. The oldest try is moved back in time to show it.
  await pool.query("update public.lms_attempts set created_at = created_at - interval '24 hours 1 minute' where id = $1", [before[0].id]);
  assert.equal((await mine(u, c)).en.triesLeft, 1);
  const r5 = await sit(u, c, sheet(10));
  assert.equal(r5.status, 200);
  assert.deepEqual(r5.body, { passed: true, pass: 70, max: 10, score: 10, pct: 100, right: KEY.split('').map(() => true), triesPerDay: 3, triesLeft: 0 });
  assert.equal((await sit(u, c, sheet(10))).status, 429);
  assert.equal((await L({ action: 'certificate', course: c }, u)).status, 200);
});

test('an honest pass shows the score and the marks, and 7 of 10 is the pass line', async () => {
  rule();
  const c = await course(), u = await learner(c);
  const r = await sit(u, c, sheet(7));
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.passed, r.body.score, r.body.pct, r.body.triesLeft], [true, 7, 70, 2]);
  assert.equal(r.body.right.filter(Boolean).length, 7);
  assert.deepEqual((await mine(u, c)).en.quiz, { pct: 70, passed: true });
  assert.equal((await L({ action: 'certificate', course: c }, u)).status, 200);
  // 6 of 10 is not a pass, and a second try with every answer right is.
  const u2 = await learner(c);
  assert.deepEqual((await sit(u2, c, sheet(6))).body, { passed: false, pass: 70, max: 10, triesPerDay: 3, triesLeft: 2 });
  const ok = await sit(u2, c, sheet(10));
  assert.deepEqual([ok.body.passed, ok.body.pct, ok.body.triesLeft], [true, 100, 1]);
  assert.deepEqual((await mine(u2, c)).en.quiz, { pct: 100, passed: true });
});

// The guesser from the 31 December 2026 test: answer A to every question, then B, then C, read the marks each time,
// and send the answers that were marked right (D where none was).
async function guesser(u, c) {
  const known = KEY.split('').map(() => null), seen = [];
  for (const option of [0, 1, 2]) {
    const r = await sit(u, c, all(option)); seen.push(r);
    if (r.body && Array.isArray(r.body.right)) r.body.right.forEach((ok, i) => { if (ok) known[i] = option; });
  }
  const last = await sit(u, c, known.map((k) => (k === null ? 3 : k)));
  return { seen, last, learned: known.filter((k) => k !== null).length };
}

test('reading the marks and changing the wrong answers no longer passes', async () => {
  rule();
  const c = await course(), u = await learner(c);
  const g = await guesser(u, c);
  for (const r of g.seen) { assert.equal(r.status, 200); assert.equal(r.body.passed, false); assert.equal('right' in r.body || 'score' in r.body || 'pct' in r.body, false); }
  assert.equal(g.learned, 0, 'nothing was learned about any answer');
  assert.equal(g.last.status, 429);
  assert.equal((await tries(u, c)).some((x) => x.passed), false);
  assert.equal((await L({ action: 'certificate', course: c }, u)).status, 409);
});

test('with marks after every try and no limit (how it worked before) the same guesser passes on the fourth try', async () => {
  rule('marks', 0);
  const c = await course(), u = await learner(c);
  const g = await guesser(u, c);
  assert.equal(g.learned, 8, 'the marks gave away every answer that is A, B or C');
  assert.deepEqual([g.last.status, g.last.body.passed, g.last.body.pct], [200, true, 100]);
  assert.equal('triesLeft' in g.last.body, false);
  rule();
});

test('practice marking is closed unless the owner chooses marks after every try and no limit', async () => {
  const c = await course();
  for (const [f, n] of [[undefined, undefined], ['marks', 3], ['score', 0], ['result', 0]]) {
    rule(f, n);
    const p = await L({ action: 'practice', course: c, answers: all(0) });
    assert.equal(p.status, 403, `closed with feedback=${f} tries=${n}`);
    assert.deepEqual(keys(p.body), ['error']); assert.match(p.body.error, /Practice marking is closed/);
    assert.equal((await L({ action: 'practice', course: c, probe: true })).status, 403);
  }
  rule('marks', 0);
  assert.deepEqual((await L({ action: 'practice', course: c, probe: true })).body, { practice: true, open: true });
  const open = await L({ action: 'practice', course: c, answers: all(0) });
  assert.equal(open.status, 200); assert.equal(open.body.right.length, 10); assert.equal(open.body.practice, true);
  rule();
});

test('while the learning area is off, practice answers as it always has', async () => {
  const c = await course();
  const kept = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_KEY };
  delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_KEY;
  try {
    for (const [f, n] of [[undefined, undefined], ['marks', 0]]) {
      rule(f, n);
      for (const body of [{ action: 'practice', course: c, probe: true }, { action: 'practice', course: c, answers: all(0) }]) {
        const p = await L(body);
        assert.equal(p.status, 503, `feedback=${f} tries=${n} ${body.probe ? 'probe' : 'answers'}`);
        assert.deepEqual(p.body, { error: 'Practice checks are not switched on yet' });
      }
    }
  } finally { process.env.SUPABASE_URL = kept.url; process.env.SUPABASE_SERVICE_KEY = kept.key; rule(); }
});

test('score feedback shows the score but never which answers were right', async () => {
  rule('score', 3);
  const c = await course(), u = await learner(c);
  const r = await sit(u, c, sheet(6));
  assert.deepEqual(r.body, { passed: false, pass: 70, max: 10, score: 6, pct: 60, triesPerDay: 3, triesLeft: 2 });
  const { state, en } = await mine(u, c);
  assert.deepEqual(state.check, { feedback: 'score', triesPerDay: 3 });
  assert.deepEqual(en.quiz, { pct: 60, passed: false });
  assert.match(state.notifications.map((n) => n.body).find((b) => /final check/.test(b)), /you scored 60%/);
  rule();
});

test('many tries sent at the same moment never count as more than three', async () => {
  rule();
  const c = await course();
  const seen = [];
  for (let round = 0; round < 6; round++) {
    const u = await learner(c);
    const got = await Promise.all(Array.from({ length: 12 }, () => sit(u, c, sheet(6))));
    const ok = got.filter((r) => r.status === 200), over = got.filter((r) => r.status === 429), again = got.filter((r) => r.status === 409);
    assert.equal(ok.length + over.length + again.length, 12, `round ${round + 1}: every try was answered`);
    assert.ok(ok.length <= 3, `round ${round + 1}: ${ok.length} tries were marked`);
    for (const r of again) { assert.deepEqual(keys(r.body), ['error', 'triesPerDay']); assert.match(r.body.error, /arrived at the same moment/); }
    for (const r of over) assert.deepEqual(keys(r.body), ['error', 'nextTryAt', 'triesLeft', 'triesPerDay']);
    assert.equal((await tries(u, c)).length, ok.length, 'only the tries that were marked are on record');
    // Any try still open can be used afterwards, one at a time, and then the limit holds.
    for (let i = ok.length; i < 3; i++) assert.equal((await sit(u, c, sheet(6))).status, 200);
    assert.equal((await sit(u, c, sheet(6))).status, 429);
    assert.equal((await tries(u, c)).length, 3);
    seen.push(ok.length);
  }
  // Two tries used, then twelve right answer sheets at once: at most one is marked, so there is at most one pass.
  const u = await learner(c);
  await sit(u, c, sheet(0)); await sit(u, c, sheet(0));
  const got = await Promise.all(Array.from({ length: 12 }, () => sit(u, c, sheet(10))));
  const passes = got.filter((r) => r.status === 200 && r.body.passed).length;
  assert.ok(passes <= 1);
  assert.equal(got.filter((r) => r.status === 200).length, passes);
  const rows = await tries(u, c);
  assert.deepEqual([rows.length, rows.filter((x) => x.passed).length], [2 + passes, passes]);
});

test('a try that was saved first but is seen late cannot take the count over three', async () => {
  rule();
  const c = await course(), u = await learner(c);
  await sit(u, c, sheet(0)); await sit(u, c, sheet(0));            // two tries used, one open
  const client = await pool.connect(), saved = signal(), letGo = signal();
  holds.push({ match: attempts('POST'), run: unseenSave(client, saved, letGo) });
  const late = sit(u, c, sheet(10));                                 // try B, every answer right: saved first, seen by nobody yet
  const rowB = await saved.done;
  const a = await sit(u, c, sheet(0));                               // try A runs from start to finish and takes the open try
  assert.deepEqual([a.status, a.body.passed, a.body.triesLeft], [200, false, 0]);
  letGo.go();                                                        // now B's row can be seen, with a time before A's
  const b = await late; client.release();
  assert.equal(b.status, 429);
  assert.deepEqual(keys(b.body), ['error', 'nextTryAt', 'triesLeft', 'triesPerDay']);
  const rows = await tries(u, c);
  assert.equal(rows.length, 3); assert.equal(rows.some((x) => x.id === rowB.id), false); assert.equal(rows.some((x) => x.passed), false);
  assert.ok(rowB.created_at < rows[2].created_at, "B's row carried the earlier time");
  assert.equal((await L({ action: 'certificate', course: c }, u)).status, 409);
});

test('two tries that cross: the one that looks last gives way', async () => {
  rule();
  const c = await course(), u = await learner(c);
  await sit(u, c, sheet(0)); await sit(u, c, sheet(0));            // two tries used, one open
  const client = await pool.connect(), saved = signal(), letGo = signal(), aMarking = signal(), bDone = signal();
  holds.push({ match: attempts('POST'), run: unseenSave(client, saved, letGo) });
  const pB = sit(u, c, sheet(10));                                   // try B: its row is saved first, unseen for now
  await saved.done;
  // Try A is saved, looks (it cannot see B), and is stopped just before it marks itself as counted.
  holds.push({ match: attempts('PATCH'), run: async (url, init) => { aMarking.go(); await bDone.done; return realFetch(url, init); } });
  const pA = sit(u, c, sheet(10));
  await aMarking.done;
  letGo.go();                                                        // B can now be seen. It looks, is counted, and is marked.
  const b = await pB; client.release();
  assert.deepEqual([b.status, b.body.passed, b.body.triesLeft], [200, true, 0]);
  bDone.go();                                                        // A marks itself, looks again, sees three counted tries
  const a = await pA;
  assert.equal(a.status, 409);
  assert.deepEqual(keys(a.body), ['error', 'triesPerDay']);
  const rows = await tries(u, c);
  assert.deepEqual([rows.length, rows.filter((x) => x.passed).length, rows.filter((x) => x.max === 0).length], [3, 1, 0]);
  assert.equal((await sit(u, c, sheet(10))).status, 429);
});

test('a try that was never finished counts for nothing', async () => {
  rule();
  const c = await course(), u = await learner(c);
  await sit(u, c, sheet(0)); await sit(u, c, sheet(0));
  // A waiting row left behind a minute ago (the server stopped half way): max = 0, as the service saves it.
  const left = (await pool.query("insert into public.lms_attempts (user_id, course_key, assessment_version, score, max, pct, passed, answers, created_at) values ($1,$2,$3,0,0,0,false,'[]', now() - interval '1 minute') returning id", [u, c, V1])).rows[0].id;
  const { en } = await mine(u, c);
  assert.deepEqual([en.attempts, en.triesLeft, en.nextTryAt], [2, 1, null]);
  const r = await sit(u, c, sheet(10));
  assert.deepEqual([r.status, r.body.passed, r.body.triesLeft], [200, true, 0]);
  // A waiting row saved this very moment is one that another request is still working on: the next try gives way to it.
  const u2 = await learner(c);
  await sit(u2, c, sheet(0)); await sit(u2, c, sheet(0));
  const fresh = (await pool.query("insert into public.lms_attempts (user_id, course_key, assessment_version, score, max, pct, passed, answers) values ($1,$2,$3,0,0,0,false,'[]') returning id", [u2, c, V1])).rows[0].id;
  const g = await sit(u2, c, sheet(10));
  assert.equal(g.status, 409); assert.match(g.body.error, /Send your answers once more/);
  await pool.query("update public.lms_attempts set created_at = created_at - interval '1 minute' where id = $1", [fresh]);
  assert.equal((await sit(u2, c, sheet(10))).body.passed, true);
  // Staff reports leave waiting rows out too.
  const staff = randomUUID();
  await pool.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [staff, `tries-${tag}-staff@test.invalid`, {}]);
  await pool.query("insert into public.members (id, full_name, email, role) values ($1,'TEST Facilitator',$2,'facilitator') on conflict (id) do update set role = excluded.role", [staff, `tries-${tag}-staff@test.invalid`]);
  const rep = await L({ action: 'report' }, staff);
  assert.equal(rep.status, 200);
  assert.equal((await pool.query('select count(*)::int n from public.lms_attempts where id = any($1) and max = 0', [[left, fresh]])).rows[0].n, 2);
  assert.ok(rep.body.rows.filter((x) => x.course === c).every((x) => x.best === 100));
});

test('the staff report reads the newest tries when more are on record than it reads', async () => {
  rule();
  const c = await course(), u = await learner(c), other = await learner(c);
  const filler = `tries-${tag}-filler.html`;
  // 5,001 counted tries from a year ago, one more than the report reads. They are removed again below.
  await pool.query(`insert into public.lms_attempts (user_id, course_key, assessment_version, score, max, pct, passed, answers, created_at)
    select $1, $2, $3, 0, 10, 0, false, '[]', now() - interval '1 year' from generate_series(1, 5001)`, [other, filler, V1]);
  try {
    assert.equal((await sit(u, c, sheet(10))).body.passed, true);
    const staff = randomUUID(), mail = `tries-${tag}-${++seq}@test.invalid`;
    await pool.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [staff, mail, {}]);
    await pool.query("insert into public.members (id, full_name, email, role) values ($1,'TEST Facilitator',$2,'facilitator') on conflict (id) do update set role = excluded.role", [staff, mail]);
    const rep = await L({ action: 'report' }, staff);
    assert.equal(rep.status, 200);
    // Two learners joined this course: the one who has just passed, and one with no try at it.
    const rows = rep.body.rows.filter((x) => x.course === c);
    assert.equal(rows.length, 2);
    assert.ok(rows.some((x) => x.best === 100), 'the try made a moment ago is in the report');
    assert.ok(rows.some((x) => x.best === null));
  } finally { await pool.query('delete from public.lms_attempts where user_id = $1 and course_key = $2', [other, filler]); }
});

test('a setting typed wrongly counts as the careful default', async () => {
  const c = await course(), u = await learner(c);
  const seen = async (f, n) => { rule(f, n); return (await mine(u, c)).state.check; };
  for (const [f, n] of [['everything', 'lots'], ['', ''], ['Marks only', '-1'], ['result', '2.5'], ['result', '51'], ['result', ' '], ['result', '1e1']]) assert.deepEqual(await seen(f, n), { feedback: 'result', triesPerDay: 3 }, `${f} / ${n}`);
  assert.deepEqual(await seen(' MARKS ', ' 0 '), { feedback: 'marks', triesPerDay: 0 });
  assert.deepEqual(await seen('score', '50'), { feedback: 'score', triesPerDay: 50 });
  assert.deepEqual(await seen('result', '1'), { feedback: 'result', triesPerDay: 1 });
  rule();
});

test('a try that is turned away or breaks half way uses up no try', async () => {
  rule();
  const c = await course(), u = await learner(c);
  // Answers for an older version of the check are refused before anything is saved.
  const old = await sit(u, c, sheet(10), 'TEST-v0');
  assert.equal(old.status, 409); assert.equal((await tries(u, c)).length, 0);
  // The database fails while the try is being marked as counted, or while the result is being written: the member is
  // asked to try again, and the try is not counted.
  for (const which of [1, 2]) {
    let n = 0;
    breakNext = (url, init) => attempts('PATCH')(url, init) && ++n === which;
    const broken = await sit(u, c, sheet(10));
    assert.equal(broken.status, 502); assert.equal(breakNext, null, 'the failure was used');
    assert.equal((await tries(u, c)).length, 0);
  }
  const again = await sit(u, c, sheet(10));
  assert.deepEqual([again.status, again.body.passed, again.body.triesLeft], [200, true, 2]);
});

test('tries on an earlier version of the check count toward the same 24 hours', async () => {
  rule();
  const c = await course(), u = await learner(c);
  await sit(u, c, sheet(0)); await sit(u, c, sheet(0));
  await pool.query("update public.lms_quiz_bank set version = 'TEST-v2' where course_key = $1", [c]);
  assert.equal((await sit(u, c, sheet(0), V1)).status, 409);
  const r = await sit(u, c, sheet(0), 'TEST-v2');
  assert.deepEqual([r.status, r.body.triesLeft], [200, 0]);
  assert.equal((await sit(u, c, sheet(10), 'TEST-v2')).status, 429);
});

test('one try a day, and no limit, both work as set', async () => {
  const c = await course();
  rule('result', 1);
  const u = await learner(c);
  const r = await sit(u, c, sheet(0));
  assert.deepEqual([r.status, r.body.triesLeft, typeof r.body.nextTryAt], [200, 0, 'string']);
  const no = await sit(u, c, sheet(10));
  assert.equal(no.status, 429); assert.match(no.body.error, /1 try at this final check/);
  rule('result', 0);
  const u2 = await learner(c);
  for (let i = 0; i < 5; i++) assert.deepEqual((await sit(u2, c, sheet(0))).body, { passed: false, pass: 70, max: 10 });
  const { en } = await mine(u2, c);
  assert.deepEqual([en.attempts, 'triesLeft' in en, 'nextTryAt' in en], [5, false, false]);
  rule();
});

test('nothing was sent outside this machine', () => {
  assert.deepEqual(outbound, []);
});
