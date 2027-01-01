// The desk on the site's second home: a host that runs each request by itself (Netlify functions). The code store sends
// every change there too: the main branch to that copy's own address, every other branch to a preview address.
// That host differs from the site's own server in three ways, and this file runs the desk that way:
//  - the function's folder holds nothing of the site but the two data files (netlify.toml sends them along), so the
//    library comes from those files and is never built from pages;
//  - each request is handed over whole. Documents are read in place, and the host takes 6 MB for one request and less
//    for files, so the desk asks for 4 MB at most there and says so itself instead of leaving the refusal to the host;
//  - files are packed. The door (ajan.mjs) is packed as a module today. The desk's helper files are packed as CommonJS,
//    where import.meta is empty: the "deploy" check warned about that on every push while the desk read import.meta.url
//    bare. The desk must load either way, so it is run here both ways: its files as they are, with the working folder
//    somewhere else, and a copy with import.meta.url missing, with only the working folder to find the data from.
// Run: node --test tests/ajan-function-host.test.mjs      (synthetic data only; nothing is sent anywhere)
import test, { before, after } from 'node:test'; import assert from 'node:assert';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FUNCS = path.join(root, 'netlify', 'functions'), DATA = ['ajan-index.json', 'ajan-pathways.json'];
const deskFiles = () => fs.readdirSync(FUNCS).filter((n) => /^(?:ajan|_ajan_[a-z]+)\.mjs$/.test(n));
const TOO_LARGE = 'That is too large for one message. Send up to 4 MB at a time, or only the pages that matter.';
// What is asked of the desk: what it offers, one question, one small document, one file of 5 MB.
const ASK = `import { pathToFileURL } from 'node:url';
const out = {};
try {
  const handler = (await import(pathToFileURL(process.argv[2]).href)).default;
  const site = 'https://desk.example', H = { host: 'desk.example', origin: site, 'sec-fetch-site': 'same-origin', 'x-nf-client-connection-ip': '203.0.113.9' };
  const take = async (r) => ({ status: r.status, body: await r.json() });
  const form = (name, bytes) => { const f = new FormData(); f.append('message', 'What is in this file?'); f.append('files', new Blob([bytes]), name); return new Request(site + '/api/ajan', { method: 'POST', headers: H, body: f }); };
  out.about = await take(await handler(new Request(site + '/api/ajan', { headers: H })));
  out.chat = await take(await handler(new Request(site + '/api/ajan', { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ message: 'I want to become a nurse' }) })));
  out.doc = await take(await handler(form('minutes.txt', 'Minutes of the meeting.\\nAction: send the report by Friday.\\n')));
  out.big = await take(await handler(form('big.txt', new Uint8Array(5000000).fill(97))));
} catch (e) { out.failed = String((e && e.code ? e.code + ' ' : '') + (e && e.message)); }
process.stdout.write(JSON.stringify(out)); process.exit(0);
`;
let tmp = ''; const runs = {};

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ajan-host-'));
  const task = path.join(tmp, 'task'), asIs = path.join(task, 'netlify', 'functions'), bare = path.join(tmp, 'bare');
  fs.mkdirSync(asIs, { recursive: true }); fs.mkdirSync(bare); fs.mkdirSync(path.join(task, 'data'));
  for (const n of deskFiles()) { const src = fs.readFileSync(path.join(FUNCS, n), 'utf8'); fs.writeFileSync(path.join(asIs, n), src); fs.writeFileSync(path.join(bare, n), src.replace(/\bimport\.meta\.url\b/g, '(void 0)')); }
  for (const n of DATA) fs.copyFileSync(path.join(root, 'data', n), path.join(task, 'data', n));
  fs.writeFileSync(path.join(tmp, 'ask.mjs'), ASK);
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(?:AJAN_|NODE_OPTIONS$|RENDER|NETLIFY|AWS_LAMBDA_|LAMBDA_TASK_ROOT$|SITE_ORIGIN$)/.test(k)) delete env[k]; // whatever this machine has set
  const run = (door, cwd) => {
    const r = spawnSync(process.execPath, [path.join(tmp, 'ask.mjs'), door], { cwd, env: { ...env, AWS_LAMBDA_FUNCTION_NAME: 'ajan', LAMBDA_TASK_ROOT: task }, encoding: 'utf8', timeout: 60000 });
    try { return JSON.parse(r.stdout); } catch { return { failed: 'no answer from the process: ' + (String(r.stderr || '') + (r.error ? String(r.error) : '')).slice(0, 400) }; }
  };
  runs['its files as they are, the working folder elsewhere'] = run(path.join(asIs, 'ajan.mjs'), tmp);
  runs['import.meta.url missing, only the working folder to go by'] = run(path.join(bare, 'ajan.mjs'), task);
});
after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
const each = (check) => { assert.equal(Object.keys(runs).length, 2); for (const [how, out] of Object.entries(runs)) { assert.equal(out.failed, undefined, `${how}: the desk did not load: ${out.failed}`); check(out, how); } };

test('on a host that runs each request by itself, the desk loads and finds its library from the two data files', () => each((out, how) => {
  assert.equal(out.about.status, 200, how); assert.ok(out.about.body.pagesKnown > 1000, how + ': the library was not found');
  assert.ok(out.about.body.pathways > 0, how + ': the pathway list was not found'); assert.equal(out.about.body.studios.length, 9, how); }));

test('it answers a question there, and reads a document in place', () => each((out, how) => {
  assert.equal(out.chat.status, 200, how); assert.match(out.chat.body.reply, /Nursing/, how); assert.ok(out.chat.body.links.length > 0, how);
  assert.equal(out.doc.status, 200, how); assert.equal(out.doc.body.read[0].name, 'minutes.txt', how); assert.match(out.doc.body.reply, /report by Friday/, how); }));

test('it asks for no more than that host can take, and says so itself', () => each((out, how) => {
  assert.equal(out.about.body.limits.bytes, 4_000_000, how);
  assert.equal(out.big.status, 413, how); assert.equal(out.big.body.error, TOO_LARGE, how); }));

test('import.meta is read only where its absence is caught, and the data files travel with the function', () => {
  for (const n of deskFiles()) for (const line of fs.readFileSync(path.join(FUNCS, n), 'utf8').split('\n')) {
    if (line.includes('import.meta') && !/^\s*\/\//.test(line)) assert.match(line, /try \{[^}]*import\.meta/, n + ' reads import.meta where a packed file would stop: ' + line.trim().slice(0, 80)); }
  const toml = fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8'), sent = (/^\s*included_files\s*=\s*\[([^\]]*)\]/m.exec(toml) || ['', ''])[1];
  for (const n of DATA) assert.ok(sent.includes('"data/' + n + '"'), 'netlify.toml does not send data/' + n + ' along with the function'); });
