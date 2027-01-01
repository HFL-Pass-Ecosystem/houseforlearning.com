// The Ajan SNS engine: desks and agents, the studios, the library search and the answers of /api/ajan.
// The readers, the pathways, the door-keeper and the worker have test files of their own (ajan-*.test.mjs).
import test, { after } from 'node:test'; import assert from 'node:assert';
process.env.AJAN_REFRESH = 'off'; // the tests use the library as it was built; they do not rebuild it in the background
import { AGENTS, DESKS, route, sentences, keyPoints, actions, facts, parseCsv, runStudio, pickStudio, searchIndex, STUDIOS, LIMITS, answer } from '../netlify/functions/_ajan_core.mjs';
import handler from '../netlify/functions/ajan.mjs';
import { closePool } from '../netlify/functions/_ajan_worker.mjs';
import { docx, xlsx } from './helpers/ajan-fixtures.mjs';

after(() => closePool());
const doc = 'The campus plan must be approved by 15 March 2027. The budget is $2.5 million for the first phase. We should send the quotation to the supplier before the deadline. Students will study electronics in seven levels. Please review the safety checklist first. Then arrange the equipment delivery. Contact ops@example.com for questions.';
const K = { index: [{ t: 'Electronics course', u: '/e', d: 'Learn to build circuits', k: 'circuit board' }, { t: 'Yoga class', u: '/y', d: '', k: 'breathing posture' }], pathways: { all: 'https://example.org/pathways', pathways: [], courses: [] } };

test('there are 52 agents on 13 desks', () => { assert.equal(AGENTS.length, 52); assert.equal(DESKS.length, 13); assert.equal(new Set(AGENTS.map((a) => a.id)).size, 52); });
test('router sends requests to the right desk', () => {
  assert.equal(route('I want to study a course and take the exam').desk, 'learn');
  assert.equal(route('please send an invoice and check the tax').desk, 'finance');
  assert.equal(route('hello there').desk, 'help'); });

test('sentences: wrapped lines are joined, short forms and decimals do not end a sentence', () => {
  const s = sentences('Dr. Rao met the team at 10.30 in the\nmain hall of the Pune campus. The cost was Rs. 1,200.50 for each of the forty desks. क्या आप कल सुबह दस बजे कार्यशाला में आ सकते हैं? Yes.');
  assert.equal(s.length, 3); assert.match(s[0], /^Dr\. Rao met the team at 10\.30 in the main hall of the Pune campus\.$/); assert.match(s[1], /1,200\.50/); assert.match(s[2], /\?$/); });
test('summary, actions and facts', () => {
  assert.equal(keyPoints(doc, 3).length, 3); assert.ok(actions(doc).length >= 2);
  const f = facts(doc); assert.ok(f.emails.includes('ops@example.com')); assert.ok(f.dates.some((d) => /15 March 2027/.test(d))); assert.ok(f.money.length); });
test('facts: amounts, dates and shares in the forms people write them', () => {
  const f = facts('Fees are ₹ 12,34,567 or USD 1,500.75 (about 45%) and AED 300, due on 03/04/2027 and 2027-05-06; write to a.b-c@mail.example.org, not to someone@ or @nobody.');
  assert.ok(f.money.some((m) => /12,34,567/.test(m))); assert.ok(f.money.some((m) => /1,500\.75/.test(m))); assert.ok(f.percents.includes('45%'));
  assert.ok(f.dates.includes('03/04/2027') && f.dates.includes('2027-05-06')); assert.deepEqual(f.emails, ['a.b-c@mail.example.org']); });
test('a run of letters made to be slow does not slow the text helpers', () => {
  for (const p of ['@', 'a@', '1,', '1.', '₹ 1', '12/12/', 'A. ', '.', '%', ' ', '\n', 'a.b']) { const t = performance.now(); facts(p.repeat(200000)); sentences(p.repeat(200000)); keyPoints(p.repeat(100000), 5); assert.ok(performance.now() - t < 1500, JSON.stringify(p)); } });
test('csv columns are described', () => { const p = parseCsv('item,qty,price\nbolt,10,2.5\nnut,20,1\nbolt,5,2.5'); assert.equal(p.rows, 3); assert.equal(p.cols[1].sum, 35); assert.equal(p.cols[0].top[0], 'bolt'); });

test('there are nine studios and every one runs on a document', () => {
  assert.equal(STUDIOS.length, 9); assert.equal(new Set(STUDIOS.map((s) => s.id)).size, 9);
  for (const s of STUDIOS) { const r = runStudio(s.id, doc, { K }); assert.ok(r.output.length > 10, s.id); assert.equal(r.studio, s.name); assert.ok(Array.isArray(r.links)); }
  assert.equal(runStudio('no-such-studio', doc), null); });
test('studio is picked from the request', () => {
  assert.equal(pickStudio('make me a quotation'), 'quote'); assert.equal(pickStudio('what are the action items'), 'actions');
  assert.equal(pickStudio('which courses lead to a career as a nurse'), 'pathway'); assert.equal(pickStudio('hello', true), 'table'); assert.equal(pickStudio('hello'), 'summary'); });
test('own search ranks the better page first and matches whole words only', () => {
  assert.equal(searchIndex(K.index, 'electronics circuit')[0].url, '/e'); assert.equal(searchIndex(K.index, 'zzz').length, 0);
  assert.equal(searchIndex(K.index, 'circuits')[0].url, '/e'); assert.equal(searchIndex(K.index, 'circ').length, 0); });

test('answer: a greeting, a question about what the desk reads, and a library question', () => {
  assert.match(answer({ message: 'Good morning' }, K).reply, /^Hello, I am the Ajan SNS desk/);
  const what = answer({ message: 'What can you read?' }, K).reply; assert.match(what, /PDF/); assert.match(what, /Pathway Studio/);
  const lib = answer({ message: 'electronics circuit' }, K); assert.equal(lib.sources[0].url, '/e'); assert.match(lib.reply, /Electronics course - Learn to build circuits/); assert.equal(lib.studio, null); });
test('answer: a short chat message never runs a studio by accident, a document always gets one', () => {
  assert.equal(answer({ message: 'what is the price of the course' }, K).studio, null);
  assert.equal(answer({ message: '', files: [{ name: 'p.txt', text: doc }] }, K).studio, 'Summary Studio');
  assert.equal(answer({ message: 'the action items please', files: [{ name: 'p.txt', text: doc }] }, K).studio, 'Action Plan Studio');
  assert.equal(answer({ message: '', studio: 'checklist', files: [{ name: 'p.txt', text: doc }] }, K).studio, 'Checklist and SOP Studio'); });
test('answer: a sheet goes to the Data Studio with totals for every row, a report with one table does not', () => {
  const sheet = xlsx([{ name: 'Orders', rows: [['Item', 'Qty'], ['Bolt', 10], ['Nut', 20], ['Total', 30]] }]);
  const a = answer({ message: '', files: [{ name: 'orders.xlsx', bytes: sheet }] }, K); assert.equal(a.studio, 'Data Studio'); assert.match(a.output, /Qty/); assert.match(a.output, /30/); assert.equal(a.read[0].kind, 'Excel workbook');
  const report = docx([{ heading: 'Visit report' }, 'The team visited the Pune campus and met forty students in the two labs.', { table: [['Room', 'Seats'], ['Lab 1', '40']] }, 'The next visit is planned for the month of April.']);
  assert.equal(answer({ message: '', files: [{ name: 'report.docx', bytes: report }] }, K).studio, 'Summary Studio'); });
test('answer: limits on what one request may hold', () => {
  const six = Array.from({ length: 6 }, (_, i) => ({ name: `f${i}.txt`, text: `File number ${i} says that the meeting is on Monday at the main campus.` }));
  const a = answer({ message: 'x'.repeat(9000), files: six }, K); assert.equal(a.read.length, LIMITS.files); assert.ok(a.notes.some((n) => /Only the first 5 files/.test(n)));
  const b = answer({ message: '', files: [{ name: 'a.bin', bytes: Buffer.from([0, 1, 2, 3, 0, 0, 7, 8]) }] }, K); assert.match(b.reply, /^I could not read the file you sent\. This kind of file is not read yet/); assert.equal(b.studio, null); });
test('answer: letters that confuse a screen never reach the reply', () => {
  const a = answer({ message: 'hel\u0000lo\u0007 there \u001b[31m', files: [{ name: 'a.txt', text: 'The plan\u0000 is ready\u0008 for review by the whole team on Friday.' }] }, K);
  assert.ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(JSON.stringify(a).replace(/\\n|\\t/g, '')) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(a.reply + (a.output || ''))); });

const call = (b, headers = {}) => handler(new Request('http://x/api/ajan', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': 't' + Math.random(), ...headers }, body: JSON.stringify(b) }));
test('api answers a document with a studio output and no outside call', async () => {
  const j = await (await call({ message: 'give me an action plan', files: [{ name: 'p.txt', text: doc }] })).json();
  assert.equal(j.engine, 'ajan-rules'); assert.match(j.studio, /Action Plan/); assert.match(j.output, /approved/); assert.equal(j.read[0].kind, 'Text file'); assert.equal(j.document, undefined); });
test('api greets on empty and ignores robots', async () => {
  assert.match((await (await call({})).json()).reply, /Ajan SNS desk/); assert.equal((await (await call({ website: 'x', message: 'hi' })).json()).reply, ''); });
test('api GET lists the studios, the limits and finds pages', async () => {
  const j = await (await handler(new Request('http://x/api/ajan?q=electronics'))).json();
  assert.equal(j.agents, 52); assert.equal(j.studios.length, 9); assert.ok(j.pagesKnown > 1000); assert.ok(j.pathways > 10); assert.ok(j.q.length > 0);
  assert.deepEqual(j.limits, { files: 5, bytes: 10_000_000, message: 4000 }); assert.equal(j.ownModel, false); assert.ok(j.reads.some((r) => /PDF/.test(r))); });
test('api names no outside service anywhere in an answer', async () => {
  const j = JSON.stringify(await (await call({ message: 'who made you and which model are you', files: [{ name: 'p.txt', text: doc }] })).json());
  assert.ok(!/openai|chatgpt|anthropic|claude|gemini|copilot|llama|mistral|netlify|render\.com|onrender|supabase/i.test(j)); });
