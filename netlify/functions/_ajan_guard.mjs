// Ajan SNS: the door-keeper for /api/ajan. Our own code, no outside service.
// The live site is one small server that also serves every page, so the desk must never be able to slow it or fill its memory:
//  - each visitor may ask only so often, and the desk as a whole may be asked only so often (a visitor who pretends to be
//    many visitors still meets the limit for the whole desk)
//  - documents for the whole desk come in at a steady pace (a few at once, then one a second), so a burst of large files
//    cannot take the processor from the pages
//  - only a few document requests are let in at the same time, and a body is read with a hard limit on size and on time
//  - a page on another website may not use the desk through a visitor's browser, unless that website is listed in
//    AJAN_ALLOWED_ORIGINS (addresses with a comma between them, for example https://hfl-pass.com)
// Settings (all optional): AJAN_ALLOWED_ORIGINS, AJAN_CLIENT_IP_HEADER, AJAN_MAX_UPLOAD_MB, SITE_ORIGIN.

export class Refuse extends Error { // a request that is turned away, with the answer to give
  constructor(status, message, headers) { super(message); this.status = status; this.headers = headers || {}; }
}
export const json = (status, body, headers) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(headers || {}) } });

// ---------- who is asking ----------
// The header that carries the visitor's address is set by the host in front of this server, and only that header can be
// believed: on Netlify it is x-nf-client-connection-ip, on Render (behind its Cloudflare edge) it is cf-connecting-ip.
const ipHeader = () => process.env.AJAN_CLIENT_IP_HEADER || (process.env.AWS_LAMBDA_FUNCTION_NAME ? 'x-nf-client-connection-ip' : process.env.RENDER ? 'cf-connecting-ip' : '');
export function clientKey(req) {
  const h = ipHeader(); let v = h ? req.headers.get(h) : '';
  if (!v) { const x = req.headers.get('x-forwarded-for') || ''; v = x.slice(x.lastIndexOf(',') + 1); } // the entry added by the nearest proxy
  v = String(v || '').trim().toLowerCase().slice(0, 64);
  if (!v) return 'unknown';
  return v.indexOf(':') >= 0 && v.indexOf('.') < 0 ? v.split(':').slice(0, 4).join(':') : v; // one home or phone network holds a whole IPv6 block
}

// ---------- how often ----------
// Counts per minute: "each" for one visitor and "all" for everybody together. The table of visitors cannot grow without end,
// and nobody can empty it: it starts afresh only when the minute is over. Returns '' (go ahead), 'slow' (this visitor has
// asked too often) or 'busy' (the desk as a whole is at its limit).
function counter(each, all, windowMs = 60000, maxKeys = 5000) {
  let start = 0, total = 0; const seen = new Map();
  return (key, now = Date.now()) => {
    if (now - start >= windowMs || now < start) { start = now; total = 0; seen.clear(); }
    if (total >= all) return 'busy';
    let k = key, c = seen.get(k);
    if (c === undefined && seen.size >= maxKeys) { k = '*'; c = seen.get(k); } // the table is full: late-comers share one small allowance
    if ((c || 0) >= each) return 'slow';
    seen.set(k, (c || 0) + 1); total++; return '';
  };
}
const clampNum = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) && v !== '' && v !== undefined && v !== null ? Math.min(hi, Math.max(lo, n)) : d; };
export function makeGuard(o = {}) {
  const cfg = { chatEach: 30, chatAll: 1200, docEach: 8, docAll: 60, docBurst: 10, docPerSecond: 1, getEach: 60, getAll: 1800, inFlight: 4, inFlightEach: 2, ...o };
  const windows = { chat: counter(cfg.chatEach, cfg.chatAll), doc: counter(cfg.docEach, cfg.docAll), get: counter(cfg.getEach, cfg.getAll) };
  const flying = new Map(); let total = 0;
  // Documents also come in at a steady pace for the whole desk: a few at once ("docBurst"), then "docPerSecond" a second.
  // Without this, many visitors sending large files in the same seconds could take the processor of the small live server
  // from the pages for a while, although each of them stays inside the limits for a minute.
  let tokens = cfg.docBurst, last = 0;
  const paced = (now) => { if (now < last) last = now; tokens = Math.min(cfg.docBurst, tokens + ((now - last) / 1000) * cfg.docPerSecond); last = now; return tokens >= 1; };
  return {
    cfg,
    take(kind, key, now = Date.now()) {
      if (kind === 'doc' && !paced(now)) return 'busy'; // nothing is counted against the visitor or against the minute
      const l = windows[kind](key, now);
      if (!l && kind === 'doc') tokens -= 1;
      return l;
    },
    // One document request comes in. Returns the function that lets it out again, or null when the desk is full.
    enter(key) {
      const mine = flying.get(key) || 0;
      if (total >= cfg.inFlight || mine >= cfg.inFlightEach) return null;
      flying.set(key, mine + 1); total++; let out = false;
      return () => { if (out) return; out = true; total--; const m = (flying.get(key) || 1) - 1; if (m > 0) flying.set(key, m); else flying.delete(key); };
    },
    inside: () => total,
  };
}
export const MAX_JSON = 5_000_000; // a request written as JSON (files inside it as text or base64)
export const SMALL = 64_000; // a request this small cannot hold a large file
// Files sent as a form. A host that hands over each request whole (Netlify functions) takes 6 MB for one request and
// less for files, so the desk asks for no more than 4 MB there and says so, instead of leaving the refusal to the host.
export const maxUpload = () => { const whole = handedOverWhole(); return Math.round(clampNum(process.env.AJAN_MAX_UPLOAD_MB, whole ? 4 : 10, 1, whole ? 4 : 32) * 1_000_000); };

// ---------- from where ----------
// '' = our own page or no browser at all; an address = a listed website (it gets the headers that let its page read the answer);
// null = a page on a website that is not listed.
export function originCheck(req) {
  const origin = req.headers.get('origin') || '', site = req.headers.get('sec-fetch-site') || '';
  const listed = (process.env.AJAN_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
  if (origin && origin !== 'null' && listed.includes(origin)) return origin;
  if (site === 'same-origin' || site === 'none') return '';
  if (site === 'cross-site' || site === 'same-site') return null;
  if (!origin) return ''; // not a browser (or a very old one): the limits above still apply
  let host = ''; try { host = new URL(origin).host; } catch { return null; }
  const mine = [req.headers.get('host'), req.headers.get('x-forwarded-host')]; try { mine.push(new URL(req.url).host); } catch { /* no address */ }
  if (process.env.SITE_ORIGIN) { try { mine.push(new URL(process.env.SITE_ORIGIN).host); } catch { /* not an address */ } }
  return mine.some((h) => h && h.toLowerCase() === host.toLowerCase()) ? '' : null;
}
export const corsHeaders = (origin) => (origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {});
export function preflight(req) {
  const origin = originCheck(req);
  if (!origin) return new Response(null, { status: origin === null ? 403 : 204, headers: { 'Cache-Control': 'no-store' } });
  return new Response(null, { status: 204, headers: { ...corsHeaders(origin), 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '600' } });
}

// ---------- the body ----------
// Reads the body of a request into one block of memory, and stops at "cap" bytes or after "ms" milliseconds, whichever
// comes first. The size a client states is not believed: the bytes are counted as they arrive.
const bodies = new WeakMap(), LATE = Symbol('late'); // request -> { reader, done, seen, gaveUp }: what letGo needs to know
export async function readBody(req, cap, ms = 15000) {
  const stated = Number(req.headers.get('content-length') || 0);
  if (stated > cap) throw Object.assign(new Refuse(413, 'too large'), { cap });
  if (!req.body) return Buffer.alloc(0);
  const reader = req.body.getReader(), st = { reader, done: false, seen: 0, gaveUp: false }, parts = []; let size = 0, timer;
  bodies.set(req, st);
  const late = new Promise((ok) => { timer = setTimeout(() => ok(LATE), ms); }); // always settles if the body has not ended; the timer is cleared below when it has
  try {
    for (;;) {
      const got = await Promise.race([reader.read(), late]);
      if (got === LATE) throw new Refuse(408, 'too slow');
      if (got.done) break;
      size += got.value.byteLength; st.seen = size;
      if (size > cap) throw Object.assign(new Refuse(413, 'too large'), { cap });
      parts.push(got.value);
    }
  } catch (e) { st.gaveUp = true; if (e instanceof Refuse) throw e; throw new Refuse(400, 'bad request'); } finally { clearTimeout(timer); }
  st.done = true;
  const out = Buffer.allocUnsafeSlow(size); let at = 0; // its own block of memory, so it can be handed to the worker without a copy
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}

// ---------- what is left of a body ----------
// A request can be answered before its body was read to the end: it was turned away (the desk is busy, the visitor asked
// too often), or it was too large or too slow. What is then still on the line decides what the connection is good for.
//  - Read and dropped to its end, the connection is clean and serves the next request. That matters, because the host in
//    front of this server uses one connection for many visitors, one request after the other.
//  - Left unread, the connection must end with the answer ("Connection: close"). If the answer said "keep it" instead, the
//    server would neither read the rest nor close the line, and the next request sent on it (which can be another
//    visitor's page) would wait until the server's own idle timer closes the line: six seconds with Node's settings.
//    This was measured on this site's server, with a 300 KB upload that had been turned away.
// So the rest is read and dropped when that costs little: always when it is small, and for a larger one while a budget
// lasts ("burst" bytes at once, then "perSecond"), so that a rush of refused uploads cannot keep the server busy with
// reading. In every other case the caller is told 'close' and puts "Connection: close" on the answer.
export function makeDrainPool({ burst = 32_000_000, perSecond = 8_000_000 } = {}) {
  let left = burst, last = 0;
  return {
    take(n, now = Date.now()) { if (now < last) last = now; left = Math.min(burst, left + ((now - last) / 1000) * perSecond); last = now; if (!(n <= left)) return false; left -= n; return true; },
    left: () => left,
  };
}
const drainPool = makeDrainPool();
// A host that hands over each request whole (Netlify functions) has nothing left on a line.
const handedOverWhole = () => !!(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT || process.env.NETLIFY);
// Returns 'clean' (nothing is left), 'draining' (the rest is being read and dropped; the connection can be kept) or
// 'close' (the rest stays unread: the answer must end the connection).
//
// The body is never cancelled here, and must not be anywhere else. On this site's server the body is a Node stream seen
// through Readable.toWeb, and with Node 22 a cancel in the moment the request arrives stops the whole server: the Node
// stream still hands over a piece it had in hand, and the adapter throws "Controller is already closed" where nothing can
// catch it. This happened on the site's server while this was being written. An unread body is simply left alone: the
// server closes the line with the answer, or by its idle timer, and the stream ends with the line.
export function letGo(req, { small = 262144, most = 2 * maxUpload(), ms = 15000, pool = drainPool } = {}) {
  const st = bodies.get(req);
  if (st ? st.done : !req.body || req.bodyUsed) return 'clean';
  if (handedOverWhole()) return 'clean';
  const stated = Number(req.headers.get('content-length') || 0), need = stated - (st ? st.seen : 0);
  // given up on (too large, too slow, broken), no size stated (sent in pieces), more than twice what one message may hold, or no budget left: not read
  if ((st && st.gaveUp) || req.headers.get('transfer-encoding') || !(need <= most) || (need > small && !pool.take(need))) return 'close';
  let reader; try { reader = st ? st.reader : req.body.getReader(); } catch { return 'close'; }
  let over = false; const timer = setTimeout(() => { over = true; }, ms); if (timer.unref) timer.unref(); // a rest that does not come is not waited for: the server's idle timer closes the line
  (async () => {
    try { for (let seen = 0; seen <= need && !over;) { const { done, value } = await reader.read(); if (done) break; seen += value.byteLength; } } catch { /* the line dropped: nothing is left to read */ }
    over = true; clearTimeout(timer);
  })(); // more than was stated cannot arrive on a real line; if it did, reading would stop there
  return 'draining';
}

// ---------- a form with files ----------
// multipart/form-data, read in one pass with our own small reader. Returns { fields: { name: text }, files: [{ name, start, end }] }
// where start and end are places in "buf". At most 40 parts; a field holds at most 64,000 bytes.
export function parseForm(buf, contentType) {
  const m = /boundary=(?:"([^"]{1,200})"|([^;\s"]{1,200}))/i.exec(String(contentType || ''));
  if (!m) throw new Refuse(400, 'bad request');
  const mark = Buffer.from('--' + (m[1] || m[2]), 'latin1'), next = Buffer.concat([Buffer.from('\r\n'), mark]);
  const fields = Object.create(null), files = []; let pos = buf.indexOf(mark);
  if (pos < 0) throw new Refuse(400, 'bad request');
  for (let n = 0; n < 41; n++) {
    let at = pos + mark.length;
    if (buf[at] === 0x2d && buf[at + 1] === 0x2d) return { fields, files }; // the closing mark
    while (at < buf.length && (buf[at] === 0x20 || buf[at] === 0x09)) at++;
    if (buf[at] === 0x0d && buf[at + 1] === 0x0a) at += 2; else throw new Refuse(400, 'bad request');
    const headEnd = buf.indexOf('\r\n\r\n', at);
    if (headEnd < 0 || headEnd - at > 4096) throw new Refuse(400, 'bad request');
    const head = buf.toString('utf8', at, headEnd), start = headEnd + 4, end = buf.indexOf(next, start);
    if (end < 0) throw new Refuse(400, 'bad request');
    const name = (/\bname="([^"]{0,200})"/i.exec(head) || [])[1], file = /\bfilename="([^"]{0,400})"/i.exec(head);
    if (n === 40) throw new Refuse(400, 'too many parts');
    if (file) { if (end > start || file[1]) files.push({ name: file[1].replace(/%22/g, '"').replace(/%0[AD]/gi, ' '), start, end }); }
    else if (name && fields[name] === undefined) fields[name] = buf.toString('utf8', start, Math.min(end, start + 64000));
    pos = end + 2;
  }
  throw new Refuse(400, 'bad request');
}
