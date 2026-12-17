// Public read of the Pramana Chain (blocks, validator public keys, threshold). Sealing is done by the staff-only action with CHAIN_SEAL_TOKEN.
import { ok, fail } from './_lib.mjs';
import { sealBlock } from './_chain.mjs';
const svc = () => { const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY; return url && key ? { url: url.replace(/\/$/, ''), key } : null; };
async function rest(s, method, table, query, body) {
  const r = await fetch(`${s.url}/rest/v1/${table}${query ? '?' + query : ''}`, { method, headers: { apikey: s.key, Authorization: `Bearer ${s.key}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`db ${r.status}`);
  return r.json().catch(() => null);
}
const validators = () => { try { return JSON.parse(process.env.CHAIN_VALIDATOR_PUBLIC || '[]'); } catch { return []; } };
export default async (req) => {
  const s = svc(); if (!s) return fail(503, 'Chain is not switched on yet');
  if (req.method === 'GET') {
    const blocks = await rest(s, 'GET', 'chain_blocks', 'select=*&order=height.asc&limit=10000').catch(() => null);
    if (!blocks) return fail(502, 'Please try again in a moment');
    return ok({ name: 'Pramana Chain', issuer: 'House for Learning', threshold: Number(process.env.CHAIN_THRESHOLD || 2), validators: validators(), blocks });
  }
  const body = await req.json().catch(() => ({}));
  if (body.action !== 'seal' || !process.env.CHAIN_SEAL_TOKEN || body.token !== process.env.CHAIN_SEAL_TOKEN) return fail(403, 'Staff only');
  const keys = JSON.parse(process.env.CHAIN_VALIDATOR_PRIVATE || '[]'); if (!keys.length) return fail(503, 'No validator keys set');
  const blocks = await rest(s, 'GET', 'chain_blocks', 'select=height,hash,codes&order=height.asc&limit=10000');
  const last = blocks.length ? blocks[blocks.length - 1] : null;
  const done = new Set(blocks.flatMap((b) => b.codes));
  const all = await rest(s, 'GET', 'lms_accreditations', 'select=code,entry_hash,seq&order=seq.asc&limit=100000');
  const fresh = all.filter((e) => !done.has(e.code));
  if (!fresh.length) return ok({ sealed: 0 });
  const b = sealBlock(last, fresh, keys);
  await rest(s, 'POST', 'chain_blocks', '', b);
  return ok({ sealed: fresh.length, height: b.height });
};
