// The public certificate check (/members/verify) on this website. The pages come from the shared members service.
// Only these pages and the files they load are opened: no sign-in, no member page, no staff page, no form that saves.
// Nothing of the visitor goes along except the address they come from, which the service needs to slow down guessing:
// no cookie, no sign-in, no page they came from. No cookie comes back.
// This site's own /members.html, its login and its /api are not touched.
const SERVICE = (process.env.MEMBERS_SERVICE_URL || 'https://ahfl-sites-live.onrender.com/_s/hfl').trim().replace(/\/$/, '');
const PAGE = /^\/members\/verify(?:\/|\/file|\/q\/(?!\.{1,2}$)[A-Za-z0-9_.~=-]{1,300}|\/[A-Za-z0-9-]{1,40})?$/;
const FILES = new Set(['app.css', 'visuals.css', 'proofs.css', 'proofs.js', 'site-choices.css', 'site-choices.js', 'site-languages.json', 'icon-180.png'].map((f) => '/static/' + f));
const ASKED = ['number', 'h', 'n', 'v'];
const MOST = 2 * 1024 * 1024;

export const isCheckPage = (p) => PAGE.test(p) || FILES.has(p);

const SORRY = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Check a certificate | House for Learning</title></head>'
  + '<body><main><h1>The check is not available right now</h1><p>This says nothing about the certificate. Please try again in a few minutes.</p><p><a href="/">House for Learning</a></p></main></body></html>';

export async function serveCheckPage(req, res, url, headers, service = SERVICE) {
  const page = PAGE.test(url.pathname);
  const send = (status, type, body, more = {}) => {
    for (const [k, v] of Object.entries({ ...headers, 'Content-Type': type, 'Cache-Control': page ? 'no-store' : 'public, max-age=300', ...more })) res.setHeader(k, v);
    if (page) res.setHeader('Referrer-Policy', 'no-referrer'); // the address can hold a code
    res.statusCode = status;
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain; charset=utf-8', 'Not allowed', { Allow: 'GET, HEAD' });
  const ask = new URL(service + url.pathname);
  for (const k of ASKED) if (url.searchParams.has(k)) ask.searchParams.set(k, url.searchParams.get(k).slice(0, 100));
  const from = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  try {
    const r = await fetch(ask, { headers: { 'X-Check-Page': 'alone', ...(/^[0-9a-fA-F.:]{2,45}$/.test(from) ? { 'X-Forwarded-For': from } : {}) }, redirect: 'manual', signal: AbortSignal.timeout(30000) });
    const type = r.headers.get('content-type') || '';
    if (r.status >= 500 || (r.status >= 300 && r.status < 400) || (page && !type.startsWith('text/html'))) throw new Error('answer ' + r.status);
    const parts = [];
    let size = 0;
    for await (const part of r.body) { size += part.length; if (size > MOST) throw new Error('too large'); parts.push(part); }
    return send(r.status, type || 'application/octet-stream', Buffer.concat(parts));
  } catch (e) {
    console.error('check page not reached:', e && e.message);
    return page ? send(503, 'text/html; charset=utf-8', SORRY) : send(503, 'text/plain; charset=utf-8', 'Not available right now');
  }
}
