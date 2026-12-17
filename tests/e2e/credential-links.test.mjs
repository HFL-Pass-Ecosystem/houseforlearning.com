// TEST ONLY. Certificate -> Marketplace / Workplace / HFL-Pass links (netlify/functions/credential-links.mjs), end to end
// against the local Postgres described in README.md (port 5499, database e2e, all supabase/*.sql applied).
// Fictional @test.invalid learners, a placeholder final check in the local database only. No email, no money, nothing sent,
// no blockchain transaction. Run: cd tests/e2e && node --test credential-links.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { randomUUID, createHash, createHmac } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { start } from './mock-supabase.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 54998;
const { srv, pool } = await start(PORT);
process.env.SUPABASE_URL = `http://127.0.0.1:${PORT}`;
process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
delete process.env.RESEND_API_KEY; delete process.env.NOTIFY_TO; delete process.env.AHFL_PLATFORM_URL;
const lms = (await import(pathToFileURL(path.join(repo, 'netlify/functions/lms.mjs')).href)).default;
const mod = await import(pathToFileURL(path.join(repo, 'netlify/functions/credential-links.mjs')).href);
const links = mod.default;

// Any outbound call other than the local mock database fails the test: the link must never send anything anywhere.
const realFetch = globalThis.fetch;
const outbound = [];
// The one exception is a fake HFL-Pass receiver at PASS_URL, which checks the signature like the real one does.
const PASS_URL = 'https://hfl-pass.test.invalid', PASS_SECRET = 's'.repeat(40), passInbox = [];
globalThis.fetch = async (url, init) => {
  if (String(url) === PASS_URL + '/api/public/credential-link') {
    const h = init.headers, want = createHmac('sha256', PASS_SECRET).update(`${h['X-HFL-Timestamp']}.${init.body}`).digest('hex');
    if (want !== h['X-HFL-Signature']) return new Response('{}', { status: 401 });
    passInbox.push(JSON.parse(init.body)); return new Response('{}', { status: 202 });
  }
  if (!String(url).startsWith(process.env.SUPABASE_URL)) { outbound.push(String(url)); return Promise.reject(new Error('outbound blocked in test')); }
  return realFetch(url, init);
};

const mk = (fn, apiPath) => async (body, uid) => {
  const headers = { 'Content-Type': 'application/json' };
  if (uid) headers.cookie = 'hfl_session=' + Buffer.from(JSON.stringify({ a: 'test-' + uid })).toString('base64url');
  const r = await fn(new Request('http://localhost' + apiPath, { method: 'POST', headers, body: JSON.stringify(body) }));
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  return { status: r.status, body: j };
};
const L = mk(lms, '/api/lms'), C = mk(links, '/api/credential-links');
const tag = randomUUID().slice(0, 8);

async function person(name, role = 'learner') {
  const id = randomUUID(), email = `cl-${tag}-${name.toLowerCase().replace(/\W+/g, '-')}@test.invalid`;
  await pool.query('insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)', [id, email, { full_name: name }]);
  await pool.query('insert into public.members (id, full_name, email, role) values ($1,$2,$3,$4) on conflict (id) do update set full_name = excluded.full_name, role = excluded.role', [id, name, email, role]);
  return id;
}
// A real certificate through the learning core: enrol, every unit, pass the final check, claim.
async function certify(uid, course) {
  const key = course + '.html', answerKey = '0123';
  await pool.query("insert into public.lms_quiz_bank (course_key, assessment, answer_key, version) values ($1,$2,$3,'TEST-v1') on conflict (course_key) do nothing",
    [key, { title: 'TEST final check', questions: [0, 1, 2, 3].map((i) => ({ q: `TEST question ${i + 1}`, o: ['A', 'B', 'C', 'D'] })) }, answerKey]);
  assert.equal((await L({ action: 'enrol', course: key, title: `TEST course ${course}`, total: 2, method: 'bank', ref: 'CL-TEST' }, uid)).status, 200);
  assert.equal((await L({ action: 'progress', course: key, total: 2, done: [0, 1], last: 1 }, uid)).status, 200);
  const as = await L({ action: 'assessment', course: key }, uid);
  assert.equal((await L({ action: 'quiz', course: key, answers: [0, 1, 2, 3], assessment_version: as.body.version }, uid)).body.passed, true);
  const ce = await L({ action: 'certificate', course: key }, uid);
  assert.equal(ce.status, 200);
  return ce.body.certificate;
}

const ana = await person('TEST Ana Holder');
const ben = await person('TEST Ben Other');
const fac = await person('TEST Fay Facilitator', 'facilitator');
const certA = await certify(ana, `cl-${tag}-a`);
const certB = await certify(ben, `cl-${tag}-b`);
const certF = await certify(fac, `cl-${tag}-f`);

test.after(async () => { globalThis.fetch = realFetch; await pool.end(); srv.close(); });

test('nothing is public before a facilitator approves', async () => {
  const r = await C({ action: 'link', code: certA.code, target: 'marketplace', consent: true, headline: 'TEST headline' }, ana);
  assert.equal(r.status, 200); assert.equal(r.body.link.status, 'pending_review');
  assert.deepEqual((await C({ action: 'links', code: certA.code })).body.links, []);
  assert.equal((await C({ action: 'listings' })).body.listings.some((l) => l.code === certA.code), false);
});

test('consent tick, ownership and target are required', async () => {
  assert.equal((await C({ action: 'link', code: certA.code, target: 'workplace' }, ana)).status, 400);
  assert.equal((await C({ action: 'link', code: certA.code, target: 'workplace', consent: 'yes' }, ana)).status, 400);
  assert.equal((await C({ action: 'link', code: certA.code, target: 'jobs', consent: true }, ana)).status, 400);
  assert.equal((await C({ action: 'link', code: certB.code, target: 'workplace', consent: true }, ana)).status, 404, 'someone else\u2019s certificate');
  assert.equal((await C({ action: 'link', code: 'HFL-ZZZZ-ZZZZ-ZZZZ', target: 'workplace', consent: true }, ana)).status, 404);
  assert.equal((await C({ action: 'link', code: certA.code, target: 'workplace', consent: true })).status, 401, 'signed out');
});

test('learners cannot review, see the queue, the talent pool or the hand-off', async () => {
  for (const action of ['queue', 'talent', 'handoff']) assert.equal((await C({ action }, ana)).status, 403, action);
  assert.equal((await C({ action: 'review', id: randomUUID(), decision: 'approve' }, ana)).status, 403);
});

test('approve to marketplace: listed publicly with a working verify link', async () => {
  const q = (await C({ action: 'queue' }, fac)).body.queue.find((x) => x.code === certA.code && x.target === 'marketplace');
  assert.ok(q);
  const r = await C({ action: 'review', id: q.id, decision: 'approve' }, fac);
  assert.equal(r.status, 200); assert.equal(r.body.link.status, 'approved');
  const pub = (await C({ action: 'links', code: certA.code })).body.links;
  assert.deepEqual(pub.map((l) => l.target), ['marketplace']);
  const listing = (await C({ action: 'listings' })).body.listings.find((l) => l.code === certA.code);
  assert.equal(listing.holder, certA.holder); assert.equal(listing.headline, 'TEST headline');
  const code = new URL(listing.verify).searchParams.get('code');
  const v = await L({ action: 'verify', code });
  assert.equal(v.body.valid, true); assert.equal(v.body.certificate.holder, certA.holder);
  assert.equal((await C({ action: 'review', id: q.id, decision: 'approve' }, fac)).status, 409, 'already reviewed');
});

test('workplace talent pool is staff-only; decline needs a reason', async () => {
  await C({ action: 'link', code: certA.code, target: 'workplace', consent: true }, ana);
  const q = (await C({ action: 'queue' }, fac)).body.queue.find((x) => x.code === certA.code && x.target === 'workplace');
  assert.equal((await C({ action: 'review', id: q.id, decision: 'decline' }, fac)).status, 400);
  assert.equal((await C({ action: 'review', id: q.id, decision: 'decline', note: 'TEST add a headline' }, fac)).body.link.status, 'declined');
  assert.equal((await C({ action: 'talent' }, fac)).body.talent.some((t) => t.code === certA.code), false);
  await C({ action: 'link', code: certA.code, target: 'workplace', consent: true, headline: 'TEST available for placements' }, ana);
  const q2 = (await C({ action: 'queue' }, fac)).body.queue.find((x) => x.code === certA.code && x.target === 'workplace');
  await C({ action: 'review', id: q2.id, decision: 'approve' }, fac);
  assert.equal((await C({ action: 'talent' }, fac)).body.talent.some((t) => t.code === certA.code), true);
});

test('a facilitator cannot approve their own certificate', async () => {
  await C({ action: 'link', code: certF.code, target: 'hfl_pass', consent: true }, fac);
  const q = (await C({ action: 'queue' }, fac)).body.queue.find((x) => x.code === certF.code);
  assert.equal((await C({ action: 'review', id: q.id, decision: 'approve' }, fac)).status, 403);
});

test('HFL-Pass preview sends nothing; digest matches the accreditation record', async () => {
  await C({ action: 'link', code: certA.code, target: 'hfl_pass', consent: true }, ana);
  const q = (await C({ action: 'queue' }, fac)).body.queue.find((x) => x.code === certA.code && x.target === 'hfl_pass');
  await C({ action: 'review', id: q.id, decision: 'approve' }, fac);
  const h = await C({ action: 'handoff' }, fac);
  assert.equal(h.status, 200); assert.equal(h.body.preview, true); assert.equal(h.body.sent, false);
  const env = h.body.envelopes.find((e) => e.certificate.code === certA.code);
  assert.ok(env);
  assert.equal(env.holderEmailHash, createHash('sha256').update(`cl-${tag}-test-ana-holder@test.invalid`).digest('hex'));
  assert.equal(JSON.stringify(env).includes('@test.invalid'), false, 'the email itself never travels');
  // Same canonical record and hash as tests/e2e/run-e2e.mjs S12.
  const record = { code: certA.code, course: `cl-${tag}-a.html`, title: certA.title, holder: certA.holder, pct: certA.pct, issuedAt: new Date(certA.issuedAt).toISOString(), issuer: certA.issuerDomain };
  const digest = createHash('sha256').update(JSON.stringify(record, Object.keys(record).sort())).digest('hex');
  assert.equal(env.digest, digest);
  assert.match(h.body.merkleRoot, /^[0-9a-f]{64}$/);
  assert.equal(outbound.length, 0, 'no call left this machine: ' + outbound.join(', '));
});

test('send_pass is off until HFL_PASS_URL and the secret are set', async () => {
  assert.equal((await C({ action: 'send_pass' }, fac)).status, 503);
  assert.equal((await C({ action: 'send_pass' }, ana)).status, 403);
  assert.equal(passInbox.length, 0);
});

test('send_pass signs each credit, sends it once, and sends a withdrawal after take-back', async () => {
  process.env.HFL_PASS_URL = PASS_URL; process.env.HFL_PASS_LINK_SECRET = PASS_SECRET;
  try {
    const r = await C({ action: 'send_pass' }, fac);
    assert.equal(r.status, 200); assert.equal(r.body.sent >= 1, true); assert.deepEqual(r.body.failed, []);
    const got = passInbox.find((e) => e.type === 'hfl.credential-link.v1' && e.certificate.code === certA.code);
    assert.ok(got);
    assert.equal((await C({ action: 'send_pass' }, fac)).body.sent, 0, 'not sent twice');
    await C({ action: 'withdraw', code: certA.code, target: 'hfl_pass' }, ana);
    const w = await C({ action: 'send_pass' }, fac);
    assert.equal(w.body.withdrawn, 1);
    assert.ok(passInbox.some((e) => e.type === 'hfl.credential-unlink.v1' && e.code === certA.code));
    await C({ action: 'link', code: certA.code, target: 'hfl_pass', consent: true }, ana); // back for the later tests
    const q = (await C({ action: 'queue' }, fac)).body.queue.find((x) => x.code === certA.code && x.target === 'hfl_pass');
    await C({ action: 'review', id: q.id, decision: 'approve' }, fac);
  } finally { delete process.env.HFL_PASS_URL; delete process.env.HFL_PASS_LINK_SECRET; }
});

test('mine shows every target; withdraw removes the public listing at once', async () => {
  const m = (await C({ action: 'mine' }, ana)).body;
  const mineA = m.certificates.find((c) => c.code === certA.code);
  assert.deepEqual(mineA.links.map((l) => l.target).sort(), ['hfl_pass', 'marketplace', 'workplace']);
  assert.equal((await C({ action: 'withdraw', code: certA.code, target: 'marketplace' }, ana)).body.link.status, 'withdrawn');
  assert.equal((await C({ action: 'listings' })).body.listings.some((l) => l.code === certA.code), false);
  assert.deepEqual((await C({ action: 'links', code: certA.code })).body.links.map((l) => l.target).sort(), ['hfl_pass', 'workplace']);
  assert.equal((await C({ action: 'withdraw', code: certA.code, target: 'marketplace' }, ben)).status, 404, 'only the holder can withdraw');
});

test('a changed headline goes back for a check', async () => {
  await C({ action: 'link', code: certA.code, target: 'workplace', consent: true, headline: 'TEST new headline' }, ana);
  assert.equal((await C({ action: 'talent' }, fac)).body.talent.some((t) => t.code === certA.code), false);
});

test('a tampered certificate record cannot be approved or handed off', async () => {
  await C({ action: 'link', code: certB.code, target: 'hfl_pass', consent: true }, ben);
  await pool.query('update public.lms_certificates set pct = 71 where code = $1', [certB.code]);
  const q = (await C({ action: 'queue' }, fac)).body.queue.find((x) => x.code === certB.code);
  assert.equal((await C({ action: 'review', id: q.id, decision: 'approve' }, fac)).status, 409);
});

test('public endpoints reject bad codes', async () => {
  assert.equal((await C({ action: 'links', code: 'nope' })).status, 400);
  assert.equal((await C({ action: 'whatever' }, ana)).status, 400);
});
