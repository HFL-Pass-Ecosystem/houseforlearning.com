import test from 'node:test'; import assert from 'node:assert';
import { buildRequest, CONFIG } from '../drafts/ajan-handoff-request/handoff-request.mjs';
const good = { site: 'houseforlearning.com', name: 'Test Person', email: 'test@example.com', topic: 'Call request', message: 'Synthetic test.', consent: true };
test('recording is off by default', () => assert.equal(CONFIG.recording, false));
test('routes each site to the owner-chosen mailbox', () => {
  assert.equal(buildRequest(good).to, 'hfl.ceo@hfl-pass.com');
  assert.equal(buildRequest({ ...good, site: 'avyramicrosystems.com' }).to, 'promoters@avyramicrosystems.com'); });
test('unknown site is refused', () => assert.equal(buildRequest({ ...good, site: 'evil.example' }).ok, false));
test('consent is required', () => assert.match(buildRequest({ ...good, consent: false }).error, /agree/));
test('bad email and missing name are refused', () => { assert.equal(buildRequest({ ...good, email: 'nope' }).ok, false); assert.equal(buildRequest({ ...good, name: '' }).ok, false); });
test('topic must be from the list', () => assert.equal(buildRequest({ ...good, topic: 'Anything' }).ok, false));
test('success promises no reply time', () => { const r = buildRequest(good); assert.ok(r.ok); assert.doesNotMatch(JSON.stringify(r), /minute|hour|immediately within/i); });
test('draft page is not indexed', async () => { const { readFileSync } = await import('node:fs'); assert.match(readFileSync('drafts/ajan-handoff-request/index.html', 'utf8'), /noindex/); });
import { deliver } from '../drafts/ajan-handoff-request/handoff-request.mjs';
const mock = (status = 200) => { const calls = { save: [], notify: [] };
  return { calls, deps: { makeRef: () => 'TEST-1', save: async (t, row) => { calls.save.push([t, row]); return { status }; }, notify: async (to, subj, lines) => { calls.notify.push([to, subj, lines]); } } }; };
test('delivery saves to messages and notifies the mapped mailbox (mocked)', async () => {
  const m = mock(); const r = await deliver({ ...good, site: 'yantra.avyramicrosystems.com' }, m.deps);
  assert.ok(r.ok); assert.equal(m.calls.save[0][0], 'messages'); assert.equal(m.calls.notify[0][0], 'promoters@avyramicrosystems.com'); });
test('a failed save gives the honest failure message and no notice is sent', async () => {
  const m = mock(502); const r = await deliver(good, m.deps); assert.equal(r.ok, false); assert.match(r.error, /could not save/); assert.equal(m.calls.notify.length, 0); });
test('a refused request is never saved or sent', async () => {
  const m = mock(); const r = await deliver({ ...good, consent: false }, m.deps); assert.equal(r.ok, false); assert.equal(m.calls.save.length, 0); assert.equal(m.calls.notify.length, 0); });
