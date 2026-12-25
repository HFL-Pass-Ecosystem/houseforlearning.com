// Draft (not live): per-site notification for the handoff only. It does NOT change netlify/functions/_lib.mjs.
// Site identity comes ONLY from SITE_IDENTITY, a deployment setting the owner sets per site. The request Host header
// is never read, because a client can control it. If SITE_IDENTITY is missing or not in the route table, nothing is sent.
import { CONFIG } from './handoff-request.mjs';

export function deploymentSite(env = process.env, routes = CONFIG.routes) {
  const s = String(env.SITE_IDENTITY || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(routes, s) ? s : null; // fail closed
}

export async function notifyForSite(subject, lines, { fetchFn, apiKey, from, env = process.env }, routes = CONFIG.routes) {
  const site = deploymentSite(env, routes);
  if (!site) return { sent: false, reason: 'unknown-site' };
  if (!apiKey) return { sent: false, reason: 'not-configured' };
  const to = routes[site];
  try {
    const r = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: from || 'House for Learning <onboarding@resend.dev>', to: [to], subject, text: lines.join('\n') }),
    });
    // Provider acceptance is not proof of inbox delivery. Only the mail provider's accepted id is recorded.
    const j = r.ok === true ? await r.json().catch(() => ({})) : {};
    return { sent: r.ok === true && typeof j.id === 'string' && j.id.length > 0, providerAccepted: r.ok === true, to, site };
  } catch { return { sent: false, reason: 'network' }; }
}
