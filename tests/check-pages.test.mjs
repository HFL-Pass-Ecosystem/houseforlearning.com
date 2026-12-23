// The certificate check on this website opens the check pages and nothing else. Run: node --test tests/check-pages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { isCheckPage, serveCheckPage } from '../check-pages.mjs';

const listen = (f) => new Promise((ok) => { const s = http.createServer(f); s.listen(0, '127.0.0.1', () => ok([s, 'http://127.0.0.1:' + s.address().port])); });

test('only the check pages and their files are opened', () => {
  for (const p of ['/members/verify', '/members/verify/', '/members/verify/C-ABCDEF-0123456789', '/members/verify/file', '/members/verify/q/c.abc_-~1', '/static/proofs.js', '/static/site-languages.json']) assert.ok(isCheckPage(p), p);
  for (const p of ['/', '/members', '/members.html', '/members/login', '/members/verifyx', '/members/verify/../login', '/members/verify/a/b', '/members/verify/q/a/b', '/members/verify/q/', '/members/verify/%2e%2e', '/admin', '/admin/proofs',
    '/api/auth', '/static/', '/static/pw.js', '/static/../admin', '/_s/yg/members', '/members/proofs', '/members/verify\\..\\login', '/umi/verify', '/members/verify/q/..', '/members/verify/..']) {
    assert.ok(!isCheckPage(p), p);
  }
});

test('nothing of the visitor goes along, nothing is set, and the page keeps this site\'s rules', async () => {
  const seen = [];
  const [up, service] = await listen((q, r) => { seen.push({ url: q.url, headers: q.headers, method: q.method }); r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.setHeader('Set-Cookie', 'x=1'); r.statusCode = q.url.includes('NOPE') ? 404 : 200; r.end('<h1>Check</h1>'); });
  const [mine, here] = await listen((q, r) => serveCheckPage(q, r, new URL(q.url, 'http://x'), { 'Content-Security-Policy': "default-src 'self'", 'Referrer-Policy': 'origin' }, service));
  try {
    const r = await fetch(here + '/members/verify?number=C-1&evil=1', { headers: { Cookie: 'hfl_session=secret', Authorization: 'Bearer secret', Referer: 'https://a.example/private', 'X-Forwarded-For': '10.1.2.3, 10.9.9.9' } });
    assert.equal(r.status, 200); assert.equal(await r.text(), '<h1>Check</h1>');
    assert.equal(r.headers.get('set-cookie'), null); assert.equal(r.headers.get('content-security-policy'), "default-src 'self'");
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer'); assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(seen[0].url, '/members/verify?number=C-1'); assert.equal(seen[0].headers['x-check-page'], 'alone'); assert.equal(seen[0].headers['x-forwarded-for'], '10.1.2.3');
    assert.ok(!JSON.stringify(seen[0]).includes('secret') && !JSON.stringify(seen[0]).includes('private'));
    assert.equal((await fetch(here + '/members/verify/NOPE')).status, 404);
    const post = await fetch(here + '/members/verify', { method: 'POST', body: 'a=1' });
    assert.equal(post.status, 405); assert.equal(seen.length, 2, 'a form is never passed on');
    const head = await fetch(here + '/members/verify', { method: 'HEAD' });
    assert.equal(head.status, 200); assert.equal(await head.text(), '');
  } finally { up.closeAllConnections(); up.close(); mine.closeAllConnections(); mine.close(); }
});

test('when the service is away, or sends the visitor elsewhere, the page says so kindly', async () => {
  const [up, service] = await listen((q, r) => { if (q.url.includes('/static/')) { r.statusCode = 500; return r.end(); } r.statusCode = 303; r.setHeader('Location', '/members/login'); r.end(); });
  const [mine, here] = await listen((q, r) => serveCheckPage(q, r, new URL(q.url, 'http://x'), {}, service));
  try {
    const r = await fetch(here + '/members/verify', { redirect: 'manual' });
    assert.equal(r.status, 503); const t = await r.text(); assert.match(t, /says nothing about the certificate/); assert.doesNotMatch(t, /onrender/);
    assert.equal((await fetch(here + '/static/proofs.js')).status, 503);
  } finally { up.closeAllConnections(); up.close(); mine.closeAllConnections(); mine.close(); }
});
