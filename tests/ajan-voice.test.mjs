import test from 'node:test'; import assert from 'node:assert';
import { FLOW_CONFIG, start, listen, handoff, close, run } from '../netlify/functions/_ajan_voice.mjs';

test('greeting offers the menu and no recording notice by default', () => {
  const s = start(); assert.match(s.say, /Ajan SNS desk/); assert.match(s.say, /1 for courses/); assert.doesNotMatch(s.say, /recorded/); });
test('recording notice appears only when configured', () => {
  const s = start({ ...FLOW_CONFIG, recordingNotice: 'This conversation may be recorded.' }); assert.match(s.say, /may be recorded/); });
test('a number or a keyword picks the intent', () => {
  assert.equal(listen(start(), '2').intent, 'jobs'); assert.equal(listen(start(), 'I need an exam').intent, 'courses'); });
test('silence is retried, then the alternative is offered', () => {
  let s = start(); s = listen(s, ''); assert.equal(s.retries, 1); assert.match(s.say, /did not hear/);
  s = listen(s, ''); s = listen(s, ''); assert.equal(s.state, 'fallback'); assert.match(s.say, /type your question/); });
test('unrecognised input is retried, not guessed', () => {
  const s = listen(start(), 'purple elephants'); assert.equal(s.intent, undefined); assert.match(s.say, /did not understand/); });
test('asking for a person is honest: no agent, no wait time promised', () => {
  const s = listen(start(), 'I want a real person'); assert.equal(s.state, 'fallback'); assert.match(s.say, /cannot connect you to a person/);
  assert.doesNotMatch(s.say, /minute|second|queue|connecting you now/); });
test('handoff only says connecting when a live route is switched on', () => {
  assert.match(handoff({ ...FLOW_CONFIG, handoffAvailable: true }).say, /connecting you/); });
test('stop closes politely', () => { assert.equal(listen(start(), 'stop').state, 'closed'); assert.match(close().say, /Goodbye/); });
test('a full synthetic conversation runs end to end', () => {
  const r = run(['4', 'please summarise my report', 'stop']); assert.equal(r.final.state, 'closed'); assert.ok(r.transcript.length >= 4); });
