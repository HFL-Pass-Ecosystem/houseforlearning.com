import test from 'node:test'; import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { offerFor } from '../netlify/functions/_ajan_offer.mjs';
const js = readFileSync('site/ajan-sns/core/core.js', 'utf8');
test('offer is disabled by default on the core page', () => { assert.match(js, /AJAN_HANDOFF_OFFER === true/); assert.doesNotMatch(js, /AJAN_HANDOFF_OFFER = true/); });
test('the request link resolves to a file in the build', async () => { const { existsSync } = await import('node:fs'); assert.ok(existsSync('site/ajan-sns/ask-a-person/index.html')); assert.ok(existsSync('site/ajan-sns/ask-a-person/handoff-request.mjs')); assert.match(js, /'\.\.\/ask-a-person\/'/); });
test('no unverified recording or delivery promises on visitor pages', () => { const all = js + readFileSync('site/ajan-sns/ask-a-person/index.html', 'utf8') + readFileSync('site/ajan-sns/ask-a-person/handoff-request.mjs', 'utf8'); assert.doesNotMatch(all, /not recorded|will read it|read by a person|will be passed|passed to our team/); });
test('a visitor can ask for a person after an unhelpful answer', () => { assert.match(js, /If this did not help, you can ask our team/); });
test('the form is opened only by a button press, never automatically', () => { assert.match(js, /b\.onclick = function \(\) \{ window\.location\.href = '\.\.\/ask-a-person\/'; \}/); });
test('offer logic: off unless enabled, shown only when unresolved', () => {
  assert.equal(offerFor({ unresolved: true }).show, false);
  assert.equal(offerFor({ unresolved: true, enabled: true }).show, true);
  assert.equal(offerFor({ enabled: true }).show, false); });
test('offer text makes no time promise and states no recording', () => { const t = offerFor({ unresolved: true, enabled: true }).text; assert.doesNotMatch(t, /minute|hour/i); assert.match(t, /not recorded/); });
