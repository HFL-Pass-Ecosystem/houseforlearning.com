// The visitor count: off until switched on, only our own pages, never a robot or our own checks, and never an error for the visitor.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import hit from '../netlify/functions/hit.mjs';

let sent;
beforeEach(() => {
  process.env.VISITOR_COUNT = 'on'; delete process.env.COUNT_URL; sent = [];
  globalThis.fetch = async (url, o) => { sent.push({ url, ...o }); return new Response(null, { status: 204 }); };
});
const view = (headers = {}, body = JSON.stringify({ p: '/courses.html', r: 'https://www.google.com', w: 390, name: 'x' })) =>
  hit(new Request('https://houseforlearning.com/api/hit', { method: 'POST', body, headers: { host: 'houseforlearning.com', origin: 'https://houseforlearning.com',
    'user-agent': 'Mozilla/5.0 (iPhone) Safari', 'x-forwarded-for': '203.0.113.9, 10.0.0.1', ...headers } }));

test('one page view is handed to the counter, with nothing extra', async () => {
  assert.equal((await view()).status, 204);
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /\/_s\/hfl\/_hit$/);
  assert.deepEqual(JSON.parse(sent[0].body), { p: '/courses.html', r: 'https://www.google.com', u: '', w: 390 });
  assert.equal(sent[0].headers['X-Forwarded-For'], '203.0.113.9');
});
test('off until VISITOR_COUNT=on', async () => { delete process.env.VISITOR_COUNT; assert.equal((await view()).status, 204); assert.equal(sent.length, 0); });
test('robots, our own checks, other sites and broken messages are not counted', async () => {
  for (const ua of ['Googlebot/2.1', 'SiteQualityCheck/1.0', 'Mozilla HeadlessChrome/159', 'AHFL-ONE-sync/1.1', 'curl/8.5.0']) await view({ 'user-agent': ua });
  await view({ origin: 'https://elsewhere.example' });
  await view({ origin: 'null' });
  assert.equal((await view({}, 'not json')).status, 204);
  assert.equal(sent.length, 0);
});
test('a counter that is down never shows the visitor an error', async () => {
  globalThis.fetch = async () => { throw new Error('down'); };
  assert.equal((await view()).status, 204);
});
