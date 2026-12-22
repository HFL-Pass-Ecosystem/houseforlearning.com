// The contact, partner and service forms must reach the staff desk when the database is not set up.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import messages from '../netlify/functions/messages.mjs';

let sent, answer;
beforeEach(() => {
  for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'STAFF_DESK_URL', 'RESEND_API_KEY', 'AHFL_PLATFORM_URL', 'SITE_ORIGIN']) delete process.env[k];
  sent = []; answer = () => Response.json({ ok: true, reference: `HFL-TEST-${sent.length}` });
  globalThis.fetch = async (url, o) => { sent.push({ url, headers: o.headers, body: JSON.parse(o.body) }); return answer(url); };
});
const post = (b) => messages(new Request('https://www.houseforlearning.com/api/messages', { method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.9, 10.0.0.1' }, body: JSON.stringify(b) }));
const good = { name: 'Test', email: 'test@example.com', topic: 'Courses', message: 'Hello', mobile: '+971 50 000 0000', page: '/contact.html', consent: true };

test('without a database the message goes to the staff desk and its reference is shown', async () => {
  const r = await post(good);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ref, 'HFL-TEST-1');
  assert.match(sent[0].url, /\/_s\/hfl\/api\/help\/contact$/);
  assert.equal(sent[0].headers['X-Forwarded-For'], '203.0.113.9');
  assert.equal(sent[0].body.mobile, '+971 50 000 0000');
  assert.match(sent[0].body.message, /Topic: Courses[\s\S]*Hello/);
});
test('a long message arrives whole, in parts', async () => {
  const message = 'a'.repeat(4990) + 'THE END';
  const r = await post({ ...good, message });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 2);
  assert.ok(sent.every((s) => s.body.message.length <= 4000));
  assert.match(sent[1].body.message, /^\(continues HFL-TEST-1\)/);
});
test('the visitor is told when the desk did not take it', async () => {
  answer = () => Response.json({ ok: false }, { status: 500 });
  assert.equal((await post(good)).status, 502);
});
test('no consent or no email is refused, not sent', async () => {
  assert.equal((await post({ ...good, consent: false })).status, 422);
  assert.equal((await post({ ...good, email: '' })).status, 422);
  assert.equal(sent.length, 0);
});
test('with a working database the desk is not used', async () => {
  process.env.SUPABASE_URL = 'https://db.example'; process.env.SUPABASE_SERVICE_KEY = 'x';
  answer = () => new Response('', { status: 201 });
  assert.equal((await post(good)).status, 200);
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /db\.example/);
});
test('a database that does not answer hands over to the desk', async () => {
  process.env.SUPABASE_URL = 'https://db.example'; process.env.SUPABASE_SERVICE_KEY = 'x';
  answer = (u) => u.includes('db.example') ? new Response('', { status: 500 }) : Response.json({ ok: true, reference: 'HFL-TEST-DESK' });
  assert.equal((await (await post(good)).json()).ref, 'HFL-TEST-DESK');
});
