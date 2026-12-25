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
