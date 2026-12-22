// POST /api/member-spaces: opens the shared members pages for the person signed in on this website (see _joined.mjs).
//   { action: 'status' }  where they stand; opens the pages when their account is approved
//   { action: 'ask' }     asks our team for an account there; staff decide
//   { action: 'link', user, password }  connects an account they already have there, once
import { ok, fail, text, readBody } from './_lib.mjs';
import { whoIs, withSession } from './_session.mjs';
import { joinCfg, askMembers } from './_joined.mjs';

export default async (req) => {
  const { body, error, spam } = await readBody(req);
  if (error) return fail(...error);
  if (spam) return ok({});
  const c = joinCfg();
  if (!c) return fail(503, 'My spaces is not open yet');
  const action = text(body.action, 10);
  if (!['status', 'ask', 'link'].includes(action)) return fail(400, 'Bad request');
  const who = await whoIs(req);
  if (!who) return fail(401, 'Please log in first');
  if (!who.confirmed) return withSession(ok({ state: 'confirm' }), who);
  const extra = action === 'link' ? { user: text(body.user, 60), password: typeof body.password === 'string' ? body.password.slice(0, 200) : '' } : {};
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const r = await askMembers(c, who, action, extra, ip);
  if (r.state === 'open' && !r.cookie) r.state = 'down';
  const res = ok({ state: r.state });
  if (r.state === 'open') res.headers.append('Set-Cookie', r.cookie);
  return withSession(res, who);
};
