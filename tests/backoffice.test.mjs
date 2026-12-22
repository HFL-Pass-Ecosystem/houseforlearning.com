import test from 'node:test';
import assert from 'node:assert/strict';
import { noteFault, sendRound, settings, sign } from '../netlify/functions/_backoffice.mjs';

const KEY = 'test-key-test-key-test-key-1';
const env = { BACKOFFICE_URL: 'https://members.example/api/backoffice/in', BACKOFFICE_KEY: KEY, SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_KEY: 'sb_secret_x' };
const T = '2026-12-01T10:00:00+00:00';

test('stays off without a full https address and a long key', () => {
  assert.equal(settings({ ...env, BACKOFFICE_KEY: 'short' }), null);
  assert.equal(settings({ ...env, BACKOFFICE_URL: 'http://members.example/x' }), null);
  assert.ok(settings(env));
});

test('sends signed lines without personal details, once, and again only when something changed', async () => {
  const db = {
    messages: Array.from({ length: 1001 }, (_, i) => ({ ref: 'M-' + i, created_at: T, status: 'new' })),
    members: [{ id: 'person-uuid-1', created_at: T, plan: 'free' }],
    lms_certificates: [{ code: 'SECRET-CODE', course_key: 'a.html', issued_at: T }],
    lms_sales: [{ id: 's1', course_key: 'a.html', price_usd: 12.5, created_at: T }],
  };
  const asked = [], posts = [];
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url);
    if (u.host === 'db.example') {
      asked.push(decodeURIComponent(u.search) + u.pathname);
      const rows = db[u.pathname.split('/').pop()];
      if (!rows) return new Response('{}', { status: 404 });
      const from = Number(u.searchParams.get('offset'));
      return new Response(JSON.stringify(rows.slice(from, from + 1000)), { status: 200 });
    }
    assert.equal(o.headers['X-BO-Sign'], sign(KEY, o.headers['X-BO-Time'], o.body));
    posts.push(JSON.parse(o.body));
    return new Response('{"ok":true}', { status: 200 });
  };
  try {
    assert.equal(await sendRound(env), 1005);
    assert.equal(posts.length, 2);
    assert.deepEqual(posts[1].control, { form: { '': [1001, 0] }, account: { '': [1, 0] }, cert: { '': [1, 0] }, pay: { USD: [1, 1250] }, ledger: { USD: [1, 1250] } });
    assert.doesNotMatch(JSON.stringify(posts), /person-uuid|SECRET-CODE/);
    assert.ok(asked.every((q) => !/name|email|message[^s]|holder|facts|comment|buyer|user_id/.test(q.split('/rest')[0])));
    assert.ok(asked.some((q) => q.includes('test=is.false') && q.includes('lms_sales')));
    assert.equal(await sendRound(env), 0);
    assert.equal(posts.length, 2);
    db.messages[3].status = 'closed';
    assert.equal(await sendRound(env), 1);
    assert.equal(posts[2].records[0].status, 'closed');
    // IC-NFR-05: each fault of ours is sent once, without private parts of the address, and stays waiting while the back office is away
    for (const [code, address] of [[500, '/api/reset-abc12345?token=hush'], [503, '/api/auth'], [404, '/none'], [502, '/api/lms']]) noteFault(code, address);
    const good = globalThis.fetch;
    globalThis.fetch = async (url, o) => (new URL(url).host === 'db.example' ? good(url, o) : new Response('', { status: 500 }));
    await assert.rejects(sendRound(env));
    globalThis.fetch = good;
    assert.equal(await sendRound(env), 2);
    assert.deepEqual(posts[3].records.map((r) => [r.kind, r.status, r.what]), [['fault', '500', '/api/code'], ['fault', '502', '/api/lms']]);
    assert.equal(posts[3].faults, true);
    assert.equal(posts[3].control.fault, undefined);
    assert.equal(await sendRound(env), 0);
  } finally { globalThis.fetch = oldFetch; }
});
