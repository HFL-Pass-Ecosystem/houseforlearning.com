// Test of the one-time import (tools/import_from_supabase.mjs) with fake source data and a fake network. Nothing real is read.
// Run:  node --test tests/import.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222';
const FAKE_KEY = 'fake-service-key-DO-NOT-LOG-123456';
const VAULT_PATH = `${U1}/pcc-1766000000000.pdf`;

const SOURCE = {
  members: [{ id: U1, created_at: '2026-11-01T08:00:00.123456+00:00', full_name: 'Asha Test', plan: 'free', learning_record: {}, role: 'admin', email: 'asha@hfl.test' },
    { id: U2, created_at: '2026-11-02T08:00:00+00:00', full_name: 'Ben Test', plan: 'free', learning_record: { a: 1 }, role: 'learner', email: 'ben@hfl.test' }],
  messages: [{ id: 7, created_at: '2026-11-03 09:00:00+00', ref: 'MSG-1', name: 'V', email: 'v@hfl.test', topic: 't', message: 'hello', page: '/', site: 'houseforlearning.com', status: 'new' }],
  opinions: [{ id: 3, created_at: '2026-11-03T09:00:00+00:00', ref: 'OP-1', rating: 5, comment: null, page: '/', site: 's' }],
  ajan_consent: [{ id: 1, client_id: 'c'.repeat(32), email: null, terms_version: 'v', adult_professional: true, marketing_opt_in: false, interests: ['api', 'chat'], skipped_interests: false, accepted_at: '2026-11-04T10:00:00+00:00', user_agent: 'UA', extra_column_we_do_not_have: 1 }],
  lms_enrolments: [{ id: '33333333-3333-4333-8333-333333333333', user_id: U2, course_key: 'course-x.html', title: 'X', total: 3, done: [0, 1], last_unit: 1, status: 'active', pay_method: 'bank', pay_ref: null, pay_status: 'test_paid', enrolled_at: '2026-11-05T10:00:00+00:00', updated_at: '2026-11-05T10:00:00+00:00', completed_at: null }],
  lms_certificates: [{ code: 'HFL-AAAA-BBBB-CCCC', user_id: U2, course_key: 'course-x.html', title: 'X', holder: 'Ben Test', pct: 88, issued_at: '2026-11-06T10:00:00+00:00', issuer_key: 'house-for-learning', issuer_name: 'House for Learning', issuer_domain: 'houseforlearning.com' }],
  vp_tutors: [{ user_id: U1, full_name: 'Asha Test', home_visits: false, status: 'verified', pcc_valid_until: '2027-05-01', pcc_path: VAULT_PATH, reminded: [60], created_at: '2026-11-01T08:00:00+00:00', updated_at: '2026-11-01T08:00:00+00:00' }],
  vp_badges: [{ code: 'HB-AAAA-BBBB', seq: 4, user_id: U2, kind: 'course', title: 'X', holder: 'Ben Test', course_key: 'course-x.html', credits: 1, issued_at: '2026-11-07T10:00:00+00:00', prev_hash: 'GENESIS', hash: 'h1', revoked: false }],
};
const USERS = [{ id: U1, email: 'Asha@HFL.test', created_at: '2026-11-01T08:00:00+00:00', email_confirmed_at: '2026-11-01T08:01:00+00:00', user_metadata: { full_name: 'Asha Test' } },
  { id: U2, email: 'ben@hfl.test', created_at: '2026-11-02T08:00:00+00:00', email_confirmed_at: null, user_metadata: {} }];

function fakeFetch(seen) {
  return async (url, init = {}) => {
    const u = new URL(url);
    seen.push(u.pathname);
    const h = init.headers || {};
    assert.equal(h.apikey, FAKE_KEY); // the key goes only to the old service
    const json = (d, extra = {}) => new Response(JSON.stringify(d), { status: 200, headers: { 'content-type': 'application/json', ...extra } });
    if (u.pathname === '/auth/v1/admin/users') return json({ users: u.searchParams.get('page') === '1' ? USERS : [] });
    let m = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
    if (m) { const rows = SOURCE[m[1]] || []; const off = Number(u.searchParams.get('offset') || 0); return json(off ? [] : rows, { 'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}` }); }
    if (u.pathname === '/storage/v1/object/list/vp-vault') {
      const prefix = JSON.parse(init.body).prefix;
      return json(prefix === '' ? [{ name: U1, id: null }] : [{ name: 'pcc-1766000000000.pdf', id: 'f1' }]);
    }
    if (u.pathname === `/storage/v1/object/vp-vault/${U1}/pcc-1766000000000.pdf`) return new Response(Buffer.from('%PDF-1.4 fake'), { status: 200 });
    return new Response('{}', { status: 404 });
  };
}

test('import: counts match, ids kept, dates and lists converted, safe to repeat, key never shown', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hfl-import-'));
  process.env.DATA_DIR = dir;
  const { runImport } = await import(pathToFileURL(path.join(ROOT, 'tools', 'import_from_supabase.mjs')).href);
  const db = await import(pathToFileURL(path.join(ROOT, 'netlify', 'functions', '_db.mjs')).href);
  try {
    const lines = [], seen = [];
    const env = { HFL_OLD_URL: 'https://old.example.test', HFL_OLD_KEY: FAKE_KEY };
    const dry = await runImport({ env, fetchImpl: fakeFetch(seen), log: (l) => lines.push(l), dry: true });
    assert.equal(dry.bad, 0);
    assert.equal((await db.exec('GET', 'members')).data.length, 0, 'a dry run writes nothing');

    const r = await runImport({ env, fetchImpl: fakeFetch(seen), log: (l) => lines.push(l) });
    assert.equal(r.bad, 0, lines.join('\n'));
    for (const row of r.report) if (row.source !== null) assert.equal(row.ours, row.source, row.table);
    const a = (await db.exec('GET', 'auth_users', `id=eq.${U1}`)).data[0];
    assert.equal(a.email, 'asha@hfl.test'); assert.equal(a.confirmed, true); assert.equal(a.password_hash, null);
    assert.equal((await db.exec('GET', 'auth_users', `id=eq.${U2}`)).data[0].confirmed, false);
    assert.equal((await db.exec('GET', 'members', `id=eq.${U1}`)).data[0].role, 'admin');
    assert.equal((await db.exec('GET', 'members', `id=eq.${U1}`)).data[0].created_at, '2026-11-01T08:00:00.123Z', 'dates are made uniform');
    assert.equal((await db.exec('GET', 'messages', 'ref=eq.MSG-1')).data[0].id, 7, 'row numbers are kept');
    assert.deepEqual((await db.exec('GET', 'ajan_consent')).data[0].interests, ['api', 'chat']);
    assert.deepEqual((await db.exec('GET', 'lms_enrolments')).data[0].done, [0, 1]);
    assert.equal((await db.exec('GET', 'lms_certificates', 'code=eq.HFL-AAAA-BBBB-CCCC')).data[0].pct, 88);
    assert.equal((await db.exec('GET', 'vp_badges')).data[0].seq, 4);
    assert.deepEqual((await db.exec('GET', 'vp_tutors')).data[0].reminded, [60]);
    assert.equal(fs.readFileSync(path.join(dir, 'vault', U1, 'pcc-1766000000000.pdf'), 'utf8'), '%PDF-1.4 fake');
    // run it again: nothing doubles
    const again = await runImport({ env, fetchImpl: fakeFetch(seen), log: (l) => lines.push(l) });
    assert.equal(again.bad, 0);
    assert.equal((await db.exec('GET', 'opinions')).data.length, 1);
    assert.ok(again.report.filter((x) => x.newly !== undefined && x.newly !== null).every((x) => x.newly === 0), 'the second run adds nothing');
    assert.ok(!lines.join('\n').includes(FAKE_KEY), 'the key is never printed');
    assert.ok(seen.every((p) => !p.includes(FAKE_KEY)), 'the key is never in an address');
    await assert.rejects(runImport({ env: {}, fetchImpl: fakeFetch([]) }), /HFL_OLD_URL and HFL_OLD_KEY/);
  } finally { db.closeDb(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('import: an imported member can sign in with an emailed code (no password carried over)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hfl-import2-'));
  process.env.DATA_DIR = dir; process.env.SESSION_SECRET = 'test-session-secret-0123456789'; process.env.SITE_ORIGIN = 'https://hfl.test'; process.env.RESEND_API_KEY = 'k';
  const mails = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { if (String(url).startsWith('https://api.resend.com/')) { mails.push(JSON.parse(init.body)); return new Response('{}'); } throw new Error('blocked ' + url); };
  const { runImport } = await import(pathToFileURL(path.join(ROOT, 'tools', 'import_from_supabase.mjs')).href);
  const db = await import(pathToFileURL(path.join(ROOT, 'netlify', 'functions', '_db.mjs')).href);
  try {
    await runImport({ env: { HFL_OLD_URL: 'https://old.example.test', HFL_OLD_KEY: FAKE_KEY }, fetchImpl: fakeFetch([]), log: () => {}, files: false });
    const auth = await import(pathToFileURL(path.join(ROOT, 'netlify', 'functions', 'auth.mjs')).href);
    const post = (b) => auth.default(new Request('https://hfl.test/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }));
    assert.equal((await post({ action: 'login', email: 'asha@hfl.test', password: 'whatever-long-password' })).status, 401, 'no password came across');
    assert.equal((await post({ action: 'magic', email: 'asha@hfl.test' })).status, 200);
    const code = /code[^0-9]*(\d{6})/.exec(mails.at(-1).text)[1];
    const v = await post({ action: 'verify', email: 'asha@hfl.test', code });
    assert.equal(v.status, 200);
    const cookie = v.headers.getSetCookie().find((c) => c.startsWith('hfl_session=')).split(';')[0];
    const me = await auth.default(new Request('https://hfl.test/api/auth', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ action: 'me' }) }));
    assert.equal((await me.json()).name, 'Asha Test');
  } finally { globalThis.fetch = realFetch; db.closeDb(); fs.rmSync(dir, { recursive: true, force: true }); }
});
