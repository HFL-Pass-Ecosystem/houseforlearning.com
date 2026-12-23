// One sign-in: the real server.mjs between a stand-in for Supabase Auth and a stand-in for the members service.
// Run: node --test tests/joined.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), KEY = 'k'.repeat(40);
const listen = (fn) => new Promise((done) => { const s = http.createServer(fn); s.listen(0, '127.0.0.1', () => done(s)); });
const read = async (req) => { let b = ''; for await (const x of req) b += x; return b; };
const session = (a) => 'hfl_session=' + Buffer.from(JSON.stringify({ a, r: '' })).toString('base64url');

let state = 'open';
const seen = [];
const auth = await listen((req, res) => {
  const t = (req.headers.authorization || '').slice(7);
  const u = { good: { id: 'user-0001', email: 'asha@example.com', email_confirmed_at: 'x', user_metadata: { full_name: 'Asha Rao' } }, unconfirmed: { id: 'user-0002', email: 'b@example.com' } }[t];
  res.writeHead(u ? 200 : 401, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(u || {}));
});
const service = await listen(async (req, res) => {
  const body = await read(req);
  seen.push({ method: req.method, url: req.url, headers: req.headers, body });
  if (req.url === '/_s/hfl/members/joined') {
    res.writeHead(200, { 'Content-Type': 'application/json', ...(state === 'open' ? { 'Set-Cookie': 'hfl__sys_member=tok; Path=/; HttpOnly; Secure; SameSite=Strict' } : {}) });
    return res.end(JSON.stringify({ state }));
  }
  if (req.url.endsWith('/go')) { res.writeHead(303, { Location: '/members/login' }); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html', 'Set-Cookie': 'site_pick=hfl; Path=/', 'Content-Security-Policy': "default-src 'self'" }); res.end('members page');
});
async function site(env) {
  const s = await listen(() => {}); const port = s.address().port; await new Promise((r) => s.close(r));
  const p = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, stdio: 'ignore', env: { PATH: process.env.PATH, NO_PROXY: '127.0.0.1', PORT: String(port), SUPABASE_URL: `http://127.0.0.1:${auth.address().port}`, SUPABASE_ANON_KEY: 'anon', ...env } });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/healthz')).ok) break; } catch { await new Promise((r) => setTimeout(r, 50)); } }
  return { base, stop: () => p.kill() };
}
const on = await site({ MEMBERS_SERVICE_URL: `http://127.0.0.1:${service.address().port}/_s/hfl`, HFL_JOIN_KEY: KEY });
const off = await site({ MEMBERS_SERVICE_URL: `http://127.0.0.1:${service.address().port}/_s/hfl`, HFL_JOIN_KEY: 'short' });
test.after(() => { on.stop(); off.stop(); auth.close(); service.close(); });
const get = (s, p, cookie = '') => fetch(s.base + p, { redirect: 'manual', headers: { cookie } });
const post = (s, p, body, cookie = '', more = {}) => fetch(s.base + p, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json', cookie, ...more }, body: JSON.stringify(body) });
const spaces = (body, cookie, more) => post(on, '/api/member-spaces', body, cookie, more);

test('a signed-in person is vouched for with a signed ticket, and the browser sees neither ticket nor key', async () => {
  state = 'open'; seen.length = 0;
  const r = await spaces({ action: 'status' }, session('good'));
  const text = await r.text();
  assert.equal(text, '{"state":"open"}');
  assert.ok(r.headers.getSetCookie().some((v) => v.startsWith('hfl__sys_member=tok')));
  const [b, sig] = JSON.parse(seen[0].body).ticket.split('.');
  assert.equal(sig, crypto.createHmac('sha256', KEY).update(b).digest('hex'));
  const d = JSON.parse(Buffer.from(b, 'base64url'));
  assert.deepEqual([d.aud, d.do, d.sub, d.email, d.name], ['hfl-members', 'status', 'user-0001', 'asha@example.com', 'Asha Rao']);
  assert.ok(!seen[0].headers.cookie);
});

test('nobody is vouched for without a good, confirmed sign-in, or from another website', async () => {
  seen.length = 0;
  assert.equal((await spaces({ action: 'status' })).status, 401);
  assert.equal((await spaces({ action: 'status' }, session('forged'))).status, 401);
  assert.deepEqual(await (await spaces({ action: 'status' }, session('unconfirmed'))).json(), { state: 'confirm' });
  assert.equal((await spaces({ action: 'approve' }, session('good'))).status, 400);
  assert.equal(seen.length, 0);
});

test('a waiting person gets no cookie', async () => {
  state = 'waiting';
  const r = await spaces({ action: 'ask' }, session('good'));
  assert.deepEqual(await r.json(), { state: 'waiting' });
  assert.deepEqual(r.headers.getSetCookie(), []);
});

test('members pages show here, with only their own cookie passed on', async () => {
  seen.length = 0;
  const r = await get(on, '/members/layers?a=1', `${session('good')}; hfl__sys_member=tok; other=1`);
  assert.equal(await r.text(), 'members page');
  assert.equal(seen[0].url, '/_s/hfl/members/layers?a=1');
  assert.equal(seen[0].headers.cookie, 'hfl__sys_member=tok');
  assert.deepEqual(r.headers.getSetCookie(), []);
  assert.equal((await get(on, '/members/go')).headers.get('location'), '/members/login');
});

test('sign-in goes to this site, staff keep their own form, and signing out ends both', async () => {
  assert.equal((await get(on, '/members/login')).headers.get('location'), '/my-spaces.html');
  assert.equal(await (await get(on, '/members/login?own=1')).text(), 'members page');
  const out = await get(on, '/members/logout', session('good'));
  assert.match(out.headers.getSetCookie().join(), /hfl_session=; .*hfl__sys_member=; .*Max-Age=0/);
  const both = await post(on, '/api/auth', { action: 'logout' }, session('good'));
  assert.match(both.headers.getSetCookie().join(), /hfl_session=;.*hfl__sys_member=;/);
});

test('a form from another website, and the server-to-server address, are refused', async () => {
  seen.length = 0;
  assert.equal((await post(on, '/members/layers', {}, 'hfl__sys_member=tok', { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(on, '/members/joined', {})).status, 404);
  assert.equal((await fetch(on.base + '/members/layers', { method: 'DELETE' })).status, 405);
  assert.equal(seen.length, 0);
});

test('without a long key everything stays as it is today', async () => {
  assert.equal((await post(off, '/api/member-spaces', { action: 'status' }, session('good'))).status, 503);
  assert.match(await (await get(off, '/members')).text(), /id="my-page"/);
  assert.equal((await get(off, '/members/layers')).status, 404);
  assert.ok(!(await post(off, '/api/auth', { action: 'logout' }, session('good'))).headers.getSetCookie().join().includes('sys_member'));
});
