// One sign-in: a person signed in on this website can use the shared members service (the signed-in spaces) without a
// second password. This server checks the person, then vouches for them to the members service with a signed ticket that
// lives for one minute and works once. The browser never sees the ticket or the key.
// Off until both settings are present:
//   MEMBERS_SERVICE_URL  address of this site's copy of the members service, for example https://<service>/_s/hfl
//   HFL_JOIN_KEY         32 or more random characters, the same value as on the members service
import crypto from 'node:crypto';

// The members service names this cookie; on its shared address it adds the site's name in front.
export const MEMBER_COOKIE = 'hfl__sys_member';

export const joinCfg = () => {
  const url = (process.env.MEMBERS_SERVICE_URL || '').trim().replace(/\/$/, ''), key = (process.env.HFL_JOIN_KEY || '').trim();
  return /^https?:\/\/[^\s]+$/.test(url) && key.length >= 32 ? { url, key } : null;
};

// Signing out here signs out of the members pages too, so nothing stays open on a shared computer.
export function withoutMembers(res) {
  if (joinCfg()) res.headers.append('Set-Cookie', `${MEMBER_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`);
  return res;
}

export function ticket(key, who, action) {
  const claims = { aud: 'hfl-members', do: action, sub: who.id, email: who.email, name: who.name || '', iat: Math.floor(Date.now() / 1000), jti: crypto.randomBytes(16).toString('hex') };
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${body}.${crypto.createHmac('sha256', key).update(body).digest('hex')}`;
}

// Asks the members service about this person. Returns { state, cookie? }.
export async function askMembers(c, who, action, extra, ip) {
  try {
    const r = await fetch(`${c.url}/members/joined`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(ip ? { 'X-Forwarded-For': ip } : {}) },
      body: JSON.stringify({ ...extra, ticket: ticket(c.key, who, action) }),
      redirect: 'manual',
      signal: AbortSignal.timeout(50000), // the service may be waking up
    });
    const d = await r.json();
    const cookie = r.headers.getSetCookie().find((v) => v.startsWith(`${MEMBER_COOKIE}=`));
    return { state: String(d.state || 'down'), cookie };
  } catch { return { state: 'down' }; }
}
