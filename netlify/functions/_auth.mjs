// House for Learning own sign-in. Replaces the hosted sign-in service.
// It follows the same pattern as the HFL-Pass service (ahfl-systems): passwords are kept only as a protected code
// (pbkdf2 with a salt), the session is a signed value in a cookie that scripts cannot read, and a one-time code
// or link sent by email lets a member in without a password or set a new one.
//
// Settings (names only, never values):
//   SESSION_SECRET   long random text that signs the sign-in cookie (required; without it sign-in stays off)
//   RESEND_API_KEY, NOTIFY_FROM   send the sign-in emails (see _lib.mjs sendMail)
//
// Tokens are signed text, not stored: an access token lasts 1 hour, a refresh token 30 days. Logging out, or choosing
// a new password, bumps the member's token_ver, which ends every older token at once.
import { createHash, createHmac, pbkdf2 as pbkdf2cb, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { exec, dbEnabled } from './_db.mjs';

const pbkdf2 = promisify(pbkdf2cb);
export const COOKIE = 'hfl_session';
export const MAX_AGE = 60 * 60 * 24 * 30;
const ACCESS_SECONDS = 60 * 60;
const CODE_MINUTES = 30;
const ITER = 210000;

export const secret = () => {
  const s = process.env.SESSION_SECRET || '';
  return s.length >= 16 ? s : null;
};
export const authOn = () => dbEnabled() && !!secret();

const b64 = (b) => Buffer.from(b).toString('base64url');
const sha = (v) => createHash('sha256').update(String(v)).digest('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// ---- passwords: pbkdf2$iterations$salt$hash, as in the HFL-Pass service
export async function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  const h = (await pbkdf2(pw, Buffer.from(salt, 'hex'), ITER, 32, 'sha256')).toString('hex');
  return `pbkdf2$${ITER}$${salt}$${h}`;
}
export async function checkPassword(pw, stored) {
  try {
    const [scheme, it, salt, want] = String(stored || '').split('$');
    if (scheme !== 'pbkdf2') throw new Error('x');
    const got = (await pbkdf2(pw, Buffer.from(salt, 'hex'), Number(it), 32, 'sha256')).toString('hex');
    return same(got, want);
  } catch {
    await pbkdf2(String(pw), Buffer.alloc(16), 1000, 32, 'sha256'); // keep the timing alike when there is no such member
    return false;
  }
}

// ---- signed tokens
export function sign(payload) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${createHmac('sha256', secret()).update(body).digest('base64url')}`;
}
export function unsign(tok) {
  try {
    const [body, sig] = String(tok).split('.');
    if (!body || !sig) return null;
    const want = createHmac('sha256', secret()).update(body).digest('base64url');
    if (!same(sig, want)) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p && p.x > Date.now() / 1000 ? p : null;
  } catch { return null; }
}
const now = () => Math.floor(Date.now() / 1000);
export const issue = (u) => ({
  access_token: sign({ t: 'a', s: u.id, e: u.email, v: u.token_ver, x: now() + ACCESS_SECONDS }),
  refresh_token: sign({ t: 'r', s: u.id, e: u.email, v: u.token_ver, x: now() + MAX_AGE }),
});
export const pack = (s) => Buffer.from(JSON.stringify({ a: s.access_token, r: s.refresh_token })).toString('base64url');
export const readCookie = (req) => {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
  if (!m) return null;
  try { return JSON.parse(Buffer.from(m[1], 'base64url').toString()); } catch { return null; }
};
export const cookieValue = (tokens) => `${COOKIE}=${pack(tokens)}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;

// ---- members
export async function userById(id) {
  const r = await exec('GET', 'auth_users', `id=eq.${encodeURIComponent(id)}&limit=1`);
  return (r.data && r.data[0]) || null;
}
export async function userByEmail(email) {
  const r = await exec('GET', 'auth_users', `email=eq.${encodeURIComponent(String(email).toLowerCase())}&limit=1`);
  return (r.data && r.data[0]) || null;
}
export async function createUser({ email, name = '', password = null, confirmed = false }) {
  const row = { id: randomUUID(), email: String(email).toLowerCase(), full_name: name, confirmed, password_hash: password ? await hashPassword(password) : null };
  const r = await exec('POST', 'auth_users', '', row, 'return=representation');
  if (r.status >= 300) return null;
  // a members row for every new member (what the old sign-in trigger did)
  await exec('POST', 'members', '', { id: row.id, full_name: name || null, email: row.email }, 'resolution=ignore-duplicates,return=minimal');
  return r.data[0];
}

// Who holds this access token? { id, email } or null.
export async function userFromAccess(tok) {
  const p = unsign(tok);
  if (!p || p.t !== 'a') return null;
  const u = await userById(p.s);
  return u && u.token_ver === p.v ? u : null;
}
// A valid refresh token gives a fresh pair.
export async function refreshSession(tok) {
  const p = unsign(tok);
  if (!p || p.t !== 'r') return null;
  const u = await userById(p.s);
  return u && u.token_ver === p.v ? { user: u, tokens: issue(u) } : null;
}
export async function endSessions(userId) {
  const u = await userById(userId);
  if (u) await exec('PATCH', 'auth_users', `id=eq.${encodeURIComponent(userId)}`, { token_ver: u.token_ver + 1 }, 'return=minimal');
}
export async function setPassword(userId, pw) {
  const u = await userById(userId);
  if (!u) return null;
  const next = { password_hash: await hashPassword(pw), token_ver: u.token_ver + 1, confirmed: true };
  const r = await exec('PATCH', 'auth_users', `id=eq.${encodeURIComponent(userId)}`, next, 'return=representation');
  return r.data && r.data[0];
}
export async function touchLogin(userId) {
  await exec('PATCH', 'auth_users', `id=eq.${encodeURIComponent(userId)}`, { last_login: new Date().toISOString() }, 'return=minimal');
}

// ---- one-time codes: a 6-digit code to type, and a longer secret for the email link. Either one works once; asking again cancels the old ones.
export async function newCode(user, kind) {
  const code = String(randomInt(0, 1000000)).padStart(6, '0'), link = randomBytes(24).toString('base64url');
  await exec('DELETE', 'auth_codes', `user_id=eq.${encodeURIComponent(user.id)}`, null, 'return=minimal');
  await exec('POST', 'auth_codes', '', { user_id: user.id, kind, code_hash: sha(`${user.id}:${code}`), link_hash: sha(`${user.id}:${link}`),
    expires_at: new Date(Date.now() + CODE_MINUTES * 60000).toISOString() }, 'return=minimal');
  return { code, link };
}
// Returns the member when the code or link is right (and removes it), otherwise null. Five wrong tries cancel the code.
export async function useCode(user, { code, link }) {
  const r = await exec('GET', 'auth_codes', `user_id=eq.${encodeURIComponent(user.id)}&limit=1`);
  const row = r.data && r.data[0];
  if (!row || row.expires_at < new Date().toISOString()) return null;
  const good = (code && same(row.code_hash, sha(`${user.id}:${String(code).replace(/\s/g, '')}`))) || (link && same(row.link_hash, sha(`${user.id}:${link}`)));
  if (!good) {
    if (row.tries + 1 >= 5) await exec('DELETE', 'auth_codes', `id=eq.${row.id}`, null, 'return=minimal');
    else await exec('PATCH', 'auth_codes', `id=eq.${row.id}`, { tries: row.tries + 1 }, 'return=minimal');
    return null;
  }
  await exec('DELETE', 'auth_codes', `id=eq.${row.id}`, null, 'return=minimal');
  if (!user.confirmed) await exec('PATCH', 'auth_users', `id=eq.${encodeURIComponent(user.id)}`, { confirmed: true }, 'return=minimal');
  return { ...user, confirmed: true };
}

// ---- a small brake on guessing (kept in memory; a restart clears it)
const TRIES = new Map();
export function throttled(key, max = 10, windowMs = 15 * 60000) {
  const t = Date.now(), a = (TRIES.get(key) || []).filter((x) => t - x < windowMs);
  a.push(t); TRIES.set(key, a);
  if (TRIES.size > 5000) for (const [k, v] of TRIES) if (!v.length || t - v[v.length - 1] > windowMs) TRIES.delete(k);
  return a.length > max;
}
export const _resetThrottle = () => TRIES.clear();
