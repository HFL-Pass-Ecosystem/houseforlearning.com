import test from 'node:test'; import assert from 'node:assert';
process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_ANON_KEY = 'public-test-key'; process.env.SUPABASE_SERVICE_KEY = 'server-test-key';
process.env.AUTH_PROVIDERS = 'email,google';
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  if (String(url).endsWith('/verify')) return Response.json({ access_token: 'a', refresh_token: 'r' });
  if (String(url).endsWith('/user')) return Response.json({ id: '00000000-0000-0000-0000-000000000001', email: 'test@example.com' });
  return Response.json([{ access_token: 'someone', refresh_token: 'else' }]);
};
const auth = (await import('../netlify/functions/auth.mjs')).default;
const W = 'a'.repeat(32);
const send = (body, headers = {}) => { calls.length = 0; return auth(new Request('https://houseforlearning.com/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })); };

test('a waiting screen is never given a session', async () => {
  for (const action of ['poll', 'handoff']) {
    const r = await send({ action, wait: W, access_token: 'x' });
    assert.equal(r.status, 400); assert.equal(r.headers.getSetCookie().length, 0); assert.equal(calls.length, 0);
  }
});
test('the email link returns only to our address and carries no waiting id', async () => {
  const r = await send({ action: 'magic', email: 'test@example.com', wait: W }, { origin: 'https://other.example' });
  assert.equal(r.status, 200);
  assert.equal(new URL(calls[0].url).searchParams.get('redirect_to'), 'https://houseforlearning.com/auth-callback.html');
});
test('one-tap sign-in returns only to our address', async () => {
  const d = await (await send({ action: 'oauth', provider: 'google' }, { origin: 'https://other.example' })).json();
  assert.equal(new URL(d.url).searchParams.get('redirect_to'), 'https://houseforlearning.com/auth-callback.html');
});
test('our www address is kept', async () => {
  await send({ action: 'magic', email: 'test@example.com' }, { origin: 'https://www.houseforlearning.com' });
  assert.ok(new URL(calls[0].url).searchParams.get('redirect_to').startsWith('https://www.houseforlearning.com/'));
});
test('the emailed code still signs in, on any device', async () => {
  const r = await send({ action: 'verify', email: 'test@example.com', code: '123456' });
  assert.equal(r.status, 200); assert.ok(r.headers.getSetCookie().some((c) => /^hfl_session=.+HttpOnly; Secure/.test(c)));
});
test('the email link still signs in the browser that opened it', async () => {
  const r = await send({ action: 'session', access_token: 'a', refresh_token: 'r' });
  assert.equal(r.status, 200); assert.ok(r.headers.getSetCookie().some((c) => c.startsWith('hfl_session=')));
});
