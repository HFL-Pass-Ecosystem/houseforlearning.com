// TEST ONLY. A tiny stand-in for Supabase on this machine: the PostgREST query forms that
// netlify/functions/*.mjs use (eq./order/limit/select, POST, PATCH, DELETE) over a local Postgres,
// plus GoTrue /auth/v1/user that maps a bearer token "test-<uuid>" to that test user.
import http from 'node:http';
import pg from 'pg';

const pool = new pg.Pool({ host: '/tmp/pgt', port: 5499, user: 'postgres', database: process.env.E2E_DB || 'e2e' });
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Error('bad ident ' + s); return '"' + s + '"'; };

function parseFilters(sp, params) {
  const where = [];
  for (const [k, v] of sp) {
    if (['select', 'order', 'limit'].includes(k)) continue;
    const m = v.match(/^(eq|neq|gt|lt|gte|lte)\.(.*)$/s);
    if (!m) throw new Error('unsupported filter ' + k + '=' + v);
    const op = { eq: '=', neq: '<>', gt: '>', lt: '<', gte: '>=', lte: '<=' }[m[1]];
    let val = m[2];
    if (val === 'true' || val === 'false') { where.push(`${ident(k)} ${op} ${val}`); continue; }
    // Before and after (gt, lt, gte, lte) are compared in the column's own type, as PostgREST does: as text, two times on the
    // same day or the numbers 9 and 10 come out in the wrong order.
    params.push(val); where.push(m[1] === 'eq' || m[1] === 'neq' ? `${ident(k)}::text ${op} $${params.length}` : `${ident(k)} ${op} $${params.length}`);
  }
  return where.length ? ' where ' + where.join(' and ') : '';
}

async function rest(req, res, table, sp, body) {
  const params = [];
  const t = 'public.' + ident(table);
  const sel = sp.get('select') ? sp.get('select').split(',').map(ident).join(',') : '*';
  let sql;
  if (req.method === 'GET') {
    sql = `select ${sel} from ${t}${parseFilters(sp, params)}`;
    if (sp.get('order')) sql += ' order by ' + sp.get('order').split(',').map((o) => { const [c, d] = o.split('.'); return ident(c) + (d === 'desc' ? ' desc' : ' asc'); }).join(',');
    if (sp.get('limit')) sql += ' limit ' + Number(sp.get('limit'));
  } else if (req.method === 'POST') {
    const rows = Array.isArray(body) ? body : [body];
    const cols = Object.keys(rows[0]);
    const vals = rows.map((r) => '(' + cols.map((c) => { params.push(typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c]) : r[c]); return '$' + params.length; }).join(',') + ')');
    sql = `insert into ${t} (${cols.map(ident).join(',')}) values ${vals.join(',')} returning *`;
  } else if (req.method === 'PATCH') {
    const sets = Object.entries(body).map(([c, v]) => { params.push(typeof v === 'object' && v !== null ? JSON.stringify(v) : v); return `${ident(c)} = $${params.length}`; });
    sql = `update ${t} set ${sets.join(',')}${parseFilters(sp, params)} returning *`;
  } else if (req.method === 'DELETE') {
    const where = parseFilters(sp, params);
    if (!where) throw new Error('DELETE needs a filter'); // as on Supabase, where a delete with no filter is refused
    sql = `delete from ${t}${where} returning *`;
  } else throw new Error('method');
  const r = await pool.query(sql, params);
  const prefer = req.headers['prefer'] || '';
  if (req.method === 'DELETE' && !prefer.includes('return=representation')) { res.writeHead(204); return res.end(); }
  res.writeHead(req.method === 'POST' ? 201 : 200, { 'Content-Type': 'application/json' });
  res.end(req.method === 'GET' || prefer.includes('return=representation') ? JSON.stringify(r.rows) : '');
}

export function start(port) {
  const srv = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const u = new URL(req.url, 'http://x');
    try {
      if (u.pathname === '/auth/v1/user') {
        const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
        const m = tok.match(/^test-([0-9a-f-]{36})$/);
        if (!m) { res.writeHead(401); return res.end('{}'); }
        const r = await pool.query('select id, email from auth.users where id = $1', [m[1]]);
        if (!r.rows[0]) { res.writeHead(401); return res.end('{}'); }
        res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r.rows[0]));
      }
      const m = u.pathname.match(/^\/rest\/v1\/([a-z_]+)$/);
      if (!m) { res.writeHead(404); return res.end('{}'); }
      await rest(req, res, m[1], u.searchParams, raw ? JSON.parse(raw) : null);
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ message: String(e.message) }));
    }
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok({ srv, pool })));
}
