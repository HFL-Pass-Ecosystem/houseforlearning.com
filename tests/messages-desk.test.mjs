// The contact service falls back to the staff desk when the site's own database does not take a message.
import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../netlify/functions/messages.mjs';

const send = (body) => handler(new Request('https://houseforlearning.com/api/messages', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.9' }, body: JSON.stringify(body) }));
const msg = { name: 'Test Visitor', email: 'visitor@example.com', topic: 'HFL Energy list', message: '1. Practice kit', consent: true };

function setup(t, answer) {
  for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'SITE_ORIGIN', 'RESEND_API_KEY', 'AHFL_PLATFORM_URL']) delete process.env[k];
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, o) => { calls.push([String(url), o]); return answer(); });
  return calls;
}
const desk = (status, body) => () => new Response(JSON.stringify(body), { status });

test('no database: the message goes to the desk and its reference comes back', async (t) => {
  const calls = setup(t, desk(200, { ok: true, reference: 'HFL-261222-AB12' }));
  const r = await send(msg);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ref: 'HFL-261222-AB12' });
  assert.match(calls[0][0], /\/_s\/hfl\/api\/help\/contact$/);
  assert.equal(calls[0][1].headers['X-Forwarded-For'], '203.0.113.9');
  assert.equal(JSON.parse(calls[0][1].body).message, '[HFL Energy list]\n1. Practice kit');
});
test('desk refuses or is down: the visitor is told it was not saved', async (t) => {
  setup(t, desk(429, { ok: false }));
  assert.equal((await send(msg)).status, 503);
});
test('no consent: nothing leaves this site', async (t) => {
  const calls = setup(t, desk(200, { ok: true, reference: 'x' }));
  assert.equal((await send({ ...msg, consent: false })).status, 503);
  assert.equal(calls.length, 0);
});
test('database works: the desk is not used', async (t) => {
  const calls = setup(t, () => new Response('', { status: 201 }));
  process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_SERVICE_KEY = 'k';
  assert.match((await (await send(msg)).json()).ref, /^MSG-/);
  assert.equal(calls.length, 1);
});
