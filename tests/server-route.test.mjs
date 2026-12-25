import test from 'node:test'; import assert from 'node:assert';
import { resolveRecipient, handleRequest, SERVER_ROUTES } from '../drafts/ajan-handoff-request/server-route.mjs';
const good = { site: 'houseforlearning.com', name: 'Test Person', email: 'test@example.com', topic: 'Support item', message: 'Synthetic.', consent: true };
const deps = () => { const c = { save: [], notify: [] }; return { c, deps: { save: async (t, r) => { c.save.push(r); return { status: 200 }; }, notify: async (to, s, l) => { c.notify.push(to); } } }; };
test('mapped sites resolve to the owner-chosen mailbox', () => {
  assert.equal(resolveRecipient('houseforlearning.com'), 'hfl.ceo@hfl-pass.com');
  assert.equal(resolveRecipient('avyramicrosystems.com'), 'promoters@avyramicrosystems.com');
  assert.equal(resolveRecipient('yantra.avyramicrosystems.com'), 'promoters@avyramicrosystems.com'); });
test('unknown site fails closed', () => { assert.equal(resolveRecipient('evil.example'), null); assert.equal(resolveRecipient('__proto__'), null); assert.equal(resolveRecipient('constructor'), null); });
test('client-supplied recipient is ignored', async () => { const d = deps();
  const r = await handleRequest({ ...good, to: 'attacker@example.com', recipient: 'attacker@example.com', cc: 'x@example.com' }, d.deps);
  assert.ok(r.ok); assert.deepEqual(d.c.notify, ['hfl.ceo@hfl-pass.com']); });
test('unknown site is refused and nothing is saved or sent', async () => { const d = deps();
  const r = await handleRequest({ ...good, site: 'evil.example' }, d.deps); assert.equal(r.ok, false); assert.equal(d.c.save.length, 0); assert.equal(d.c.notify.length, 0); });
test('verified alert gives the saved message; provider acceptance without an id is not verified', async () => {
  const ok = await handleRequest(good, { save: async () => ({ status: 200 }), notify: async () => ({ sent: true }) }); assert.equal(ok.status, 'saved-and-alerted');
  const unverified = await handleRequest(good, { save: async () => ({ status: 200 }), notify: async () => ({ sent: false, providerAccepted: true }) }); assert.equal(unverified.status, 'saved-alert-failed'); assert.match(unverified.message, /could not send an alert/); });
test('an unconfigured notification is reported, not shown as sent', async () => { const r = await handleRequest(good, { save: async () => ({ status: 200 }), notify: async () => ({ sent: false, reason: 'not-configured' }) }); assert.equal(r.status, 'saved-alert-failed'); assert.equal(r.reason, 'not-configured'); assert.doesNotMatch(r.message, /passed to|will read|sent to our team/); });
test('a throwing notifier still saves and reports failure', async () => { const r = await handleRequest(good, { save: async () => ({ status: 200 }), notify: async () => { throw new Error('x'); } }); assert.equal(r.status, 'saved-alert-failed'); });
test('a failed save sends no notice', async () => { const c = { notify: 0 };
  const r = await handleRequest(good, { save: async () => ({ status: 502 }), notify: async () => { c.notify++; } }); assert.equal(r.ok, false); assert.equal(c.notify, 0); });
test('the route table is frozen', () => { assert.throws(() => { 'use strict'; SERVER_ROUTES['x.example'] = 'y'; }); });
