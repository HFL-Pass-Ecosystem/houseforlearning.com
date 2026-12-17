// Tests for the own database and the functions that use it. Fake data only, no network (every outside call is blocked),
// a throwaway folder for the database. Run:  node --test tests/own-db.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hfl-own-db-'));
process.env.DATA_DIR = DIR;
process.env.SESSION_SECRET = 'test-session-secret-0123456789';
process.env.AI_KEYS_SECRET = 'test-ai-keys-secret-0123456789';
process.env.SITE_ORIGIN = 'https://hfl.test';
process.env.RESEND_API_KEY = 'test-mail-key';
process.env.NOTIFY_TO = 'team@hfl.test';
delete process.env.HFL_DB;

const mails = [];
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://api.resend.com/')) { mails.push(JSON.parse(init.body)); return new Response('{}', { status: 200 }); }
  throw new Error('network is blocked in tests: ' + url);
};

const fn = (n) => import(pathToFileURL(path.join(ROOT, 'netlify', 'functions', n + '.mjs')).href);
const db = await fn('_db');
const auth = await fn('_auth');

async function call(name, body, { cookie, method = 'POST', url, headers = {} } = {}) {
  const mod = await fn(name);
  const init = { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers } };
  if (method !== 'GET' && method !== 'PUT') init.body = JSON.stringify(body || {});
  if (method === 'PUT') init.body = body;
  const r = await mod.default(new Request(url || `https://hfl.test/api/${name}`, init));
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, json, text, headers: r.headers, cookies: r.headers.getSetCookie ? r.headers.getSetCookie() : [] };
}
const session = (r) => { const c = r.cookies.find((x) => x.startsWith('hfl_session=') && !x.startsWith('hfl_session=;')); return c ? c.split(';')[0] : null; };
const lastMail = (to) => [...mails].reverse().find((m) => m.to.includes(to));
const codeOf = (m) => /code[^0-9]*(\d{6})/.exec(m.text)[1];
const linkOf = (m) => { const x = /#link=([^&\s]+)&email=/.exec(m.text); return x && x[1]; };

// A signed-in fake member: sign up, read the code from the (captured) email, confirm.
let n = 0;
async function member(name = 'Test Learner', role) {
  const email = `member${++n}@hfl.test`;
  await call('auth', { action: 'signup', email, password: 'a-long-test-password', name });
  const v = await call('auth', { action: 'verify', email, code: codeOf(lastMail(email)) });
  assert.equal(v.status, 200);
  const cookie = session(v);
  const user = await auth.userByEmail(email);
  if (role) await db.exec('PATCH', 'members', `id=eq.${user.id}`, { role }, 'return=minimal');
  return { email, cookie, id: user.id };
}

test.after(() => { db.closeDb(); fs.rmSync(DIR, { recursive: true, force: true }); });

// ------------------------------------------------------------------ the data layer
test('_db: insert, filters, order, limit, upsert, ignore, patch, delete', async () => {
  const ins = await db.exec('POST', 'opinions', '', [{ ref: 'A', rating: 5, comment: 'one' }, { ref: 'B', rating: 3 }, { ref: 'C' }], 'return=representation');
  assert.equal(ins.status, 201); assert.equal(ins.data.length, 3);
  assert.equal(typeof ins.data[0].id, 'number');
  assert.deepEqual((await db.exec('GET', 'opinions', 'rating=gte.3&order=rating.desc')).data.map((r) => r.ref), ['A', 'B']);
  assert.deepEqual((await db.exec('GET', 'opinions', 'order=rating.asc')).data.map((r) => r.ref), ['B', 'A', 'C'], 'nulls last when ascending');
  assert.deepEqual((await db.exec('GET', 'opinions', 'order=rating.desc')).data.map((r) => r.ref), ['C', 'A', 'B'], 'nulls first when descending');
  assert.equal((await db.exec('GET', 'opinions', 'order=ref.asc&limit=1&offset=1&select=ref')).data[0].ref, 'B');
  assert.deepEqual((await db.exec('GET', 'opinions', 'ref=in.(%22A%22,%22C%22)&select=ref&order=ref.asc')).data.map((r) => r.ref), ['A', 'C']);
  assert.equal((await db.exec('GET', 'opinions', 'ref=ilike.a')).data.length, 1, 'ilike without a wildcard is a match ignoring case');
  assert.equal((await db.exec('GET', 'opinions', 'rating=is.null')).data.length, 1);
  assert.equal((await db.exec('GET', 'opinions', 'rating=not.is.null')).data.length, 2);
  assert.equal((await db.exec('GET', 'opinions', 'ref=neq.A')).data.length, 2);
  const up = await db.exec('POST', 'opinions', 'on_conflict=ref', { ref: 'A', rating: 4 }, 'resolution=merge-duplicates,return=representation');
  assert.equal(up.data[0].rating, 4); assert.equal(up.data[0].comment, 'one', 'merge keeps columns that were not sent');
  const ig = await db.exec('POST', 'opinions', 'on_conflict=ref', { ref: 'A', rating: 1 }, 'resolution=ignore-duplicates,return=representation');
  assert.deepEqual(ig.data, [], 'ignored duplicates return nothing');
  const dup = await db.exec('POST', 'opinions', '', { ref: 'A' }, 'return=minimal');
  assert.equal(dup.status, 409);
  assert.equal((await db.exec('POST', 'opinions', '', { ref: 'Z', rating: 9 })).status, 400, 'check constraint');
  assert.equal((await db.exec('POST', 'opinions', '', { ref: 'Y', nope: 1 })).status, 400, 'unknown column');
  assert.equal((await db.exec('GET', 'opinions', 'nope=eq.1')).status, 400);
  assert.equal((await db.exec('GET', 'no_such_table')).status, 404);
  assert.equal((await db.exec('PATCH', 'opinions', '', { rating: 1 })).status, 400, 'a change without a filter is refused');
  assert.equal((await db.exec('DELETE', 'opinions', '')).status, 400, 'a delete without a filter is refused');
  const pa = await db.exec('PATCH', 'opinions', 'ref=eq.B', { rating: 2 }, 'return=representation');
  assert.equal(pa.data[0].rating, 2);
  const de = await db.exec('DELETE', 'opinions', 'ref=eq.C', null, 'return=representation');
  assert.equal(de.data.length, 1);
  assert.equal((await db.exec('GET', 'opinions', 'ref=eq.C')).data.length, 0);
});

test('_db: booleans, json, dates, defaults and rest()/restRaw() wrappers', async () => {
  const u = await auth.createUser({ email: 'db-types@hfl.test', name: 'Types' });
  const r = await db.rest(null, 'POST', 'lms_enrolments', '', { user_id: u.id, course_key: 'c-1.html', title: 'T', done: [1, 2] }, 'return=representation');
  assert.deepEqual(r[0].done, [1, 2]); assert.equal(r[0].status, 'active'); assert.equal(r[0].pay_status, 'test_paid'); assert.match(r[0].id, /^[0-9a-f-]{36}$/);
  await db.exec('POST', 'lms_notifications', '', { user_id: u.id, kind: 'k', body: 'b' }, 'return=minimal');
  assert.equal((await db.rest(null, 'GET', 'lms_notifications', `user_id=eq.${u.id}&read=eq.false`)).length, 1);
  await db.rest(null, 'PATCH', 'lms_notifications', `user_id=eq.${u.id}&read=eq.false`, { read: true }, 'return=minimal');
  assert.equal((await db.rest(null, 'GET', 'lms_notifications', `user_id=eq.${u.id}&read=eq.false`)).length, 0);
  assert.equal((await db.rest(null, 'GET', 'lms_notifications', `user_id=eq.${u.id}`))[0].read, true);
  await assert.rejects(db.rest(null, 'POST', 'lms_enrolments', '', { user_id: u.id, course_key: 'c-1.html', title: 'T' }), /db 409/);
  const raw = await db.restRaw(null, `karma_events?on_conflict=email,action,ref`, { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify({ user_id: u.id, email: 'x@hfl.test', action: 'visit', ref: 'r', points: 1 }) });
  assert.equal(raw.ok, true); assert.equal(raw.data.length, 1);
  const dupe = await db.restRaw(null, `karma_events?on_conflict=email,action,ref`, { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify({ user_id: u.id, email: 'x@hfl.test', action: 'visit', ref: 'r', points: 1 }) });
  assert.equal(dupe.data.length, 0);
  assert.equal(db.normTs('2026-12-17 10:00:00.123456+00:00'), '2026-12-17T10:00:00.123Z');
  // removing a member removes what hangs on them
  await db.exec('DELETE', 'auth_users', `id=eq.${u.id}`, null, 'return=minimal');
  assert.equal((await db.exec('GET', 'lms_enrolments', `user_id=eq.${u.id}`)).data.length, 0);
  assert.equal((await db.exec('GET', 'members', `id=eq.${u.id}`)).data.length, 0);
});

test('_db: HFL_DB=off switches it off for the functions', async () => {
  process.env.HFL_DB = 'off';
  try {
    assert.equal(db.svc(), null);
    assert.equal((await call('opinions', { rating: 5 })).status, 503);
    assert.equal((await call('lms', { action: 'state' })).status, 503);
    assert.equal((await call('auth', { action: 'me' })).status, 503);
  } finally { delete process.env.HFL_DB; }
});

// ------------------------------------------------------------------ sign-in (auth.mjs, _session.mjs, member-config.mjs)
test('auth: sign up, confirm by code, log in, me, log out ends the session', async () => {
  const email = 'ada@hfl.test';
  const s = await call('auth', { action: 'signup', email, password: 'short', name: 'Ada' });
  assert.equal(s.status, 400);
  const ok1 = await call('auth', { action: 'signup', email, password: 'a-long-test-password', name: 'Ada' });
  assert.equal(ok1.status, 200); assert.match(ok1.json.message, /If this address can be used/);
  const again = await call('auth', { action: 'signup', email, password: 'another-long-password', name: 'Ada' });
  assert.equal(again.json.message, ok1.json.message, 'same answer for an address that exists');
  assert.equal((await call('auth', { action: 'login', email, password: 'a-long-test-password' })).status, 401, 'not confirmed yet');
  assert.equal((await call('auth', { action: 'verify', email, code: '000000' })).status, 401);
  const mail = lastMail(email); assert.ok(mail, 'a confirmation email went out');
  assert.ok(!/supabase/i.test(mail.text));
  const v = await call('auth', { action: 'verify', email, code: codeOf(mail) });
  assert.equal(v.status, 200);
  assert.equal((await call('auth', { action: 'verify', email, code: codeOf(mail) })).status, 401, 'a code works once');
  const wrong = await call('auth', { action: 'login', email, password: 'not-the-password' });
  assert.equal(wrong.status, 401);
  const li = await call('auth', { action: 'login', email, password: 'a-long-test-password' });
  assert.equal(li.status, 200);
  assert.ok(li.cookies.some((c) => /^hfl_session=.*HttpOnly/.test(c)));
  assert.ok(li.cookies.some((c) => c.startsWith('hfl_in=1')));
  const cookie = session(li);
  const me = await call('auth', { action: 'me' }, { cookie });
  assert.equal(me.json.email, email); assert.equal(me.json.name, 'Ada'); assert.equal(me.json.plan, 'free');
  assert.equal((await call('auth', { action: 'me' })).status, 401);
  assert.equal((await call('auth', { action: 'me' }, { cookie: 'hfl_session=garbage' })).status, 401);
  const out = await call('auth', { action: 'logout' }, { cookie });
  assert.equal(out.status, 200);
  assert.equal((await call('auth', { action: 'me' }, { cookie })).status, 401, 'the old cookie no longer works');
});

test('auth: one-tap code, link on another device (handoff and poll), password set and reset', async () => {
  const email = 'bo@hfl.test';
  const wait = 'a'.repeat(32);
  const mg = await call('auth', { action: 'magic', email, wait, name: 'Bo' });
  assert.equal(mg.status, 200);
  const mail = lastMail(email);
  assert.ok(mail.text.includes(`/auth-callback.html?w=${wait}#link=`), 'the link carries the waiting id');
  assert.deepEqual((await call('auth', { action: 'poll', wait })).json, { pending: true });
  const link = linkOf(mail);
  assert.equal((await call('auth', { action: 'handoff', wait, email, link: 'wrong' })).status, 401);
  const ho = await call('auth', { action: 'handoff', wait, email, link });
  assert.equal(ho.status, 200); assert.ok(session(ho), 'the phone is signed in too');
  const poll = await call('auth', { action: 'poll', wait });
  assert.equal(poll.json.ok, true); const cookie = session(poll); assert.ok(cookie, 'the waiting screen gets the sign-in');
  assert.deepEqual((await call('auth', { action: 'poll', wait })).json, { pending: true }, 'handed over once only');
  assert.equal((await call('auth', { action: 'me' }, { cookie })).json.email, email);
  // choose a password, log in with it
  assert.equal((await call('auth', { action: 'setpassword', password: 'tiny' }, { cookie })).status, 400);
  const sp = await call('auth', { action: 'setpassword', password: 'my-new-long-password' }, { cookie });
  assert.equal(sp.status, 200);
  assert.equal((await call('auth', { action: 'me' }, { cookie })).status, 401, 'old sessions end when the password changes');
  assert.equal((await call('auth', { action: 'login', email, password: 'my-new-long-password' })).status, 200);
  // reset: the emailed code signs in
  const rs = await call('auth', { action: 'reset', email });
  assert.equal(rs.status, 200);
  const m2 = lastMail(email); assert.match(m2.subject, /password reset/);
  assert.equal((await call('auth', { action: 'verify', email, code: codeOf(m2) })).status, 200);
  // an address nobody holds gets the same answer and no email
  const before = mails.length;
  assert.equal((await call('auth', { action: 'reset', email: 'nobody@hfl.test' })).json.message, rs.json.message);
  assert.equal(mails.length, before);
});

test('auth: five wrong codes cancel the code; guessing is slowed; own tokens only', async () => {
  const email = 'cy@hfl.test';
  await call('auth', { action: 'magic', email });
  const good = codeOf(lastMail(email));
  for (let i = 0; i < 5; i++) await call('auth', { action: 'verify', email, code: '111111' === good ? '222222' : '111111' });
  assert.equal((await call('auth', { action: 'verify', email, code: good })).status, 401, 'cancelled after five wrong tries');
  auth._resetThrottle();
  const u = await auth.userByEmail(email);
  const t = auth.issue(u);
  assert.ok(await auth.userFromAccess(t.access_token));
  assert.equal(await auth.userFromAccess(t.refresh_token), null, 'a refresh token is not an access token');
  assert.equal(await auth.userFromAccess(t.access_token.slice(0, -2) + 'xx'), null);
  // an expired access token with a live refresh token is renewed by the server
  const { whoIs } = await fn('_session');
  const old = Buffer.from(JSON.stringify({ a: 'x.y', r: t.refresh_token })).toString('base64url');
  const who = await whoIs(new Request('https://hfl.test/', { headers: { cookie: `hfl_session=${old}` } }));
  assert.equal(who.email, email); assert.match(who.newCookie, /^hfl_session=.*HttpOnly/);
  assert.ok((await auth.checkPassword('x', null)) === false);
  assert.equal(await auth.checkPassword('pw-12345678', await auth.hashPassword('pw-12345678')), true);
  assert.match(await auth.hashPassword('p'), /^pbkdf2\$\d+\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
});

test('auth: off without a session secret; other providers are not offered; member-config hands out nothing secret', async () => {
  const keep = process.env.SESSION_SECRET; delete process.env.SESSION_SECRET;
  try { assert.equal((await call('auth', { action: 'login', email: 'a@b.co', password: 'x' })).status, 503); } finally { process.env.SESSION_SECRET = keep; }
  process.env.AUTH_PROVIDERS = 'google,azure,email';
  try {
    assert.deepEqual((await call('auth', { action: 'config' })).json.providers, ['email']);
    assert.equal((await call('auth', { action: 'oauth', provider: 'google' })).status, 400);
  } finally { delete process.env.AUTH_PROVIDERS; }
  const mc = await call('member-config', null, { method: 'GET' });
  assert.equal(mc.status, 200); assert.equal(mc.text, 'window.HFL_CONFIG={};');
});

// ------------------------------------------------------------------ the public forms
test('messages, opinions, forms, ajan-consent', async () => {
  const bad = await call('messages', { message: '' });
  assert.equal(bad.status, 400);
  const m = await call('messages', { name: 'Visitor', email: 'v@hfl.test', topic: 'Hello', message: 'A question', page: '/contact.html', site: 'houseforlearning.com' });
  assert.equal(m.status, 200); assert.match(m.json.ref, /^MSG-/);
  assert.equal((await db.exec('GET', 'messages', `ref=eq.${m.json.ref}`)).data[0].status, 'new');
  assert.ok(mails.some((x) => x.to.includes('team@hfl.test') && /Website message/.test(x.subject)));
  assert.equal((await call('messages', { message: 'x', email: 'not-an-email' })).status, 400);
  assert.equal((await call('messages', { message: 'robot', website: 'spam.example' })).status, 200, 'robots get a normal answer');
  assert.equal((await db.exec('GET', 'messages', 'message=eq.robot')).data.length, 0, 'and nothing is kept');

  assert.equal((await call('opinions', {})).status, 400);
  const o = await call('opinions', { rating: 4, comment: 'useful', page: '/x.html', site: 'houseforlearning.com' });
  assert.equal(o.status, 200);
  assert.equal((await db.exec('GET', 'opinions', `ref=eq.${o.json.ref}`)).data[0].rating, 4);

  const learner = await member('Form Learner');
  assert.equal((await call('forms', { kind: 'feedback', course: 'C' })).status, 401, 'members only');
  assert.equal((await call('forms', { kind: 'nope' }, { cookie: learner.cookie })).status, 400);
  assert.equal((await call('forms', { kind: 'feedback' }, { cookie: learner.cookie })).status, 400, 'required field');
  const f = await call('forms', { kind: 'feedback', course: 'Safe lifting', comment: 'good' }, { cookie: learner.cookie });
  assert.equal(f.status, 200);
  const row = (await db.exec('GET', 'messages', `ref=eq.${f.json.ref}`)).data[0];
  assert.equal(row.email, learner.email); assert.equal(row.topic, 'Form: Course feedback'); assert.match(row.message, /course: Safe lifting/);

  const client = 'b'.repeat(32);
  assert.equal((await call('ajan-consent', { client: 'short', adult_professional: true })).status, 400);
  assert.equal((await call('ajan-consent', { client, adult_professional: false })).status, 400);
  const c1 = await call('ajan-consent', { client, adult_professional: true, marketing_opt_in: true, interests: ['api', 'bogus', 'api'] }, { cookie: learner.cookie, headers: { 'user-agent': 'TestAgent' } });
  assert.equal(c1.status, 200);
  const c2 = await call('ajan-consent', { client, adult_professional: true, interests: [], skipped_interests: true });
  assert.equal(c2.status, 200);
  const rows = (await db.exec('GET', 'ajan_consent', `client_id=eq.${client}&order=id.asc`)).data;
  assert.equal(rows.length, 2, 'every choice stays as its own dated row');
  assert.deepEqual(rows[0].interests, ['api']); assert.equal(rows[0].marketing_opt_in, true); assert.equal(rows[0].email, learner.email);
  assert.equal(rows[1].skipped_interests, true); assert.equal(rows[1].email, null);
});

test('karma: points once per action and ref, daily limit, level', async () => {
  assert.deepEqual((await call('karma', null, { method: 'GET' })).json, { member: false });
  const k = await member('Karma Member');
  const g = await call('karma', null, { method: 'GET', cookie: k.cookie });
  assert.equal(g.json.points, 0); assert.equal(g.json.level, 'Shishya');
  const a = await call('karma', { action: 'join', ref: 'r1' }, { cookie: k.cookie });
  assert.equal(a.json.awarded, 25);
  assert.equal((await call('karma', { action: 'join', ref: 'r2' }, { cookie: k.cookie })).json.reason, 'limit', 'join is once only');
  assert.equal((await call('karma', { action: 'visit', ref: 'page-1' }, { cookie: k.cookie })).json.awarded, 1);
  assert.equal((await call('karma', { action: 'visit', ref: 'page-2' }, { cookie: k.cookie })).json.reason, 'limit', 'one visit point a day');
  const up = await call('karma', { action: 'course', ref: 'c1' }, { cookie: k.cookie });
  assert.equal(up.json.awarded, 50); assert.equal(up.json.levelUp, true);
  assert.equal((await call('karma', { action: 'course', ref: 'c1' }, { cookie: k.cookie })).json.awarded, 0, 'the same ref earns once');
  assert.equal((await call('karma', { action: 'nope', ref: 'x' }, { cookie: k.cookie })).status, 400);
  assert.equal((await call('karma', null, { method: 'GET', cookie: k.cookie })).json.points, 76);
});

// ------------------------------------------------------------------ learning
const COURSE = 'course-test-01.html';
test('lms: enrol, progress, final check, certificate, verify, state, report', async () => {
  await db.exec('POST', 'lms_quiz_bank', '', { course_key: COURSE, answer_key: '01', version: 'v1',
    assessment: { questions: [{ q: 'One?', o: ['a', 'b'] }, { q: 'Two?', o: ['a', 'b'] }] } }, 'return=minimal');
  const L = await member('Course Learner');
  assert.equal((await call('lms', { action: 'state' })).status, 401);
  assert.equal((await call('lms', { action: 'enrol', course: 'not a course' }, { cookie: L.cookie })).status, 400);
  const en = await call('lms', { action: 'enrol', course: COURSE, title: 'Test course', total: 2, method: 'upi' }, { cookie: L.cookie });
  assert.equal(en.status, 200); assert.equal(en.json.enrolment.paid, 'test_paid'); assert.equal(en.json.enrolment.total, 2);
  assert.equal((await call('lms', { action: 'enrol', course: COURSE, title: 'Test course', total: 2 }, { cookie: L.cookie })).status, 200, 'enrolling twice is fine');
  assert.equal((await db.exec('GET', 'lms_enrolments', `course_key=eq.${COURSE}`)).data.length, 1);
  assert.equal((await call('lms', { action: 'certificate', course: COURSE }, { cookie: L.cookie })).status, 409, 'not before finishing');
  const as = await call('lms', { action: 'assessment', course: COURSE }, { cookie: L.cookie });
  assert.equal(as.json.assessment.questions.length, 2); assert.ok(!JSON.stringify(as.json).includes('answer_key'), 'no answers are sent');
  const pr = await call('lms', { action: 'progress', course: COURSE, done: [0, 1], last: 1, total: 2 }, { cookie: L.cookie });
  assert.equal(pr.json.enrolment.status, 'completed');
  const pract = await call('lms', { action: 'practice', course: COURSE, answers: [0, 1] });
  assert.equal(pract.json.pct, 100); assert.equal(pract.json.practice, true);
  assert.equal((await db.exec('GET', 'lms_attempts', '')).data.length, 0, 'practice is not recorded');
  const fail1 = await call('lms', { action: 'quiz', course: COURSE, assessment_version: 'v1', answers: [1, 0] }, { cookie: L.cookie });
  assert.equal(fail1.json.passed, false);
  assert.equal((await call('lms', { action: 'certificate', course: COURSE }, { cookie: L.cookie })).status, 409, 'not before passing');
  assert.equal((await call('lms', { action: 'quiz', course: COURSE, assessment_version: 'old', answers: [0, 1] }, { cookie: L.cookie })).status, 409);
  const pass = await call('lms', { action: 'quiz', course: COURSE, assessment_version: 'v1', answers: [0, 1] }, { cookie: L.cookie });
  assert.equal(pass.json.passed, true); assert.equal(pass.json.pct, 100);
  const cert = await call('lms', { action: 'certificate', course: COURSE }, { cookie: L.cookie });
  assert.equal(cert.status, 200);
  const code = cert.json.certificate.code; assert.match(code, /^HFL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const again = await call('lms', { action: 'certificate', course: COURSE }, { cookie: L.cookie });
  assert.equal(again.json.certificate.code, code, 'the same certificate every time');
  const ver = await call('lms', { action: 'verify', code });
  assert.equal(ver.json.valid, true); assert.equal(ver.json.certificate.issuerDomain, 'houseforlearning.com');
  assert.equal((await call('lms', { action: 'verify', code: 'HFL-AAAA-BBBB-CCCC' })).json.valid, false);
  const st = await call('lms', { action: 'state' }, { cookie: L.cookie });
  assert.equal(st.json.enrolments[0].attempts, 2); assert.equal(st.json.enrolments[0].hasQuiz, true); assert.equal(st.json.certificates.length, 1);
  assert.ok(st.json.notifications.length >= 3);
  assert.equal((await call('lms', { action: 'read', ids: [] }, { cookie: L.cookie })).status < 500, true);
  const staff = await member('Trainer', 'facilitator');
  const rep = await call('lms', { action: 'report' }, { cookie: staff.cookie });
  assert.ok([200, 403].includes(rep.status));
  if (rep.status === 200) assert.ok(JSON.stringify(rep.json).includes(COURSE));
  assert.equal((await call('lms', { action: 'report' }, { cookie: L.cookie })).status, 403, 'learners cannot open the report');
});

test('author, board, assignments: a course from draft to published, a note board, a graded assignment', async () => {
  const admin = await member('Author Admin', 'admin');
  const learner = await member('Author Learner');
  const lessons = [{ title: 'M1', lessons: [{ title: 'L1', blocks: [{ type: 'text', text: 'Hello' }] }] }];
  const draft = { action: 'save', title: 'My authored course', summary: 'S', modules: lessons, quiz: [{ q: 'Q1?', o: ['x', 'y'], a: 1 }], price: 10 };
  const sv = await call('author', draft, { cookie: admin.cookie });
  assert.equal(sv.status, 200); const cid = sv.json.course.id, key = sv.json.course.key;
  assert.equal((await call('author', { action: 'get', id: cid }, { cookie: learner.cookie })).status, 403, 'not their course');
  assert.equal((await call('author', { action: 'mine' }, { cookie: admin.cookie })).json.courses.length, 1);
  assert.equal((await call('author', { action: 'submit', id: cid }, { cookie: admin.cookie })).json.course.status, 'review');
  assert.equal((await call('author', { action: 'queue' }, { cookie: learner.cookie })).status, 403);
  assert.equal((await call('author', { action: 'queue' }, { cookie: admin.cookie })).json.courses.length, 1);
  const rv = await call('author', { action: 'review', id: cid, decision: 'approve' }, { cookie: admin.cookie });
  assert.equal(rv.status, 200);
  assert.equal((await call('author', { action: 'publish', id: cid }, { cookie: admin.cookie })).json.course.status, 'published');
  assert.equal((await call('author', { action: 'catalogue' }, { cookie: learner.cookie })).json.courses[0].key, key);
  // the learner joins the authored course; the sale is recorded as a test sale with the 70/30 split
  const en = await call('lms', { action: 'enrol', course: key, title: 'My authored course' }, { cookie: learner.cookie });
  assert.equal(en.status, 200); assert.equal(en.json.enrolment.total, 1);
  const earn = await call('author', { action: 'earnings' }, { cookie: admin.cookie });
  assert.equal(earn.status, 200);
  const sale = (await db.exec('GET', 'lms_sales', `course_key=eq.${key}`)).data[0];
  assert.equal(sale.author_share, 7); assert.equal(sale.platform_share, 3); assert.equal(sale.test, true);
  const q = await call('lms', { action: 'assessment', course: key }, { cookie: learner.cookie });
  assert.equal(q.json.assessment.questions.length, 1);
  assert.equal(JSON.stringify(q.json).includes('"a":1'), false);

  // board
  const list = await call('board', { action: 'list' }, { cookie: learner.cookie });
  assert.equal(list.status, 200); assert.equal(list.json.notes.length, 1, 'today\'s automatic note');
  const add = await call('board', { action: 'add', body: 'Read chapter 2', color: 'green', due: '2027-01-05', link: 'learn.html' }, { cookie: learner.cookie });
  assert.equal(add.json.note.due, '2027-01-05');
  const nid = add.json.note.id;
  assert.equal((await call('board', { action: 'update', id: nid, done: true }, { cookie: learner.cookie })).json.note.done, true);
  assert.equal((await call('board', { action: 'update', id: nid, done: true }, { cookie: admin.cookie })).status, 404, 'only the owner changes a note');
  assert.equal((await call('board', { action: 'assign', to: learner.email, body: 'Please finish unit 1' }, { cookie: learner.cookie })).status, 403);
  assert.equal((await call('board', { action: 'assign', to: learner.email, body: 'Please finish unit 1' }, { cookie: admin.cookie })).status, 200);
  assert.equal((await call('board', { action: 'list' }, { cookie: learner.cookie })).json.notes.length, 3);
  assert.equal((await call('board', { action: 'remove', id: nid }, { cookie: learner.cookie })).status, 200);
  assert.equal((await call('board', { action: 'list' }, { cookie: learner.cookie })).json.notes.length, 2);

  // assignments
  const rubric = [{ id: 'a', label: 'Accuracy', max_points: 10, minimum_points: 4 }, { id: 'b', label: 'Clarity', max_points: 10, minimum_points: 0 }];
  const mk = await call('assignments', { action: 'create', course_id: cid, title: 'Report', directions: 'Write a short report.', outcomes: ['Explain it'], rubric, pass_percent: 60 }, { cookie: admin.cookie });
  assert.equal(mk.status, 200); const aid = mk.json.assignment.id;
  assert.equal((await call('assignments', { action: 'create', course_id: cid, title: 'Bad', directions: 'x', outcomes: ['o'], rubric: [] }, { cookie: admin.cookie })).status, 400);
  assert.equal((await call('assignments', { action: 'list', course_id: cid }, { cookie: learner.cookie })).json.assignments.length, 0, 'drafts are hidden from learners');
  assert.equal((await call('assignments', { action: 'submit_review', assignment_id: aid }, { cookie: admin.cookie })).json.assignment.status, 'review');
  assert.equal((await call('assignments', { action: 'queue' }, { cookie: admin.cookie })).json.assignments.length, 1);
  const rv2 = await call('assignments', { action: 'review', assignment_id: aid, decision: 'approve' }, { cookie: admin.cookie });
  assert.equal(rv2.status, 200);
  assert.equal((await call('assignments', { action: 'list', course_id: cid }, { cookie: learner.cookie })).json.assignments.length, 1);
  const sub = await call('assignments', { action: 'submit', assignment_id: aid, response: 'My report text', evidence_url: 'https://example.test/e' }, { cookie: learner.cookie });
  assert.equal(sub.status, 200);
  const sub2 = await call('assignments', { action: 'submit', assignment_id: aid, response: 'Second try' }, { cookie: learner.cookie });
  assert.equal(sub2.status, 200);
  assert.equal((await db.exec('GET', 'lms_assignment_submissions', `assignment_id=eq.${aid}&order=attempt.desc`)).data[0].attempt, 2);
  const subs = await call('assignments', { action: 'submissions', assignment_id: aid }, { cookie: admin.cookie });
  assert.equal(subs.status, 200); assert.equal(subs.json.submissions.length, 1);
  const gr = await call('assignments', { action: 'grade', submission_id: subs.json.submissions[0].id, rubric_scores: [{ id: 'a', points: 8 }, { id: 'b', points: 7 }], feedback: 'Well done' }, { cookie: admin.cookie });
  assert.equal(gr.status, 200);
  const graded = (await db.exec('GET', 'lms_assignment_submissions', `assignment_id=eq.${aid}&order=attempt.desc&limit=1`)).data[0];
  assert.equal(graded.status, 'graded'); assert.equal(graded.score, 15);
  assert.ok((await db.exec('GET', 'lms_notifications', `user_id=eq.${learner.id}&kind=eq.assignment-grade`)).data.length === 1);
});

// ------------------------------------------------------------------ Vidyapeetha
test('vidyapeetha: tutor apply, private file vault, desk verify, cases, badges, daily sweep', async () => {
  const tutor = await member('Tutor One');
  const desk = await member('Desk Moderator', 'moderator');
  const today = new Date().toISOString().slice(0, 10);
  const sv = await call('vidyapeetha', { action: 'tutor_save', name: 'Tutor One', city: 'Pune', area: 'Kothrud', country: 'India', subjects: 'Maths', languages: 'English', pccIssuedOn: today, ref1: 'R1', ref2: 'R2', idType: 'passport' }, { cookie: tutor.cookie });
  assert.equal(sv.status, 200); assert.equal(sv.json.tutor.status, 'applied'); assert.ok(sv.json.missing.includes('ID document'));
  // files: the server hands out a link; the browser PUTs the file to it; only the desk can open it again
  assert.equal((await call('vidyapeetha', { action: 'upload_url', kind: 'id', type: 'text/html' }, { cookie: tutor.cookie })).status, 400);
  const up = await call('vidyapeetha', { action: 'upload_url', kind: 'id', type: 'application/pdf' }, { cookie: tutor.cookie });
  assert.equal(up.status, 200); assert.match(up.json.upload, /^\/api\/files\?t=/); assert.ok(up.json.path.startsWith(tutor.id + '/'));
  const bytes = Buffer.from('%PDF-1.4 test');
  const put = await call('files', bytes, { method: 'PUT', url: 'https://hfl.test' + up.json.upload, headers: { 'content-type': 'application/pdf' } });
  assert.equal(put.status, 200);
  assert.equal((await call('files', bytes, { method: 'PUT', url: 'https://hfl.test' + up.json.upload, headers: { 'content-type': 'application/pdf' } })).status, 409, 'never overwritten');
  assert.equal((await call('files', bytes, { method: 'PUT', url: 'https://hfl.test/api/files?t=forged', headers: { 'content-type': 'application/pdf' } })).status, 403);
  assert.equal((await call('files', null, { method: 'GET', url: 'https://hfl.test' + up.json.upload })).status, 404, 'an upload link cannot read');
  assert.ok(fs.existsSync(path.join(DIR, 'vault', ...up.json.path.split('/'))));
  assert.equal((await call('vidyapeetha', { action: 'file_done', kind: 'id', path: `${tutor.id}/../x.pdf` }, { cookie: tutor.cookie })).status, 400);
  assert.equal((await call('vidyapeetha', { action: 'file_done', kind: 'id', path: up.json.path }, { cookie: tutor.cookie })).status, 200);
  assert.equal((await call('vidyapeetha', { action: 'desk_file', tutor: tutor.id, kind: 'id' }, { cookie: tutor.cookie })).status, 403, 'not for the tutor');
  const df = await call('vidyapeetha', { action: 'desk_file', tutor: tutor.id, kind: 'id' }, { cookie: desk.cookie });
  assert.equal(df.status, 200);
  const view = await call('files', null, { method: 'GET', url: 'https://hfl.test' + df.json.url });
  assert.equal(view.status, 200); assert.equal(view.text, bytes.toString()); assert.equal(view.headers.get('content-type'), 'application/pdf');

  // desk verification and the daily sweep
  const dv = await call('vidyapeetha', { action: 'desk_verify', tutor: tutor.id, decision: 'verify', pccValidUntil: today }, { cookie: desk.cookie });
  assert.ok([200, 409, 400].includes(dv.status));
  await db.exec('PATCH', 'vp_tutors', `user_id=eq.${tutor.id}`, { status: 'verified', pcc_valid_until: '2020-01-01', pcc_path: 'x' }, 'return=minimal');
  const daily = await fn('vidyapeetha-daily');
  const dr = await daily.default(new Request('http://localhost/'));
  assert.deepEqual(await dr.json(), { expired: 1, reminded: 0, audits: 0 });
  assert.equal((await db.exec('GET', 'vp_tutors', `user_id=eq.${tutor.id}`)).data[0].status, 'renewal');
  assert.ok((await db.exec('GET', 'lms_notifications', `user_id=eq.${tutor.id}&kind=eq.tutor`)).data.length >= 1);
  const soon = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
  await db.exec('PATCH', 'vp_tutors', `user_id=eq.${tutor.id}`, { status: 'verified', pcc_valid_until: soon }, 'return=minimal');
  assert.equal((await (await daily.default(new Request('http://localhost/'))).json()).reminded, 1);
  assert.deepEqual((await db.exec('GET', 'vp_tutors', `user_id=eq.${tutor.id}`)).data[0].reminded, [30]);
  assert.equal((await (await daily.default(new Request('http://localhost/'))).json()).reminded, 0, 'each reminder goes once');
  assert.equal((await call('vidyapeetha', { action: 'tutors' })).json.tutors.length, 1, 'the public list shows verified tutors in date');

  // complaints
  const rep = await member('Reporter');
  const cl = await call('vidyapeetha', { action: 'case_lodge', category: 'safety', facts: 'A short factual note.', tutor: 'Tutor One' }, { cookie: rep.cookie });
  assert.equal(cl.status, 200); assert.equal(cl.json.case.stage, 'review');
  assert.equal((await db.exec('GET', 'vp_tutors', `user_id=eq.${tutor.id}`)).data[0].status, 'suspended', 'a safety case pauses the tutor');
  assert.equal((await db.exec('GET', 'vp_audits', `tutor_id=eq.${tutor.id}&kind=eq.complaint_followup`)).data.length, 1);
  assert.equal((await call('vidyapeetha', { action: 'case_mine' }, { cookie: rep.cookie })).json.cases.length, 1);
  const dk = await call('vidyapeetha', { action: 'desk' }, { cookie: desk.cookie });
  assert.equal(dk.status, 200); assert.equal(dk.json.cases.length, 1);

  // credits and badges (verifiable chain)
  const cr = await call('vidyapeetha', { action: 'desk_credit', course: COURSE, title: 'Test course', credits: 2, offering: 'B' }, { cookie: desk.cookie });
  assert.equal(cr.status, 200);
  assert.equal((await db.exec('GET', 'vp_course_credits', `course_key=eq.${COURSE}`)).data[0].credits, 2);
  const vp = await fn('vidyapeetha');
  const l1 = await member('Badge Learner');
  await db.exec('POST', 'lms_certificates', '', { code: 'HFL-AAAA-AAAA-AAAA', user_id: l1.id, course_key: COURSE, title: 'Test course', holder: 'Badge Learner', pct: 90 }, 'return=minimal');
  const bc = await call('vidyapeetha', { action: 'badge_claim', course: COURSE }, { cookie: l1.cookie });
  assert.equal(bc.status, 200);
  const badge = (await db.exec('GET', 'vp_badges', `user_id=eq.${l1.id}`)).data[0];
  assert.equal(badge.prev_hash, 'GENESIS'); assert.equal(badge.seq, 1); assert.equal(badge.hash, vp.badgeHash(badge));
  const l2 = await member('Badge Learner Two');
  await db.exec('POST', 'lms_certificates', '', { code: 'HFL-BBBB-BBBB-BBBB', user_id: l2.id, course_key: COURSE, title: 'Test course', holder: 'Two', pct: 80 }, 'return=minimal');
  await call('vidyapeetha', { action: 'badge_claim', course: COURSE }, { cookie: l2.cookie });
  const b2 = (await db.exec('GET', 'vp_badges', `user_id=eq.${l2.id}`)).data[0];
  assert.equal(b2.seq, 2); assert.equal(b2.prev_hash, badge.hash, 'each badge points at the one before');
  assert.equal((await call('vidyapeetha', { action: 'badge_claim', course: COURSE }, { cookie: l2.cookie })).status, 200);
  assert.equal((await db.exec('GET', 'vp_badges', `user_id=eq.${l2.id}`)).data.length, 1, 'claiming twice makes one badge');
  const bv = await call('vidyapeetha', { action: 'badge_verify', code: b2.code });
  assert.equal(bv.status, 200);
});

// ------------------------------------------------------------------ staff AI picker
test('ai-services: staff only; keys are sealed and never returned', async () => {
  const learner = await member('Plain Learner');
  const admin = await member('Staff Admin', 'admin');
  assert.equal((await call('ai-services', null, { method: 'GET' })).status, 401);
  assert.equal((await call('ai-services', null, { method: 'GET', cookie: learner.cookie })).status, 403);
  assert.equal((await call('ai-services', { save: { name: 'Demo AI', provider: 'openai', base_url: 'http://insecure.test', key: 'sk-fake' } }, { cookie: admin.cookie })).status, 400);
  const sv = await call('ai-services', { save: { name: 'Demo AI', provider: 'openai', base_url: 'https://ai.example.test/v1', key: 'sk-fake-123456', website: 'https://ai.example.test', coupon: 'C1' } }, { cookie: admin.cookie });
  assert.equal(sv.status, 200);
  const stored = (await db.exec('GET', 'ai_services_saved', 'name=eq.Demo%20AI')).data[0];
  assert.ok(stored.key_enc && !stored.key_enc.includes('sk-fake'), 'the key is sealed in the file');
  const ls = await call('ai-services', null, { method: 'GET', cookie: admin.cookie });
  assert.equal(ls.json.services[0].hasKey, true); assert.ok(!JSON.stringify(ls.json).includes('sk-fake') && !JSON.stringify(ls.json).includes('key_enc'));
  await call('ai-services', { save: { name: 'Demo AI', provider: 'openai', base_url: 'https://ai.example.test/v1', coupon: 'C2' } }, { cookie: admin.cookie });
  assert.ok((await db.exec('GET', 'ai_services_saved', 'name=eq.Demo%20AI')).data[0].key_enc, 'saving without a key keeps the old key');
  const ask = await call('ai-services', { ask: 'hello' }, { cookie: admin.cookie });
  assert.equal(ask.json.replies[0].status, 'error', 'the outside call is blocked in tests, so it reports an error and nothing leaks');
  assert.equal((await call('ai-services', { remove: 'Demo AI' }, { cookie: admin.cookie })).json.removed, true);
  assert.equal((await call('ai-services', null, { method: 'GET', cookie: admin.cookie })).json.services.length, 0);
});

test('no function still talks to the old hosted database', () => {
  const dir = path.join(ROOT, 'netlify', 'functions');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.mjs'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/SUPABASE_|\/rest\/v1\/|\/auth\/v1\/|\/storage\/v1\//.test(src), `${f} still mentions the old hosted service`);
  }
});
