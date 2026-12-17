// Who is calling? Reads the secure session cookie set by /api/auth and checks it with our own sign-in (_auth.mjs).
// Refreshes an expired session automatically. Shared by the LMS, karma, forms and the other member functions.
import { authOn, readCookie, userFromAccess, refreshSession, cookieValue } from './_auth.mjs';

// Returns { id, email, newCookie? } or null when nobody is logged in.
export async function whoIs(req) {
  if (!authOn()) return null;
  const s = readCookie(req);
  if (!s) return null;
  const u = await userFromAccess(s.a);
  if (u) return { id: u.id, email: u.email };
  if (!s.r) return null;
  const t = await refreshSession(s.r);
  if (!t) return null;
  return { id: t.user.id, email: t.user.email, newCookie: cookieValue(t.tokens) };
}

export function withSession(res, who) {
  if (who && who.newCookie) res.headers.append('Set-Cookie', who.newCookie);
  return res;
}
