// /api/files?t=<signed link>: the private vault for tutor ID, police clearance and complaint evidence.
//   PUT  with an upload link   -> stores the file (PDF, JPG or PNG, 5 MB at most, never overwritten)
//   GET  with a view link      -> sends the file (links are made by vidyapeetha.mjs for the desk only and last 5 minutes)
import fs from 'node:fs';
import { ok, fail } from './_lib.mjs';
import { authOn } from './_auth.mjs';
import { MAX_BYTES, MIME, TYPES, readLink, storeFile, vaultFile } from './_files.mjs';

export default async (req) => {
  if (!authOn()) return fail(503, 'Files are not switched on yet');
  const tok = new URL(req.url).searchParams.get('t') || '';
  if (req.method === 'PUT') {
    const p = readLink(tok, 'put');
    if (!p) return fail(403, 'This upload link has expired');
    const type = String(req.headers.get('content-type') || '').split(';')[0].trim();
    const ext = p.split('.').pop();
    if (!TYPES[type] || TYPES[type] !== ext) return fail(400, 'Please choose a PDF, JPG or PNG file');
    if (Number(req.headers.get('content-length') || 0) > MAX_BYTES) return fail(413, 'The file is over 5 MB');
    const bytes = Buffer.from(await req.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_BYTES) return fail(413, 'The file is empty or over 5 MB');
    const r = storeFile(p, bytes);
    return r === 'ok' ? ok({ ok: true }) : fail(r === 'exists' ? 409 : 400, 'Not stored');
  }
  if (req.method === 'GET') {
    const p = readLink(tok, 'get');
    const f = p && vaultFile(p);
    if (!f || !fs.existsSync(f)) return fail(404, 'No file');
    return new Response(fs.readFileSync(f), { status: 200, headers: { 'Content-Type': MIME[p.split('.').pop()], 'Cache-Control': 'no-store', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' } });
  }
  return fail(405, 'Use PUT or GET');
};
