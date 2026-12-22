// Sends this site's records to the owner's back office on HFL-Pass, signed, every few minutes (server.mjs starts it).
// Off until both settings are present: BACKOFFICE_URL (https, ends in /api/backoffice/in) and BACKOFFICE_KEY (24 characters or more,
// the same value as BACKOFFICE_KEY__hfl_web on the members service). Reads with SUPABASE_URL and SUPABASE_SERVICE_KEY.
// Only the kind, reference, time, status, course and amount leave this site. No name, email, message or account id is asked for or sent:
// people and certificates are identified by a one-way fingerprint. Test sales are never sent.
import crypto from 'node:crypto';

const fp = (v) => crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 20);
const at = (t) => Math.floor(Date.parse(t) / 1000) || 0;
const line = (kind, key, time, status, more = {}) => ({ kind, key: String(key), at: at(time), status: String(status || ''), ...more });
const minor = (n) => Math.round(Number(n || 0) * 100);

// table, the only columns asked for, a unique column to page by, extra filter, and the back-office lines one row makes
export const TABLES = [
  ['messages', 'ref,created_at,status', 'ref', '', (r) => [line('form', r.ref, r.created_at, r.status, { ref: r.ref, what: 'Website message' })]],
  ['opinions', 'ref,created_at', 'ref', '', (r) => [line('form', r.ref, r.created_at, 'received', { ref: r.ref, what: 'Opinion' })]],
  ['vp_cases', 'case_no,created_at,stage', 'case_no', '', (r) => [line('form', r.case_no, r.created_at, r.stage, { ref: r.case_no, what: 'Support case' })]],
  ['members', 'id,created_at,plan', 'id', '', (r) => [line('account', fp(r.id), r.created_at, 'active', { what: r.plan || '' })]],
  ['lms_enrolments', 'id,course_key,status,enrolled_at', 'id', '', (r) => [line('enrol', fp(r.id), r.enrolled_at, r.status, { what: r.course_key })]],
  ['lms_certificates', 'code,course_key,issued_at', 'code', '', (r) => [line('cert', fp(r.code), r.issued_at, 'issued', { what: r.course_key })]],
  ['lms_sales', 'id,course_key,price_usd,created_at', 'id', '&test=is.false', (r) => {
    const money = { ref: 'SALE-' + fp(r.id).slice(0, 10), what: r.course_key, amount: minor(r.price_usd), currency: 'USD', line: 'Courses' };
    return [line('pay', fp(r.id), r.created_at, 'paid', money), line('ledger', fp(r.id), r.created_at, 'paid', money)];
  }],
];

export function settings(env = process.env) {
  const s = { url: (env.BACKOFFICE_URL || '').trim(), key: (env.BACKOFFICE_KEY || '').trim(), db: (env.SUPABASE_URL || '').replace(/\/$/, ''), dbKey: env.SUPABASE_SERVICE_KEY || '' };
  return /^(https:\/\/|http:\/\/127\.0\.0\.1:)/.test(s.url) && s.key.length >= 24 && s.db && s.dbKey ? s : null;
}

export function sign(key, time, body) {
  return crypto.createHmac('sha256', key).update(time + '.' + body).digest('hex');
}

const sent = new Map(); // what the back office already has; empty after a restart, when everything is sent once more (it never doubles)
const STEP = 1000;

async function read(s, [table, columns, id, filter]) {
  const rows = [];
  for (;;) {
    const r = await fetch(`${s.db}/rest/v1/${table}?select=${columns}&order=${id}${filter}&limit=${STEP}&offset=${rows.length}`,
      { headers: { apikey: s.dbKey, ...(s.dbKey.startsWith('eyJ') ? { Authorization: 'Bearer ' + s.dbKey } : {}) }, signal: AbortSignal.timeout(20000) });
    if (r.status === 404) return null; // the table is not made in this project
    if (!r.ok) throw new Error(table + ' could not be read: ' + r.status);
    const part = await r.json();
    rows.push(...part);
    if (part.length < STEP) return rows;
  }
}

async function post(s, records, control) {
  const body = JSON.stringify({ records, control }), time = String(Math.floor(Date.now() / 1000));
  const r = await fetch(s.url, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { 'Content-Type': 'application/json', 'X-BO-Site': 'hfl-web', 'X-BO-Time': time, 'X-BO-Sign': sign(s.key, time, body) } });
  if (!r.ok) throw new Error('the back office answered ' + r.status);
}

let busy = false;
/** One round: read every table, send what is new or changed, and the counts and sums the back office checks itself against. */
export async function sendRound(env = process.env) {
  const s = settings(env);
  if (!s || busy) return 0;
  busy = true;
  try {
    const all = [], control = {};
    for (const t of TABLES) {
      for (const r of (await read(s, t)) || []) all.push(...t[4](r));
    }
    for (const r of all) {
      const c = ((control[r.kind] ||= {})[r.currency || ''] ||= [0, 0]);
      c[0] += 1; c[1] += r.amount || 0;
    }
    const fresh = all.filter((r) => sent.get(r.kind + '|' + r.key) !== JSON.stringify(r));
    const now = JSON.stringify(control);
    if (!fresh.length && sent.get('control') === now) return 0;
    for (let i = 0; i < Math.max(fresh.length, 1); i += STEP) {
      const part = fresh.slice(i, i + STEP);
      await post(s, part, control);
      for (const r of part) sent.set(r.kind + '|' + r.key, JSON.stringify(r));
    }
    sent.set('control', now);
    return fresh.length;
  } finally { busy = false; }
}
