// Draft (not live): per-site notification for the handoff only. It does NOT change netlify/functions/_lib.mjs.
// Site identity comes from the server-side Host header (never from the request body). Unknown host fails closed.
import { CONFIG } from './handoff-request.mjs';

export function siteFromHost(hostHeader, routes = CONFIG.routes) {
  const h = String(hostHeader || '').toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
  return Object.prototype.hasOwnProperty.call(routes, h) ? h : null; // fail closed
}

export async function notifyForSite(hostHeader, subject, lines, { fetchFn, apiKey, from }, routes = CONFIG.routes) {
  const site = siteFromHost(hostHeader, routes);
  if (!site) return { sent: false, reason: 'unknown-site' };
  if (!apiKey) return { sent: false, reason: 'not-configured' };
  const to = routes[site];
  try {
    const r = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: from || 'House for Learning <onboarding@resend.dev>', to: [to], subject, text: lines.join('\n') }),
    });
    return { sent: r.ok === true, to, site };
  } catch { return { sent: false, reason: 'network' }; }
}
