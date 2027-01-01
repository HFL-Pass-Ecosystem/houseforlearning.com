// Shared helpers for the House for Learning functions (the "middleware").
// They check what a visitor sent, save it in Supabase, and optionally email the team.
// Settings come from Netlify environment variables:
//   SUPABASE_URL, SUPABASE_SERVICE_KEY  (required to save anything)
//   RESEND_API_KEY, NOTIFY_TO, NOTIFY_FROM  (optional: email the team about each new message)
//   STAFF_DESK_URL  (optional: another address for the staff message desk; "off" switches the hand-over off)
// If the database is not set up, a visitor's message goes to the House for Learning staff desk instead (toDesk below).
// Everything else answers 503.

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

export const ok = (body) => json(200, body);
export const fail = (status, error, extra) => json(status, { ...(extra || {}), error });

export function ref(prefix) {
  const d = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const r = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${d}-${r}`;
}

export function text(v, max) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

export const isEmail = (v) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v);

// Read a JSON body sent by our own pages; refuse anything else.
export async function readBody(req) {
  if (req.method !== 'POST') return { error: [405, 'Use POST'] };
  const site = process.env.SITE_ORIGIN;
  const origin = req.headers.get('origin');
  if (site && origin && origin !== site) return { error: [403, 'Wrong origin'] };
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 20000) return { error: [413, 'Too long'] };
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object') return { error: [400, 'Bad request'] };
    // hidden "website" field: people never fill it in, spam robots do
    if (body.website) return { spam: true };
    return { body };
  } catch {
    return { error: [400, 'Bad request'] };
  }
}

export async function save(table, row) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return { status: 503 };
  const r = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${table}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(row),
  });
  return { status: r.ok ? 200 : 502 };
}

// The House for Learning message desk on our own members service. Staff see what arrives there under "Website forms".
// It needs an email address and the visitor's consent, and it keeps 4,000 characters of each message, so a longer
// message is sent in parts that name the first reference. Returns { status, ref, error }.
const DESK = 'https://ahfl-sites-live.onrender.com/_s/hfl/api/help/contact';
const DESK_PART = 3900;

export async function toDesk(row, { consent, organisation, mobile, ip } = {}) {
  const url = process.env.STAFF_DESK_URL || DESK;
  if (url === 'off') return { status: 503 };
  if (!consent) return { status: 422, error: 'Please tick the box so that we may reply to you' };
  if (!row.email) return { status: 422, error: 'Please give an email address we can reply to' };
  const whole = [row.topic && `Topic: ${row.topic}`, row.page && `Page: ${row.page}`, row.message].filter(Boolean).join('\n');
  const headers = { 'Content-Type': 'application/json' };
  if (ip) headers['X-Forwarded-For'] = ip; // so the desk limits each visitor, not this whole server
  let first = '';
  for (let at = 0; at < whole.length; at += DESK_PART) {
    const message = (first ? `(continues ${first})\n` : '') + whole.slice(at, at + DESK_PART);
    try {
      const r = await fetch(url, {
        method: 'POST', headers, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ brand: 'hfl', topic: 'general', name: row.name, email: row.email, organisation: organisation || '', mobile: mobile || '', message, consent: true }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok || !d.reference) {
        console.log(`Staff desk answered ${r.status} for ${first || 'a new message'}`);
        return { status: r.status === 429 || r.status === 422 ? r.status : 502, error: d.error };
      }
      first = first || d.reference;
    } catch (e) {
      console.log(`Staff desk not reached: ${String(e && e.name)}`);
      return { status: 502 };
    }
  }
  return { status: 200, ref: first };
}

// The visitor's own address: the first one in X-Forwarded-For.
export const visitorIp = (req) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();

export async function notify(subject, lines) {
  const key = process.env.RESEND_API_KEY, to = process.env.NOTIFY_TO;
  if (!key || !to) return;
  const from = process.env.NOTIFY_FROM || 'House for Learning <onboarding@resend.dev>';
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: to.split(',').map((s) => s.trim()), subject, text: lines.join('\n') }),
    });
  } catch { /* the message is already saved; a failed email must not lose it */ }
}
