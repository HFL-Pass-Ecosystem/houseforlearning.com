import test from 'node:test'; import assert from 'node:assert';
import zlib from 'node:zlib';
import { AGENTS, DESKS, route, readDocument, keyPoints, actions, facts, parseCsv, runStudio, pickStudio, searchIndex, STUDIOS } from '../netlify/functions/_ajan_core.mjs';
import handler from '../netlify/functions/ajan.mjs';

const doc = 'The campus plan must be approved by 15 March 2027. The budget is $2.5 million for the first phase. We should send the quotation to the supplier before the deadline. Students will study electronics in seven levels. Please review the safety checklist first. Then arrange the equipment delivery. Contact ops@example.com for questions.';
const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
function zip(files) { const parts = [], cen = []; let off = 0; for (const [name, data] of Object.entries(files)) { const nb = Buffer.from(name), raw = Buffer.from(data), def = zlib.deflateRawSync(raw);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc(raw), 14); lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc(raw), 16); ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
  parts.push(lh, nb, def); cen.push(ch, nb); off += 30 + nb.length + def.length; }
  const cd = Buffer.concat(cen), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(cen.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]); }

test('there are 52 agents on 13 desks', () => { assert.equal(AGENTS.length, 52); assert.equal(DESKS.length, 13); assert.equal(new Set(AGENTS.map((a) => a.id)).size, 52); });
test('router sends requests to the right desk', () => {
  assert.equal(route('I want to study a course and take the exam').desk, 'learn');
  assert.equal(route('please send an invoice and check the tax').desk, 'finance');
  assert.equal(route('hello there').desk, 'help'); });
test('docx text is read', () => {
  const x = '<w:document><w:body><w:p><w:r><w:t>Hello docx</w:t></w:r></w:p><w:p><w:r><w:t>Second line</w:t></w:r></w:p></w:body></w:document>';
  const r = readDocument({ name: 'a.docx', base64: zip({ 'word/document.xml': x }).toString('base64') }); assert.match(r.text, /Hello docx\nSecond line/); });
test('pdf text is read best effort', () => {
  const s = zlib.deflateSync(Buffer.from('BT (Hello pdf world) Tj ET'));
  const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nstream\n', 'latin1'), s, Buffer.from('\nendstream\nendobj\n', 'latin1')]);
  assert.match(readDocument({ name: 'a.pdf', base64: pdf.toString('base64') }).text, /Hello pdf world/); });
test('unknown formats give a clear note', () => assert.match(readDocument({ name: 'a.xyz', base64: 'AAAA' }).note, /not read yet/));
test('summary, actions and facts', () => {
  assert.ok(keyPoints(doc, 3).length === 3); assert.ok(actions(doc).length >= 2);
  const f = facts(doc); assert.ok(f.emails.includes('ops@example.com')); assert.ok(f.dates.some((d) => /15 March 2027/.test(d))); assert.ok(f.money.length); });
test('csv columns are described', () => { const p = parseCsv('item,qty,price\nbolt,10,2.5\nnut,20,1\nbolt,5,2.5'); assert.equal(p.rows, 3); assert.equal(p.cols[1].sum, 35); assert.equal(p.cols[0].top[0], 'bolt'); });
test('every studio runs on a document', () => { for (const s of STUDIOS) assert.ok(runStudio(s.id, doc).output.length > 10, s.id); });
test('studio is picked from the request', () => { assert.equal(pickStudio('make me a quotation'), 'quote'); assert.equal(pickStudio('what are the action items'), 'actions'); assert.equal(pickStudio('hello', true), 'table'); });
test('own search ranks the better page first', () => {
  const idx = [{ t: 'Electronics course', u: '/e', d: '', k: 'circuit board' }, { t: 'Yoga class', u: '/y', d: '', k: 'breathing posture' }];
  assert.equal(searchIndex(idx, 'electronics circuit')[0].url, '/e'); assert.equal(searchIndex(idx, 'zzz').length, 0); });
const call = (b) => handler(new Request('http://x/api/ajan', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': 't' + Math.random() }, body: JSON.stringify(b) }));
test('api answers a document with a studio output and no outside call', async () => {
  const j = await (await call({ message: 'give me an action plan', files: [{ name: 'p.txt', text: doc }] })).json();
  assert.equal(j.engine, 'ajan-rules'); assert.match(j.studio, /Action Plan/); assert.match(j.output, /approved/); });
test('api greets on empty and ignores robots', async () => {
  assert.match((await (await call({})).json()).reply, /Ajan SNS desk/); assert.equal((await (await call({ website: 'x', message: 'hi' })).json()).reply, ''); });
test('api GET lists studios and finds pages', async () => { const j = await (await handler(new Request('http://x/api/ajan?q=electronics'))).json(); assert.equal(j.agents, 52); assert.equal(j.studios.length, 8); assert.ok(j.pagesKnown > 1000); assert.ok(j.q.length > 0); });
