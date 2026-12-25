import test from 'node:test'; import assert from 'node:assert';
import { deploymentSite, notifyForSite } from '../drafts/ajan-handoff-request/notify-to.mjs';
import { offerFor, OFFER_ENABLED_DEFAULT } from '../drafts/ajan-handoff-request/handoff-offer.mjs';
import { readFileSync } from 'node:fs';
const mockFetch = () => { const c = { calls: [] }; return { c, fn: async (url, opt) => { c.calls.push({ url, body: JSON.parse(opt.body) }); return { ok: true }; } }; };
test('deployment identity maps to the owner-chosen mailbox', async () => { const m = mockFetch();
  const r = await notifyForSite('S', ['x'], { fetchFn: m.fn, apiKey: 'k', env: { SITE_IDENTITY: 'houseforlearning.com' } });
  assert.equal(r.sent, true); assert.deepEqual(m.c.calls[0].body.to, ['hfl.ceo@hfl-pass.com']); });
test('a spoofed Host header cannot change the recipient', async () => { const m = mockFetch();
  const req = { headers: { get: (k) => (k === 'host' ? 'evil.example' : null) } }; // the host is not passed in at all
  await notifyForSite('S', ['x'], { fetchFn: m.fn, apiKey: 'k', env: { SITE_IDENTITY: 'avyramicrosystems.com' } });
  assert.deepEqual(m.c.calls[0].body.to, ['promoters@avyramicrosystems.com']); assert.ok(req); });
test('missing or unknown deployment identity fails closed with no call', async () => { const m = mockFetch();
  assert.equal((await notifyForSite('S', ['x'], { fetchFn: m.fn, apiKey: 'k', env: {} })).reason, 'unknown-site');
  assert.equal((await notifyForSite('S', ['x'], { fetchFn: m.fn, apiKey: 'k', env: { SITE_IDENTITY: 'evil.example' } })).reason, 'unknown-site');
  assert.equal((await notifyForSite('S', ['x'], { fetchFn: m.fn, apiKey: 'k', env: { SITE_IDENTITY: 'constructor' } })).reason, 'unknown-site');
  assert.equal(m.c.calls.length, 0); });
test('no key means no call', async () => { const m = mockFetch(); assert.equal((await notifyForSite('S', ['x'], { fetchFn: m.fn, apiKey: '', env: { SITE_IDENTITY: 'hfl-pass.com' } })).reason, 'not-configured'); assert.equal(m.c.calls.length, 0); });
test('network error is caught', async () => { const r = await notifyForSite('S', ['x'], { fetchFn: async () => { throw new Error('down'); }, apiKey: 'k', env: { SITE_IDENTITY: 'hfl-pass.com' } }); assert.equal(r.reason, 'network'); });
test('identity parsing rejects lookalikes', () => { assert.equal(deploymentSite({ SITE_IDENTITY: 'houseforlearning.com.evil.example' }), null); });
test('preview button is hidden unless enabled', () => { const h = readFileSync('drafts/ajan-handoff-request/preview-button.html', 'utf8'); assert.match(h, /id="ask-person" hidden/); assert.match(h, /=== true/); });
test('handoff offer is off by default and never auto-opens the form', () => {
  assert.equal(OFFER_ENABLED_DEFAULT, false);
  assert.equal(offerFor({ unresolved: true }).show, false);
  assert.equal(offerFor({ unresolved: true, enabled: true }).show, true);
  assert.equal(offerFor({ unresolved: true, enabled: true }).openForm, false);
  assert.equal(offerFor({ declined: true, enabled: true, consentGiven: true }).openForm, true);
  assert.equal(offerFor({ enabled: true }).show, false); });
