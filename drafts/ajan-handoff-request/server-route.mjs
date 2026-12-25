// Draft server-side routing (not live). The recipient comes ONLY from this server table, keyed by the site identity.
// Any recipient, address or "to" field sent by the browser is ignored. An unknown site fails closed.
import { CONFIG, buildRequest, failureResult } from './handoff-request.mjs';

export const SERVER_ROUTES = Object.freeze({ ...CONFIG.routes });

export function resolveRecipient(site, routes = SERVER_ROUTES) {
  const key = typeof site === 'string' ? site.trim().toLowerCase() : '';
  return Object.prototype.hasOwnProperty.call(routes, key) ? routes[key] : null; // fail closed
}

export async function handleRequest(clientBody, deps, routes = SERVER_ROUTES) {
  const { to: _ignoredTo, recipient: _ignoredRecipient, cc: _ignoredCc, ...safe } = clientBody || {};
  const to = resolveRecipient(safe.site, routes);
  if (!to) return { ok: false, error: 'Unknown website.' };
  const r = buildRequest({ ...safe, site: safe.site }, { ...CONFIG, routes });
  if (!r.ok) return r;
  try {
    const saved = await deps.save('messages', { name: String(safe.name).trim(), email: String(safe.email).trim(), topic: r.subject, message: r.body, site: String(safe.site).toLowerCase(), page: 'ask-a-person (draft)' });
    if (!saved || saved.status !== 200) return failureResult();
    let alert = { sent: false, reason: 'not-attempted' };
    try { alert = await deps.notify(to, `Website message: ${r.subject}`, [r.body]) || alert; } catch { alert = { sent: false, reason: 'error' }; }
    if (alert.sent === true) return { ok: true, status: 'saved-and-alerted', message: CONFIG.saved, to };
    return { ok: true, status: 'saved-alert-failed', message: CONFIG.savedOnly, to, reason: alert.reason || 'not-verified' };
  } catch { return failureResult(); }
}
