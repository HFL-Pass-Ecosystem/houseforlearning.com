// House for Learning: one small Node server for Render. It serves the site/ folder and runs the same
// functions as before (netlify/functions) at /api/*, so nothing in the pages or functions changes.
// Headers and redirects are read from netlify.toml so the two never drift. No dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { joinCfg, MEMBER_COOKIE, withoutMembers } from './netlify/functions/_joined.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(ROOT, 'site');
const FUNCS = path.join(ROOT, 'netlify', 'functions');
const PORT = Number(process.env.PORT || 10000);

// ---- netlify.toml: header values for /* and the redirect rules
const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
const HEADERS = {};
{
  const m = toml.match(/\[headers\.values\]([\s\S]*?)(?=\n\[|$)/);
  for (const line of (m ? m[1] : '').split('\n')) {
    const k = line.match(/^\s*([A-Za-z-]+)\s*=\s*"((?:[^"\\]|\\.)*)"/);
    if (k) HEADERS[k[1]] = k[2].replace(/\\"/g, '"');
  }
}
const REDIRECTS = [...toml.matchAll(/\[\[redirects\]\]([\s\S]*?)(?=\n\[\[|\n\[|$)/g)].map((b) => {
  const g = (k) => (b[1].match(new RegExp('^\\s*' + k + '\\s*=\\s*"?([^"\\n]+)"?', 'm')) || [])[1];
  return { from: g('from'), to: g('to'), status: Number(g('status') || 301) };
}).filter((r) => r.from && r.to);

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf', '.csv': 'text/csv; charset=utf-8' };
const COMPRESS = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg', '.txt', '.xml', '.csv', '.webmanifest']);

function sendHeaders(res, extra) { for (const [k, v] of Object.entries({ ...HEADERS, ...extra })) res.setHeader(k, v); }

async function runFunction(name, req, res, url) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name) || !fs.existsSync(path.join(FUNCS, name + '.mjs'))) return false;
  const mod = await import(pathToFileURL(path.join(FUNCS, name + '.mjs')).href);
  if (typeof mod.default !== 'function') return false;
  const init = { method: req.method, headers: req.headers };
  if (req.method !== 'GET' && req.method !== 'HEAD') { init.body = Readable.toWeb(req); init.duplex = 'half'; }
  const proto = req.headers['x-forwarded-proto'] || 'http';
  const r = await mod.default(new Request(new URL(url.pathname + url.search, proto + '://' + (req.headers.host || 'localhost')), init), {});
  res.statusCode = r.status;
  sendHeaders(res, {});
  r.headers.forEach((v, k) => { if (k !== 'set-cookie') res.setHeader(k, v); });
  const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  if (cookies.length) res.setHeader('set-cookie', cookies);
  res.end(Buffer.from(await r.arrayBuffer()));
  return true;
}

// ---- the shared members pages (/members, /members/...) shown at this site's own address, once the join is switched on
const MEMBER_PATH = /^\/(members|static|careers|events|channels|umi)(\/|$)/; // the menu of the members pages links to these
const PASS_ON = ['accept', 'accept-language', 'content-type', 'user-agent', 'range'];
const DROP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'content-encoding', 'content-length', 'set-cookie']);

async function serveMembers(req, res, url, c) {
  const p = url.pathname.replace(/\/$/, ''), get = req.method === 'GET' || req.method === 'HEAD';
  const go = (to, cookies) => { sendHeaders(res, { Location: to, 'Cache-Control': 'no-store' }); if (cookies) res.setHeader('set-cookie', cookies); res.statusCode = 303; res.end(); };
  // people here sign in with this site's own login; ?own=1 keeps the service's own form for staff
  if (get && p === '/members/login' && !url.searchParams.has('own') && !url.searchParams.has('note')) return go('/my-spaces.html');
  if (get && p === '/members/join') return go('/my-spaces.html');
  if (get && p === '/members/logout') return go('/index.html', ['hfl_session', 'hfl_in'].map((n) => `${n}=; Path=/; Max-Age=0; Secure; SameSite=Lax`).concat(withoutMembers(new Response()).headers.getSetCookie()));
  if (p === '/members/joined') { res.statusCode = 404; return res.end('Not found'); } // server to server only
  if (!get && req.method !== 'POST') { res.statusCode = 405; return res.end('Not allowed'); }
  const origin = req.headers.origin;
  if (!get && origin && (() => { try { return new URL(origin).host; } catch { return ''; } })() !== req.headers.host) { res.statusCode = 403; return res.end('Forbidden'); }
  const headers = {};
  for (const k of PASS_ON) if (req.headers[k]) headers[k] = req.headers[k];
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (ip) headers['x-forwarded-for'] = ip;
  // only the members cookie goes there; this site's own sign-in never leaves this server
  const m = String(req.headers.cookie || '').match(new RegExp(`(?:^|; )${MEMBER_COOKIE}=([^;]+)`));
  if (m) headers.cookie = `${MEMBER_COOKIE}=${m[1]}`;
  const init = { method: req.method, headers, redirect: 'manual', signal: AbortSignal.timeout(60000) };
  if (!get) {
    const parts = []; let n = 0;
    for await (const b of req) { n += b.length; if (n > 2000000) { res.statusCode = 413; return res.end('Too large'); } parts.push(b); }
    init.body = Buffer.concat(parts);
  }
  let r, body;
  try { r = await fetch(c.url + url.pathname + url.search, init); body = Buffer.from(await r.arrayBuffer()); } catch {
    res.statusCode = 502; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('The members pages are not answering. Please try again in a minute.');
  }
  res.statusCode = r.status;
  r.headers.forEach((v, k) => { if (!DROP.has(k)) res.setHeader(k, v); });
  const cookies = r.headers.getSetCookie().filter((v) => v.startsWith(`${MEMBER_COOKIE}=`));
  if (cookies.length) res.setHeader('set-cookie', cookies);
  res.end(body);
}

function serveFile(req, res, file, status = 200) {
  const ext = path.extname(file).toLowerCase();
  const st = fs.statSync(file);
  const etag = 'W/"' + st.size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"';
  sendHeaders(res, { 'Content-Type': TYPES[ext] || 'application/octet-stream', ETag: etag, 'Cache-Control': 'public, max-age=0, must-revalidate' });
  if (status === 200 && req.headers['if-none-match'] === etag) { res.statusCode = 304; return res.end(); }
  res.statusCode = status;
  if (req.method === 'HEAD') return res.end();
  const ae = String(req.headers['accept-encoding'] || '');
  if (COMPRESS.has(ext) && /\bgzip\b/.test(ae) && st.size > 512) {
    res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding');
    return fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res);
  }
  res.setHeader('Content-Length', st.size);
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { res.statusCode = 400; return res.end('Bad request'); }
    if (p === '/healthz') { res.statusCode = 200; return res.end('ok'); }
    const join = joinCfg();
    if (join && MEMBER_PATH.test(p)) return await serveMembers(req, res, url, join);
    // redirects from netlify.toml
    for (const r of REDIRECTS) {
      let to = null;
      if (r.from.endsWith('/*')) { const base = r.from.slice(0, -1); if (p.startsWith(base)) to = r.to.replace(':splat', p.slice(base.length)); }
      else if (r.from === p) to = r.to;
      if (!to) continue;
      const fm = to.match(/^\/\.netlify\/functions\/([a-z0-9-]+)/);
      if (fm) { if (await runFunction(fm[1], req, res, url)) return; continue; }
      if (r.status >= 300 && r.status < 400) { sendHeaders(res, { Location: to + url.search }); res.statusCode = r.status; return res.end(); }
    }
    // static files
    let file = path.normalize(path.join(SITE, p));
    if (!file.startsWith(SITE)) { res.statusCode = 403; return res.end('Forbidden'); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file) && !path.extname(file) && fs.existsSync(file + '.html')) file += '.html';
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return serveFile(req, res, file);
    const nf = path.join(SITE, '404.html');
    if (fs.existsSync(nf)) return serveFile(req, res, nf, 404);
    res.statusCode = 404; res.end('Not found');
  } catch (e) {
    console.error('request failed:', e && e.message);
    if (!res.headersSent) res.statusCode = 500;
    res.end('Something went wrong');
  }
});
server.listen(PORT, () => console.log('House for Learning server on port', PORT));

// the daily safety sweep (was a Netlify scheduled function): once a day, soon after 02:00 UTC
let lastRun = '';
setInterval(async () => {
  const now = new Date(), day = now.toISOString().slice(0, 10);
  if (now.getUTCHours() !== 2 || lastRun === day) return;
  lastRun = day;
  try {
    const mod = await import(pathToFileURL(path.join(FUNCS, 'vidyapeetha-daily.mjs')).href);
    await mod.default(new Request('http://localhost/'), {});
    console.log('daily sweep done', day);
  } catch (e) { console.error('daily sweep failed:', e && e.message); }
}, 10 * 60 * 1000);

// Pramana Chain: seal new certificates into a block once a day, soon after 03:00 UTC (needs CHAIN_SEAL_TOKEN and the validator keys).
let lastSeal = '';
setInterval(async () => {
  const now = new Date(), day = now.toISOString().slice(0, 10);
  if (now.getUTCHours() !== 3 || lastSeal === day || !process.env.CHAIN_SEAL_TOKEN) return;
  lastSeal = day;
  try {
    const mod = await import(pathToFileURL(path.join(FUNCS, 'chain.mjs')).href);
    const r = await mod.default(new Request('http://localhost/', { method: 'POST', body: JSON.stringify({ action: 'seal', token: process.env.CHAIN_SEAL_TOKEN }) }));
    console.log('chain seal', day, await r.text());
  } catch (e) { console.error('chain seal failed:', e && e.message); }
}, 10 * 60 * 1000);
