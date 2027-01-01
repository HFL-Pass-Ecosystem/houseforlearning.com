// The door-keeper of /api/ajan: who is asking, how often, from where, how much may be sent, and how a form with files is read.
// Then the door itself: every way a request can be turned away, and what the visitor is told.
import test, { after, beforeEach } from 'node:test'; import assert from 'node:assert';
process.env.AJAN_REFRESH = 'off';
for (const k of ['AJAN_ALLOWED_ORIGINS', 'AJAN_CLIENT_IP_HEADER', 'AJAN_MAX_UPLOAD_MB', 'AJAN_MODEL_URL', 'SITE_ORIGIN', 'RENDER', 'AWS_LAMBDA_FUNCTION_NAME']) delete process.env[k];
import { Refuse, makeGuard, clientKey, originCheck, corsHeaders, preflight, readBody, letGo, makeDrainPool, parseForm, maxUpload, MAX_JSON, SMALL } from '../netlify/functions/_ajan_guard.mjs';
import handler from '../netlify/functions/ajan.mjs';
import { closePool } from '../netlify/functions/_ajan_worker.mjs';
import { docx, pdf, formBody } from './helpers/ajan-fixtures.mjs';

after(() => closePool());
const req = (headers = {}, init = {}) => new Request('https://desk.example/api/ajan', { headers, ...init });
const withEnv = (set, fn) => { const old = {}; for (const k of Object.keys(set)) { old[k] = process.env[k]; if (set[k] === undefined) delete process.env[k]; else process.env[k] = set[k]; } try { return fn(); } finally { for (const k of Object.keys(set)) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } } };
const refused = async (p) => { try { await p; } catch (e) { assert.ok(e instanceof Refuse, String(e)); return e; } assert.fail('was not refused'); };

test('who is asking: only the header the host sets is believed', () => {
  const h = { 'x-forwarded-for': '6.6.6.6, 10.0.0.1, 203.0.113.9', 'cf-connecting-ip': '198.51.100.7', 'x-nf-client-connection-ip': '192.0.2.44', 'x-real-ip': '9.9.9.9' };
  assert.equal(clientKey(req(h)), '203.0.113.9'); // with no host named: the entry the nearest proxy added, never the first one (a visitor can write that one)
  assert.equal(withEnv({ RENDER: 'true' }, () => clientKey(req(h))), '198.51.100.7'); assert.equal(withEnv({ AWS_LAMBDA_FUNCTION_NAME: 'fn' }, () => clientKey(req(h))), '192.0.2.44');
  assert.equal(withEnv({ AJAN_CLIENT_IP_HEADER: 'x-real-ip', RENDER: 'true' }, () => clientKey(req(h))), '9.9.9.9'); assert.equal(withEnv({ RENDER: 'true' }, () => clientKey(req({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))), '2.2.2.2');
  assert.equal(clientKey(req({})), 'unknown'); assert.equal(clientKey(req({ 'x-forwarded-for': '2001:DB8:AAAA:BBBB:1:2:3:4' })), '2001:db8:aaaa:bbbb'); // one home network holds a whole block of these addresses
  assert.equal(clientKey(req({ 'x-forwarded-for': 'x'.repeat(500) })).length, 64); });

test('how often: a limit for each visitor and one for the whole desk, counted by the minute', () => {
  const g = makeGuard({ chatEach: 3, chatAll: 7 }), t0 = 1_000_000;
  assert.deepEqual([1, 2, 3, 4].map(() => g.take('chat', 'a', t0)), ['', '', '', 'slow']); assert.equal(g.take('chat', 'b', t0 + 10), ''); // another visitor is not held up
  for (let i = 0; i < 3; i++) g.take('chat', 'k' + i, t0 + 20); assert.equal(g.take('chat', 'new', t0 + 30), 'busy'); // 7 in all: the desk as a whole is at its limit
  assert.equal(g.take('chat', 'a', t0 + 59_999), 'busy'); assert.equal(g.take('chat', 'a', t0 + 60_000), ''); assert.equal(g.take('chat', 'new', t0 + 60_001), ''); // a new minute
  assert.equal(g.take('doc', 'a', t0), ''); assert.equal(g.take('get', 'a', t0), ''); // each kind of request is counted by itself
  assert.equal(g.take('chat', 'a', t0 - 5), ''); }); // a clock that jumps back starts a new minute instead of locking everyone out
test('how often: pretending to be many visitors does not empty the table or get past it', () => {
  const g = makeGuard({ chatEach: 2, chatAll: 1e9 }), t0 = 5_000_000;
  assert.equal(g.take('chat', 'victim', t0), ''); assert.equal(g.take('chat', 'victim', t0), ''); assert.equal(g.take('chat', 'victim', t0), 'slow');
  for (let i = 0; i < 6000; i++) g.take('chat', 'fake' + i, t0 + 1); // 6,000 made-up visitors
  assert.equal(g.take('chat', 'victim', t0 + 2), 'slow'); // the visitor who was over the limit still is
  assert.equal(g.take('chat', 'one-more-fake', t0 + 3), 'slow'); // late-comers share one small allowance, already used up
  const d = makeGuard(); let ok = 0; for (let i = 0; i < 500; i++) if (d.take('doc', 'v' + i, t0) === '') ok++; assert.equal(ok, 10); }); // ten documents at once for the whole desk, whoever asks
test('how often: documents for the whole desk come in at a steady pace, and never more than 60 in a minute', () => {
  const g = makeGuard(), t0 = 9_000_000, at = (ms, who) => g.take('doc', who, t0 + ms);
  assert.deepEqual(Array.from({ length: 12 }, (_, i) => at(0, 'a' + i)), [...Array(10).fill(''), 'busy', 'busy']); // ten at once, then the desk asks for a moment
  assert.equal(at(900, 'b1'), 'busy'); assert.equal(at(1000, 'b2'), ''); assert.equal(at(1100, 'b3'), 'busy'); assert.equal(at(3100, 'b4'), ''); assert.equal(at(3100, 'b5'), ''); assert.equal(at(3100, 'b6'), 'busy'); // one more for each second that passes
  assert.equal(at(3200, 'a0'), 'busy'); assert.equal(at(4200, 'a0'), ''); // a refusal for the pace is not counted against the visitor
  const one = makeGuard(), mine = Array.from({ length: 10 }, (_, i) => one.take('doc', 'me', t0 + i)); assert.deepEqual(mine, [...Array(8).fill(''), 'slow', 'slow']); // one visitor still has eight a minute
  const m = makeGuard({ docEach: 1e9 }); let served = 0; for (let ms = 0; ms < 60_000; ms += 250) if (m.take('doc', 'v' + ms, t0 + ms) === '') served++; assert.equal(served, 60); // the limit for a minute still holds
  const back = makeGuard(); for (let i = 0; i < 10; i++) back.take('doc', 'c' + i, t0); assert.equal(back.take('doc', 'late', t0 - 5000), 'busy'); assert.equal(back.take('doc', 'late', t0 - 4000), ''); }); // a clock that jumps back gives nothing away and locks nobody out
test('how many at once: a few document requests in all, fewer for one visitor', () => {
  const g = makeGuard(), a1 = g.enter('a'), a2 = g.enter('a'); assert.ok(a1 && a2); assert.equal(g.enter('a'), null);
  const b1 = g.enter('b'), c1 = g.enter('c'); assert.ok(b1 && c1); assert.equal(g.enter('d'), null); assert.equal(g.inside(), 4);
  a1(); a1(); a1(); assert.equal(g.inside(), 3); assert.ok(g.enter('d')); assert.equal(g.enter('e'), null); a2(); b1(); c1(); assert.equal(g.inside(), 1); });

test('from where: our own pages, listed websites, and nobody else', () => {
  const from = (headers) => originCheck(req(headers));
  assert.equal(from({}), ''); assert.equal(from({ 'sec-fetch-site': 'same-origin', origin: 'https://desk.example' }), ''); assert.equal(from({ 'sec-fetch-site': 'none' }), '');
  assert.equal(from({ 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' }), null); assert.equal(from({ 'sec-fetch-site': 'same-site', origin: 'https://other.desk.example' }), null);
  assert.equal(from({ origin: 'https://desk.example' }), ''); assert.equal(from({ origin: 'https://evil.example' }), null); assert.equal(from({ origin: 'null' }), null); assert.equal(from({ origin: 'not an address' }), null);
  assert.equal(from({ origin: 'https://www.houseforlearning.com', host: 'www.houseforlearning.com' }), ''); assert.equal(from({ origin: 'https://houseforlearning.com', 'x-forwarded-host': 'houseforlearning.com' }), '');
  assert.equal(from({ origin: 'https://evil.example', host: 'desk.example', 'sec-fetch-site': 'cross-site' }), null);
  withEnv({ AJAN_ALLOWED_ORIGINS: 'https://hfl-pass.com, https://yantra-global.com/' }, () => {
    assert.equal(from({ origin: 'https://hfl-pass.com', 'sec-fetch-site': 'cross-site' }), 'https://hfl-pass.com'); assert.equal(from({ origin: 'https://yantra-global.com', 'sec-fetch-site': 'cross-site' }), 'https://yantra-global.com');
    assert.equal(from({ origin: 'https://hfl-pass.com.evil.example', 'sec-fetch-site': 'cross-site' }), null); assert.equal(from({ origin: 'http://hfl-pass.com', 'sec-fetch-site': 'cross-site' }), null);
    assert.deepEqual(corsHeaders('https://hfl-pass.com'), { 'Access-Control-Allow-Origin': 'https://hfl-pass.com', Vary: 'Origin' }); assert.deepEqual(corsHeaders(''), {});
    const p = preflight(req({ origin: 'https://hfl-pass.com', 'sec-fetch-site': 'cross-site' }, { method: 'OPTIONS' })); assert.equal(p.status, 204); assert.equal(p.headers.get('access-control-allow-origin'), 'https://hfl-pass.com'); assert.match(p.headers.get('access-control-allow-methods'), /POST/);
  });
  assert.equal(withEnv({ SITE_ORIGIN: 'https://houseforlearning.com' }, () => from({ origin: 'https://houseforlearning.com' })), '');
  assert.equal(preflight(req({ origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }, { method: 'OPTIONS' })).status, 403);
  const own = preflight(req({ origin: 'https://desk.example' }, { method: 'OPTIONS' })); assert.equal(own.status, 204); assert.equal(own.headers.get('access-control-allow-origin'), null); });

// an upload of "bytes" bytes that states its size, and tells how much of it was asked for
const upload = (bytes, headers = {}) => { let sent = 0, cancelled = false; const body = new ReadableStream({ pull(c) { if (sent >= bytes) { c.close(); return; } const n = Math.min(65536, bytes - sent); sent += n; c.enqueue(new Uint8Array(n)); }, cancel() { cancelled = true; } });
  return { r: new Request('https://houseforlearning.com/api/ajan', { method: 'POST', headers: { 'content-length': String(bytes), ...headers }, body, duplex: 'half' }), sent: () => sent, cancelled: () => cancelled }; };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const streamOf = (make) => { let cancelled = false; const body = new ReadableStream({ pull: make, cancel() { cancelled = true; } }); return { r: new Request('https://desk.example/api/ajan', { method: 'POST', body, duplex: 'half' }), cancelled: () => cancelled }; };
test('how much: the bytes are counted as they arrive, whatever size the request states', async () => {
  const exact = await readBody(req({}, { method: 'POST', body: 'hello body' }), 100); assert.equal(exact.toString(), 'hello body'); assert.equal(exact.byteOffset, 0); assert.equal(exact.buffer.byteLength, exact.length); // its own block of memory
  assert.equal((await readBody(req({}), 100)).length, 0);
  const stated = await refused(readBody(req({ 'content-length': '5000001' }, { method: 'POST', body: 'x' }), MAX_JSON)); assert.equal(stated.status, 413); assert.equal(stated.cap, MAX_JSON);
  let sent = 0; const endless = streamOf((c) => { sent += 65536; c.enqueue(new Uint8Array(65536)); }), e = await refused(readBody(endless.r, 1_000_000)); // no size stated, and it never ends
  assert.equal(e.status, 413); assert.equal(e.cap, 1_000_000); assert.ok(sent <= 1_000_000 + 4 * 65536, `read ${sent} bytes`);
  const liar = new Request('https://desk.example/api/ajan', { method: 'POST', headers: { 'content-length': '10' }, body: 'y'.repeat(5000) }); assert.equal((await refused(readBody(liar, 1000))).status, 413); // states 10 bytes, sends 5,000
  const t = performance.now(), stuck = streamOf(() => new Promise(() => {})), late = await refused(readBody(stuck.r, 1000, 60)); assert.equal(late.status, 408); assert.ok(performance.now() - t < 1000);
  const drip = streamOf((c) => new Promise((ok) => setTimeout(() => { try { c.enqueue(new Uint8Array(1)); } catch { /* the door has already closed */ } ok(); }, 20))); assert.equal((await refused(readBody(drip.r, 1000, 90))).status, 408); // a byte now and then does not keep the door open
  assert.equal(maxUpload(), 10_000_000); assert.equal(withEnv({ AJAN_MAX_UPLOAD_MB: '25' }, maxUpload), 25_000_000); assert.equal(withEnv({ AJAN_MAX_UPLOAD_MB: '9999' }, maxUpload), 32_000_000); assert.equal(withEnv({ AJAN_MAX_UPLOAD_MB: 'lots' }, maxUpload), 10_000_000); assert.equal(withEnv({ AJAN_MAX_UPLOAD_MB: '0' }, maxUpload), 1_000_000);
  // a host that hands over each request whole takes 6 MB for one request and less for files: the desk asks for 4 MB there, whatever is set
  assert.equal(withEnv({ NETLIFY: 'true' }, maxUpload), 4_000_000); assert.equal(withEnv({ AWS_LAMBDA_FUNCTION_NAME: 'ajan', AJAN_MAX_UPLOAD_MB: '10' }, maxUpload), 4_000_000); assert.equal(withEnv({ NETLIFY: 'true', AJAN_MAX_UPLOAD_MB: '2' }, maxUpload), 2_000_000); });

test('what is left of a body is read and dropped, or the connection ends with the answer', async () => {
  const read = req({}, { method: 'POST', body: 'all of it' }); await readBody(read, 100); assert.equal(letGo(read), 'clean'); assert.equal(letGo(req({})), 'clean'); // read to its end, or no body: nothing is left
  const none = makeDrainPool({ burst: 0, perSecond: 0 }), little = upload(200_000); assert.equal(letGo(little.r, { pool: none }), 'draining'); await wait(40); assert.equal(little.sent(), 200_000); assert.equal(little.cancelled(), false); // a small rest is always read and dropped
  const pool = makeDrainPool({ burst: 12_000_000, perSecond: 0 }), a = upload(9_000_000); assert.equal(letGo(a.r, { pool }), 'draining'); await wait(200); assert.equal(a.sent(), 9_000_000); assert.equal(a.cancelled(), false); assert.equal(pool.left(), 3_000_000); // a larger one while the budget lasts
  const b = upload(9_000_000); assert.equal(letGo(b.r, { pool }), 'close'); await wait(30); assert.ok(b.sent() <= 4 * 65536, `read ${b.sent()} bytes`); assert.equal(b.cancelled(), false); assert.equal(pool.left(), 3_000_000); // the budget is used up: not read (and never cancelled, see letGo), and nothing is taken from it
  const c = upload(2_000_000); assert.equal(letGo(c.r, { pool }), 'draining'); await wait(80); assert.equal(c.sent(), 2_000_000); assert.equal(pool.left(), 1_000_000); // a smaller one still fits
  const slow = makeDrainPool({ burst: 10_000_000, perSecond: 1_000_000 }); assert.equal(slow.take(10_000_000, 1000), true); assert.equal(slow.take(1_000_000, 1500), false); assert.equal(slow.take(1_000_000, 2000), true); assert.equal(slow.take(1, 2000), false); // the budget fills again with time,
  assert.equal(slow.take(20_000_000, 90_000), false); assert.equal(slow.take(10_000_000, 90_000), true); assert.equal(slow.take(5, 80_000), false); assert.equal(slow.take(NaN, 99_000), false); // never past its size, and a clock that jumps back gives nothing
  const huge = upload(21_000_000); assert.equal(letGo(huge.r, { pool: makeDrainPool() }), 'close'); await wait(20); assert.ok(huge.sent() <= 4 * 65536); assert.equal(huge.cancelled(), false); // more than twice what one message may hold: never read
  const over = upload(11_000_000); assert.equal(letGo(over.r, { pool: makeDrainPool() }), 'draining'); await wait(200); assert.equal(over.sent(), 11_000_000); // a little too large is still read and dropped, so that its sender hears why
  assert.equal(withEnv({ AJAN_MAX_UPLOAD_MB: '1' }, () => letGo(upload(2_100_000).r, { pool: makeDrainPool() })), 'close'); // (the limit follows the setting for uploads)
  const pieces = upload(1000, { 'transfer-encoding': 'chunked' }); assert.equal(letGo(pieces.r), 'close'); await wait(20); assert.equal(pieces.cancelled(), false); // no size stated: it cannot be known how much would have to be read
  let sent = 0; const endless = streamOf((c) => { sent += 65536; c.enqueue(new Uint8Array(65536)); }); await refused(readBody(endless.r, 1_000_000)); const before = sent;
  assert.equal(letGo(endless.r), 'close'); await wait(40); assert.equal(endless.cancelled(), false); assert.ok(sent - before <= 4 * 65536, `read ${sent - before} more bytes`); const after = sent; await wait(40); assert.equal(sent, after); // too large (counted as it came): nothing more is read
  const stuck = streamOf(() => new Promise(() => {})); await refused(readBody(stuck.r, 1000, 30)); assert.equal(letGo(stuck.r), 'close'); await wait(40); assert.equal(stuck.cancelled(), false); // too slow: the same
  let gave = 0; const stalls = new ReadableStream({ pull(ctl) { if (gave) return new Promise(() => {}); gave = 1000; ctl.enqueue(new Uint8Array(1000)); }, cancel() { gave = -1; } });
  assert.equal(letGo(new Request('https://desk.example/api/ajan', { method: 'POST', headers: { 'content-length': '50000' }, body: stalls, duplex: 'half' }), { ms: 40 }), 'draining'); await wait(20); assert.equal(gave, 1000); await wait(80); assert.equal(gave, 1000); // a rest that does not come is not waited for, and the stream is left alone
  let extra = 0; const liar = new ReadableStream({ pull(ctl) { extra += 65536; ctl.enqueue(new Uint8Array(65536)); }, cancel() { extra = -extra; } });
  assert.equal(letGo(new Request('https://desk.example/api/ajan', { method: 'POST', headers: { 'content-length': '100000' }, body: liar, duplex: 'half' })), 'draining'); await wait(60); assert.ok(extra > 100_000 && extra <= 100_000 + 4 * 65536, `read ${extra} bytes`); const then = extra; await wait(40); assert.equal(extra, then); // more than was stated is not read
  const gone = streamOf((ctl) => ctl.error(new Error('line dropped'))); assert.ok(['draining', 'close'].includes(letGo(gone.r, { ms: 20 }))); await wait(60); // a line that has already dropped does no harm
  assert.equal(withEnv({ NETLIFY: 'true' }, () => letGo(upload(9_000_000).r, { pool: none })), 'clean'); }); // a host that hands over each request whole has nothing left on a line
test('a form with files, as a browser sends it', async () => {
  const tricky = Buffer.concat([Buffer.from('line one\r\n--not-the-mark\r\n\r\n'), Buffer.from([0, 255, 13, 10, 45, 45]), Buffer.from('end')]), fd = new FormData();
  fd.append('message', 'Summarise "this" please: नमस्ते'); fd.append('studio', 'summary'); fd.append('files', new Blob([tricky]), 'odd "name"\n.bin'); fd.append('files', new Blob(['second file']), 'b.txt'); fd.append('files', new Blob([]), '');
  const r = new Request('https://desk.example/api/ajan', { method: 'POST', body: fd }), buf = Buffer.from(await r.arrayBuffer()), f = parseForm(buf, r.headers.get('content-type'));
  assert.equal(f.fields.message, 'Summarise "this" please: नमस्ते'); assert.equal(f.fields.studio, 'summary'); assert.equal(f.files.length, 2);
  assert.ok(buf.subarray(f.files[0].start, f.files[0].end).equals(tricky)); assert.equal(f.files[0].name, 'odd "name" .bin'); assert.equal(buf.toString('utf8', f.files[1].start, f.files[1].end), 'second file'); assert.equal(f.files[1].name, 'b.txt'); });
test('a form made to confuse the reader is turned away', () => {
  const B = 'XyZ', part = (head, body) => `--${B}\r\n${head}\r\n\r\n${body}\r\n`, type = `multipart/form-data; boundary=${B}`, bad = (body, t = type) => { try { parseForm(Buffer.from(body), t); } catch (e) { assert.ok(e instanceof Refuse); assert.equal(e.status, 400); return e.message; } assert.fail('was read'); };
  const ok = parseForm(Buffer.from(part('Content-Disposition: form-data; name="a"', '1') + part('Content-Disposition: form-data; name="a"', '2') + part('Content-Disposition: form-data; name="__proto__"', 'x') + part('Content-Disposition: form-data; filename="f.txt"; name="files"', 'data') + `--${B}--\r\n`), `multipart/form-data; boundary="${B}"`);
  assert.equal(ok.fields.a, '1'); assert.equal(ok.fields.__proto__, 'x'); assert.equal({}.x, undefined); assert.equal(Object.getPrototypeOf(ok.fields), null); assert.equal(ok.files[0].name, 'f.txt'); // the first value of a field stands; no field can reach into the program
  bad('no marks at all'); bad(part('Content-Disposition: form-data; name="a"', '1'), 'multipart/form-data'); bad(part('Content-Disposition: form-data; name="a"', '1')); // no closing mark
  bad(`--${B}\r\nContent-Disposition: form-data; name="a"; x="${'h'.repeat(5000)}"\r\n\r\n1\r\n--${B}--\r\n`); bad(`--${B}\r\nContent-Disposition: form-data; name="a"\r\n`); // a heading that is too long, or never ends
  assert.equal(bad(Array.from({ length: 41 }, (_, i) => part(`Content-Disposition: form-data; name="f${i}"`, 'v')).join('') + `--${B}--\r\n`), 'too many parts');
  assert.equal(parseForm(Buffer.from(Array.from({ length: 40 }, (_, i) => part(`Content-Disposition: form-data; name="f${i}"`, 'v')).join('') + `--${B}--\r\n`), type).fields.f39, 'v');
  assert.equal(parseForm(Buffer.from(part('Content-Disposition: form-data; name="big"', 'z'.repeat(100000)) + `--${B}--\r\n`), type).fields.big.length, 64000); });

// ---------- the door itself ----------
let n = 0; const who = () => `198.51.100.${++n % 250}, 10.9.${n >> 8}.${n & 255}`;
const post = (body, headers = {}, method = 'POST', h = door) => h(new Request('https://houseforlearning.com/api/ajan', { method, headers: { 'content-type': 'application/json', 'x-forwarded-for': who(), ...headers }, body: body === undefined ? undefined : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body) }));
const small = (body, headers = {}, h = door) => { const s = JSON.stringify(body); return post(s, { 'content-length': String(Buffer.byteLength(s)), ...headers }, 'POST', h); };
let doors = 0; const freshDoor = async () => (await import('../netlify/functions/ajan.mjs?door=' + (++doors))).default; // a door of its own, with limits nobody has used yet
let door = handler; beforeEach(async () => { door = await freshDoor(); }); // every test below starts with the limits untouched
test('door: answers are JSON, are never kept by a cache, and name the engine', async () => {
  const r = await small({ message: 'hello' }); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /application\/json/); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(r.headers.get('access-control-allow-origin'), null);
  assert.equal((await r.json()).engine, 'ajan-rules');
  const head = await handler(new Request('https://houseforlearning.com/api/ajan', { method: 'HEAD', headers: { 'x-forwarded-for': who() } })); assert.equal(head.status, 200); });
test('door: requests it cannot serve are told why in plain words', async () => {
  const put = await handler(new Request('https://houseforlearning.com/api/ajan', { method: 'PUT', headers: { 'x-forwarded-for': who() }, body: 'x' })); assert.equal(put.status, 405); assert.equal(put.headers.get('allow'), 'GET, POST, OPTIONS');
  for (const body of ['{not json', '[1,2]', '"text"', 'null', '']) { const r = await post(body); assert.equal(r.status, 400, body); assert.equal((await r.json()).error, 'That request could not be read. Please try again.'); }
  const evil = await small({ message: 'hi' }, { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }); assert.equal(evil.status, 403); assert.equal((await evil.json()).error, 'This desk answers only on its own pages.');
  assert.equal((await handler(new Request('https://houseforlearning.com/api/ajan', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } }))).status, 403);
  assert.equal((await small({ message: 'hi' }, { origin: 'https://houseforlearning.com', 'sec-fetch-site': 'same-origin' })).status, 200); });
test('door: too much in one message is refused before it is read', async () => {
  const long = await small({ message: 'x'.repeat(SMALL + 10) }, { 'content-length': '100' }); assert.equal(long.status, 413); assert.equal((await long.json()).error, 'That message is too long. Please shorten it.'); // says 100 bytes, sends 64,010
  const big = await post(JSON.stringify({ message: 'read this', files: [{ name: 'a.txt', text: 'y'.repeat(MAX_JSON) }] })); assert.equal(big.status, 413); assert.equal((await big.json()).error, 'That is too large for one message. Send up to 5 MB at a time, or only the pages that matter.');
  const f = formBody({ message: 'read this' }, [{ name: 'huge.bin', data: Buffer.alloc(10_000_001, 65) }]), huge = await post(f.body, { 'content-type': f.type }); assert.equal(huge.status, 413); assert.equal((await huge.json()).error, 'That is too large for one message. Send up to 10 MB at a time, or only the pages that matter.'); });
test('door: an upload that is turned away never leaves a connection half read', async () => {
  let sent = 0; const endless = streamOf((c) => { sent += 65536; c.enqueue(new Uint8Array(65536)); }); // too large, counted as it arrives
  const r = await door(new Request('https://houseforlearning.com/api/ajan', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': who() }, body: endless.r.body, duplex: 'half' }));
  assert.equal(r.status, 413); assert.equal(r.headers.get('connection'), 'close'); assert.equal((await r.json()).error, 'That is too large for one message. Send up to 5 MB at a time, or only the pages that matter.');
  await wait(60); assert.equal(endless.cancelled(), false); const after = sent; await wait(50); assert.equal(sent, after); assert.ok(sent <= MAX_JSON + 8 * 65536, `read ${sent} bytes in all`); // the limit for the message, then nothing (and the body is never cancelled, see letGo)
  const big = upload(21_000_000, { 'content-type': 'multipart/form-data; boundary=x', 'x-forwarded-for': who() }), huge = await door(big.r); assert.equal(huge.status, 413); assert.equal(huge.headers.get('connection'), 'close'); await wait(30); assert.ok(big.sent() <= 4 * 65536, `read ${big.sent()} bytes`); assert.equal(big.cancelled(), false); // too large by the size it states: not read at all
  const own = await freshDoor(), me = { 'x-forwarded-for': '203.0.113.77' }, form = { 'content-type': 'multipart/form-data; boundary=x', ...me }, file = { message: '', files: [{ name: 'a.txt', text: 'The meeting is on Monday at the main campus hall.' }] };
  for (let i = 0; i < 8; i++) { const ok = await small(file, me, own); assert.equal(ok.status, 200); assert.equal(ok.headers.get('connection'), null); } // an ordinary answer says nothing about the connection
  const up = upload(3_000_000, form), turned = await own(up.r); assert.equal(turned.status, 429); assert.equal(turned.headers.get('connection'), null); assert.equal((await turned.json()).error, 'Please wait a moment and try again.');
  await wait(150); assert.equal(up.sent(), 3_000_000); assert.equal(up.cancelled(), false); // this visitor has sent too many documents: the upload is turned away, read and dropped, and the connection is kept
  let closed = 0, kept = 0; // many are turned away in the same moment: the budget for reading runs out, and then the answer ends the connection
  for (let i = 0; i < 7; i++) { const u = upload(9_000_000, form), t = await own(u.r); assert.equal(t.status, 429); await wait(120); if (t.headers.get('connection') === 'close') { closed++; assert.ok(u.sent() <= 4 * 65536, `read ${u.sent()} bytes of an upload that was not to be read`); assert.equal(u.cancelled(), false); } else { kept++; assert.equal(u.sent(), 9_000_000); } }
  assert.ok(kept >= 2 && closed >= 2, `${kept} read and dropped, ${closed} closed unread`); });
test('door: a visitor who asks too often is asked to wait, and nobody else is held up', async () => {
  const me = { 'x-forwarded-for': '203.0.113.200' }; let last;
  for (let i = 0; i < 31; i++) last = await small({ message: 'hello' }, me);
  assert.equal(last.status, 429); assert.equal(last.headers.get('retry-after'), '20'); assert.equal((await last.json()).error, 'Please wait a moment and try again.');
  assert.equal((await small({ message: 'hello' })).status, 200);
  const doc = { 'x-forwarded-for': '203.0.113.201' }, file = { message: '', files: [{ name: 'a.txt', text: 'The meeting is on Monday at the main campus hall.' }] }; let d;
  const own = await freshDoor(); for (let i = 0; i < 9; i++) d = await small(file, doc, own); assert.equal(d.status, 429); // eight documents a minute for one visitor
  for (let i = 0; i < 61; i++) last = await handler(new Request('https://houseforlearning.com/api/ajan', { headers: { 'x-forwarded-for': '203.0.113.202' } })); assert.equal(last.status, 429); });
test('door: when documents arrive faster than the desk takes them, the visitor is asked to try again in a moment', async () => {
  const own = await freshDoor(), file = { message: '', files: [{ name: 'a.txt', text: 'The meeting is on Monday at the main campus hall.' }] }, t = performance.now(), got = [];
  for (let i = 0; i < 14; i++) got.push(await small(file, { 'x-forwarded-for': `203.0.113.${i + 1}` }, own)); // fourteen visitors, one document each, one after the other
  const room = 10 + Math.ceil((performance.now() - t) / 1000), served = got.filter((r) => r.status === 200).length, asked = got.filter((r) => r.status === 503);
  assert.equal(served + asked.length, 14); assert.ok(served >= 10 && served <= room, `${served} served, room for ${room}`);
  if (asked.length) { assert.equal(asked[0].headers.get('retry-after'), '5'); assert.equal((await asked[0].json()).error, 'The desk is busy just now. Please try again in a moment.'); }
  assert.ok(room >= 14 || asked.length >= 1); });
test('door: files sent as a form are read, with the words of the message', async () => {
  const f = formBody({ message: 'the action items please', history: JSON.stringify([{ role: 'user', text: 'earlier' }]) }, [{ name: 'plan.docx', data: docx(['The campus plan must be approved by 15 March 2027.', 'We should send the quotation to the supplier before the deadline.']) }, { name: 'scan.pdf', data: pdf([['Costs are in the second file.']]) }]);
  const r = await post(f.body, { 'content-type': f.type }), j = await r.json(); assert.equal(r.status, 200); assert.equal(j.studio, 'Action Plan Studio'); assert.match(j.output, /approved by 15 March 2027/);
  assert.deepEqual(j.read.map((x) => [x.name, x.kind]), [['plan.docx', 'Word document'], ['scan.pdf', 'PDF document']]); assert.equal(j.read[1].pages, 1);
  const robot = formBody({ message: 'buy now', website: 'https://spam.example' }, [{ name: 'a.txt', data: 'spam' }]); assert.deepEqual(await (await post(robot.body, { 'content-type': robot.type })).json(), { reply: '', sources: [], notes: [] });
  const none = formBody({ message: 'Good morning' }), g = await (await post(none.body, { 'content-type': none.type })).json(); assert.match(g.reply, /^Hello, I am the Ajan SNS desk/);
  const broken = await post('--x\r\nnot a form', { 'content-type': 'multipart/form-data; boundary=x' }); assert.equal(broken.status, 400); });
test('door: a file that cannot be read is answered politely, not with an error', async () => {
  const f = formBody({ message: '' }, [{ name: 'photo.png', data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]) }]), j = await (await post(f.body, { 'content-type': f.type })).json();
  assert.match(j.reply, /^I could not read the file you sent\. This is a picture\./); assert.equal(j.studio, null); assert.equal(j.read[0].kind, 'picture');
  const six = formBody({ message: 'summary' }, Array.from({ length: 7 }, (_, i) => ({ name: `n${i}.txt`, data: `Note ${i}: the team meets on Monday at the main campus hall.` }))), k = await (await post(six.body, { 'content-type': six.type })).json();
  assert.equal(k.read.length, 5); assert.ok(k.notes.some((x) => /Only the first 5 files were read/.test(x))); });
test('door: our own model is asked only at a safe address, and the built-in engine answers when it is away', async () => {
  await withEnv({ AJAN_MODEL_URL: 'http://127.0.0.1:9/plain' }, async () => { const j = await (await small({ message: 'hello' })).json(); assert.equal(j.engine, 'ajan-rules'); }); // not https: never called
  const info = await withEnv({ AJAN_MODEL_URL: 'https://model.invalid/answer' }, async () => (await handler(new Request('https://houseforlearning.com/api/ajan', { headers: { 'x-forwarded-for': who() } }))).json()); assert.equal(info.ownModel, true); });
