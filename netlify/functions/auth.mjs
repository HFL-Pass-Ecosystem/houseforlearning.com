// POST /api/auth: member Log In, Sign up, Log out, "who am I" and password reset, using our own sign-in (_auth.mjs).
// The browser never sees the keys or the tokens: the session lives in a secure cookie that scripts cannot read.
// Settings (Render environment, names only): SESSION_SECRET (signs the cookie), RESEND_API_KEY and NOTIFY_FROM (sign-in emails),
// SITE_ORIGIN (optional), AUTH_PROVIDERS (optional, "email" is the one that is built in).
import { ok, fail, text, isEmail, readBody, sendMail } from './_lib.mjs';
import { exec } from './_db.mjs';
import { authOn, COOKIE, MAX_AGE, issue, pack, userByEmail, createUser, newCode, useCode, checkPassword, setPassword, endSessions, touchLogin, throttled } from './_auth.mjs';
import { whoIs } from './_session.mjs';

const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

// hfl_in is only a yes/no flag so pages can show "My page" and "Log out"; it holds no token and cannot sign anyone in.
const withCookie = (res, value, age) => {
  res.headers.append('Set-Cookie', cookie(value, age));
  res.headers.append('Set-Cookie', `hfl_in=${age > 0 ? '1' : ''}; Path=/; Max-Age=${age}; Secure; SameSite=Lax`);
  return res;
};
const signedIn = (res, user) => withCookie(res, pack(issue(user)), MAX_AGE);

const WAIT = /^[a-f0-9]{32}$/;
const handoffTable = (method, query, body) => exec(method, 'signin_handoff', query, body || null, method === 'POST' ? 'resolution=merge-duplicates,return=minimal' : 'return=representation');

async function mailCode(user, kind, origin, wait) {
  const { code, link } = await newCode(user, kind);
  const url = `${origin}/auth-callback.html${wait ? `?w=${wait}` : ''}#link=${link}&email=${encodeURIComponent(user.email)}`;
  const lead = kind === 'reset' ? 'Someone (we hope you) asked for a new password.' : kind === 'confirm' ? 'Thank you for joining House for Learning.' : 'Here is your sign-in for House for Learning.';
  const body = [`${lead}`, '', origin ? `Tap this link to continue: ${url}` : '', '', `Or type this 6-digit code on the sign-in page: ${code}`, '',
    'The link and the code work once and stop working after 30 minutes. If you did not ask for this, you can ignore this email.'].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
  return sendMail(user.email, kind === 'reset' ? 'Your House for Learning password reset' : 'Your House for Learning sign-in', body);
}

export default async (req) => {
  const { body, error, spam } = await readBody(req);
  if (error) return fail(...error);
  if (spam) return ok({});
  if (!authOn()) return fail(503, 'Members area is not switched on yet');
  const action = text(body.action, 20);
  const email = text(body.email, 200).toLowerCase();
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';

  // Which one-tap options are switched on (the one built in is email).
  const enabled = (process.env.AUTH_PROVIDERS || 'email').split(',').map((v) => v.trim()).filter((v) => v === 'email');
  const origin = (req.headers.get('origin') || process.env.SITE_ORIGIN || '').replace(/\/$/, '');
  const wait = typeof body.wait === 'string' && WAIT.test(body.wait) ? body.wait : '';

  if (action === 'signup') {
    const name = text(body.name, 120);
    if (!isEmail(email)) return fail(400, 'Please check the email address');
    if (password.length < 10) return fail(400, 'Please choose a password of at least 10 characters');
    // Same answer whether or not the address already exists, so nobody can probe for members.
    if (!throttled('su:' + email, 3)) {
      const old = await userByEmail(email);
      if (!old) { const u = await createUser({ email, name, password }); if (u) await mailCode(u, 'confirm', origin, ''); }
      else if (!old.confirmed) await mailCode(old, 'confirm', origin, '');
    }
    return ok({ message: 'Thank you. If this address can be used, we have sent a message to confirm it. Open it, then log in.' });
  }

  if (action === 'config') return ok({ providers: enabled });

  if (action === 'oauth') return fail(400, 'Not available');
  if (action === 'session') return fail(400, 'Not available');

  if (action === 'magic') {
    if (!enabled.includes('email')) return fail(400, 'Not available');
    if (isEmail(email) && origin && !throttled('mg:' + email, 5)) {
      let u = await userByEmail(email);
      if (!u) u = await createUser({ email, name: text(body.name, 120) });
      if (u) await mailCode(u, 'login', origin, wait);
    }
    return ok({ message: 'If this address can be used, we have sent you an email. Tap the "Sign me in" button in it and this page signs you in by itself. If the button does not open, the 6-digit code from the email is filled in below.' });
  }

  // The 6-digit code from the email (or the link secret): lets a member finish on any device.
  if (action === 'verify') {
    const code = text(body.code, 12).replace(/\s/g, ''), link = text(body.link, 80);
    if (!isEmail(email) || (!/^\d{6}$/.test(code) && !link)) return fail(400, 'Please check the email and the code');
    if (throttled('vf:' + email, 10)) return fail(429, 'Too many tries. Please wait a few minutes.');
    const u = await userByEmail(email);
    const good = u && await useCode(u, { code, link });
    if (!good) return fail(401, 'That code did not work or has expired. Please ask for a new one.');
    await touchLogin(good.id);
    return signedIn(ok({ ok: true }), good);
  }

  // The device that opened the email link leaves the sign-in here for the screen that is waiting (and is signed in itself).
  if (action === 'handoff') {
    const link = text(body.link, 80);
    if (!wait || !isEmail(email) || !link) return fail(400, 'Bad request');
    if (throttled('vf:' + email, 10)) return fail(429, 'Too many tries. Please wait a few minutes.');
    const u = await userByEmail(email);
    const good = u && await useCode(u, { link });
    if (!good) return fail(401, 'That link has expired. Please try again.');
    // Tidy first: anything older than 10 minutes was never picked up, so remove it (its tokens should not sit in the table).
    await handoffTable('DELETE', `created_at=lt.${encodeURIComponent(new Date(Date.now() - 10 * 60 * 1000).toISOString())}`);
    const t = issue(good);
    const r = await handoffTable('POST', '', { wait_id: wait, access_token: t.access_token, refresh_token: t.refresh_token });
    if (r.status >= 300) return fail(503, 'Not available');
    await touchLogin(good.id);
    return withCookie(ok({ ok: true }), pack(t), MAX_AGE);
  }

  // The waiting screen asks again every few seconds. A pending sign-in is handed over once, then deleted.
  if (action === 'poll') {
    if (!wait) return fail(400, 'Bad request');
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const r = await handoffTable('DELETE', `wait_id=eq.${wait}&created_at=gte.${encodeURIComponent(since)}`);
    if (r.status >= 300) return fail(503, 'Not available');
    const row = Array.isArray(r.data) ? r.data[0] : null;
    if (!row) return ok({ pending: true });
    return withCookie(ok({ ok: true }), pack({ access_token: row.access_token, refresh_token: row.refresh_token }), MAX_AGE);
  }

  if (action === 'login') {
    if (!isEmail(email) || !password) return fail(400, 'Please enter your email and password');
    if (throttled('lg:' + email, 10)) return fail(429, 'Too many tries. Please wait a few minutes.');
    const u = await userByEmail(email);
    const right = await checkPassword(password, u && u.password_hash);
    if (!u || !right || !u.confirmed) return fail(401, 'Email or password not right, or the email is not confirmed yet');
    await touchLogin(u.id);
    return signedIn(ok({ ok: true }), u);
  }

  // A signed-in member chooses a password once, so later visits need no email at all.
  if (action === 'setpassword') {
    const who = await whoIs(req);
    if (!who) return fail(401, 'Please sign in first');
    if (password.length < 10) return fail(400, 'Please choose a password of at least 10 characters');
    const u = await setPassword(who.id, password);
    if (!u) return fail(401, 'Please sign in first');
    return signedIn(ok({ message: 'Saved. Next time just log in with your email and this password.' }), u);
  }

  if (action === 'logout') {
    const who = await whoIs(req);
    if (who) await endSessions(who.id);
    return withCookie(ok({ ok: true }), '', 0);
  }

  if (action === 'reset') {
    if (isEmail(email) && origin && !throttled('rs:' + email, 3)) {
      const u = await userByEmail(email);
      if (u) await mailCode(u, 'reset', origin, '');
    }
    return ok({ message: 'If this address is a member, we have sent a message with the next step.' });
  }

  if (action === 'me') {
    const who = await whoIs(req);
    if (!who) return withCookie(fail(401, 'Not logged in'), '', 0);
    const u = await userByEmail(who.email);
    const m = (await exec('GET', 'members', `id=eq.${encodeURIComponent(who.id)}&select=full_name,plan,created_at&limit=1`)).data[0] || {};
    const res = ok({ email: who.email, name: m.full_name || (u && u.full_name) || '', plan: m.plan || 'free', since: m.created_at || (u && u.created_at) });
    return who.newCookie ? withCookie(res, who.newCookie.split(';')[0].slice(COOKIE.length + 1), MAX_AGE) : res;
  }

  return fail(400, 'Bad request');
};
