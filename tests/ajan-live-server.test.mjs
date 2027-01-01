// The desk on the site's own server (server.mjs), started here as the live site starts it, and spoken to over real
// connections. The other tests call the desk directly; two things can only be seen on a real connection:
//  - after an upload is turned away, the same connection serves the next request at once;
//  - an upload that is turned away in the moment it arrives leaves the server running.
// Both were found by running the site's server, not by reading code, so this file keeps running it.
// Run: node --test tests/ajan-live-server.test.mjs      (synthetic data only; the server listens on this machine alone)
import test, { before, after } from 'node:test'; import assert from 'node:assert';
import net from 'node:net'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let child = null, port = 0, said = '';

const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const connect = () => new Promise((ok, no) => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.on('error', () => {}); ok(s); }); s.once('error', no); });
// one whole answer from a connection: its first line, what it says about the connection, and its body
const answerOf = (s, ms = 4000) => new Promise((resolve) => {
  let buf = Buffer.alloc(0); const t0 = performance.now();
  const done = (v) => { s.off('data', onData); s.off('close', onClose); clearTimeout(timer); resolve({ ...v, ms: Math.round(performance.now() - t0) }); };
  const onData = (d) => { buf = Buffer.concat([buf, d]); const at = buf.indexOf('\r\n\r\n'); if (at < 0) return; const head = buf.toString('latin1', 0, at), len = Number((/content-length: (\d+)/i.exec(head) || [0, 0])[1]);
    if (buf.length >= at + 4 + len) done({ status: Number(head.slice(9, 12)), connection: ((/^connection: ([^\r]+)/im.exec(head) || ['', 'keep-alive'])[1]).toLowerCase(), body: buf.toString('utf8', at + 4, at + 4 + len) }); };
  const onClose = () => done({ status: 0, connection: 'closed', body: '' }); // the line closed before a whole answer came
  const timer = setTimeout(() => done({ status: -1, connection: 'silent', body: '' }), ms); // no answer at all: the fault this file is about
  s.on('data', onData); s.on('close', onClose); });
const head = (method, who, extra = '') => `${method} /api/ajan HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nX-Forwarded-For: ${who}\r\n${extra}\r\n`;
// a form with one text file, "size" bytes in all
const upload = (size, who, more = '') => { const b = 'xxxxdesk', top = `--${b}\r\nContent-Disposition: form-data; name="files"; filename="a.txt"\r\nContent-Type: text/plain\r\n\r\n`, end = `\r\n--${b}--\r\n`;
  const body = Buffer.concat([Buffer.from(top), Buffer.alloc(Math.max(0, size - top.length - end.length), 0x61), Buffer.from(end)]);
  return Buffer.concat([Buffer.from(head('POST', who, `${more}Content-Type: multipart/form-data; boundary=${b}\r\nContent-Length: ${body.length}\r\n`)), body]); };
// An upload that is certain to be turned away before it is read: it comes from a page of another website.
const OTHER = 'Origin: https://other.example\r\nSec-Fetch-Site: cross-site\r\n', NO = 'This desk answers only on its own pages.';
const ask = async (s, bytes, ms) => { const a = answerOf(s, ms); s.write(bytes); return a; };
const alive = async () => { try { const r = await fetch(`http://127.0.0.1:${port}/api/ajan`, { signal: AbortSignal.timeout(3000) }); return r.status === 200 || r.status === 429; } catch { return false; } };

before(async () => {
  port = await freePort();
  const env = { ...process.env, PORT: String(port) };
  for (const k of Object.keys(env)) if (/^(?:AJAN_|NODE_OPTIONS$|RENDER|NETLIFY|AWS_LAMBDA_|LAMBDA_TASK_ROOT$|SITE_ORIGIN$)/.test(k)) delete env[k]; // a plain server, whatever this machine has set
  child = spawn(process.execPath, ['server.mjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => { said += d; }); child.stderr.on('data', (d) => { said += d; });
  for (let i = 0; i < 100; i++) { if (await alive()) return; if (child.exitCode !== null) break; await wait(50); }
  throw new Error('the site\'s server did not start: ' + said);
});
after(() => { if (child) child.kill(); });

test('the site\'s server runs the desk', async () => {
  const about = await (await fetch(`http://127.0.0.1:${port}/api/ajan`)).json(); assert.equal(about.studios.length, 9); assert.equal(about.limits.bytes, 10_000_000);
  const r = await fetch(`http://127.0.0.1:${port}/api/ajan`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.1' }, body: JSON.stringify({ message: 'hello' }) });
  assert.equal(r.status, 200); assert.match((await r.json()).reply, /^Hello, I am the Ajan SNS desk/);
  const s = await connect(), doc = await ask(s, upload(600, '198.51.100.2')); assert.equal(doc.status, 200); assert.equal(doc.connection, 'keep-alive'); assert.match(doc.body, /"kind":"Text"|"read":\[/); // a document sent as a form, over a real connection
  const next = await ask(s, head('GET', '198.51.100.2')); assert.equal(next.status, 200); s.destroy(); });

test('an upload far over the limit is refused by the size it states, and is not read', async () => {
  const s = await connect(), t0 = performance.now();
  const a = answerOf(s); s.write(head('POST', '198.51.100.30', 'Content-Type: multipart/form-data; boundary=x\r\nContent-Length: 500000000\r\n')); s.write(Buffer.alloc(200_000, 0x61)); // says 500 MB, sends the first 200 KB and waits
  const no = await a; assert.equal(no.status, 413); assert.equal(no.connection, 'close'); assert.equal(JSON.parse(no.body).error, 'That is too large for one message. Send up to 10 MB at a time, or only the pages that matter.'); assert.ok(performance.now() - t0 < 2000);
  const closed = await new Promise((ok) => { if (s.destroyed) ok(true); s.once('close', () => ok(true)); setTimeout(() => ok(false), 3000); }); assert.equal(closed, true, 'the server did not end the connection'); s.destroy(); });

test('after an upload is turned away, the same connection serves the next request at once', async () => {
  for (const size of [1000, 100_000, 300_000, 1_000_000, 3_000_000, 9_000_000]) {
    const s = await connect(), no = await ask(s, upload(size, '198.51.100.10', OTHER));
    assert.equal(no.status, 403, `${size} bytes: ${no.status} ${no.connection}`); assert.equal(no.connection, 'keep-alive'); assert.equal(JSON.parse(no.body).error, NO);
    const next = await ask(s, head('GET', '198.51.100.11'), 3000); // before the fix this waited six seconds and then lost the connection
    assert.equal(next.status, 200, `after ${size} bytes were turned away, the next request on the connection got: ${next.connection} after ${next.ms} ms`); assert.ok(next.ms < 2000, `${next.ms} ms`);
    s.destroy();
  } });

test('when more is turned away than the desk will read, the answer ends the connection, and the server keeps running', async () => {
  let kept = 0, ended = 0, lost = 0;
  for (let i = 0; i < 8; i++) { // 72 MB turned away in one go: more than the desk reads and drops (32 MB at once, then 8 MB a second)
    const s = await connect(), no = await ask(s, upload(9_000_000, '198.51.100.20', OTHER));
    if (no.status === 403 && no.connection === 'keep-alive') { kept++; const next = await ask(s, head('GET', '198.51.100.21'), 3000); assert.equal(next.status, 200, `left unusable: ${next.connection} after ${next.ms} ms`); }
    else if (no.status === 403 && no.connection === 'close') { ended++; const gone = await ask(s, head('GET', '198.51.100.21'), 3000); assert.notEqual(gone.status, 200); assert.notEqual(gone.connection, 'silent', 'a connection that was to end stayed open'); }
    else { lost++; assert.equal(no.status, 0, `neither an answer nor a closed line: ${no.status} ${no.connection}`); } // the line closed while this sender was still sending: its answer can be lost on the way, but the connection is never left hanging
    s.destroy();
    assert.ok(await alive(), `the server stopped after upload ${i + 1}:\n${said}`);
  }
  assert.ok(kept >= 1 && ended + lost >= 2, `${kept} read and dropped, ${ended} ended with the answer, ${lost} ended before it`); });

test('at the end the server is still running, and it wrote no error', async () => {
  assert.equal(child.exitCode, null); assert.ok(await alive());
  assert.ok(!/Error|ERR_|Unhandled|uncaught/i.test(said), said); });
