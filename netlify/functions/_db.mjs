// House for Learning own database. One small data layer for every function.
// It keeps the data in a SQLite file on the Render persistent disk (folder DATA_DIR, default ./data) and answers the
// same calls the functions used to send to the old hosted database: GET, POST, PATCH and DELETE on a table, with the
// same filter words (eq, neq, gt, gte, lt, lte, like, ilike, in, is, not), order, limit, offset, select, on_conflict
// and the Prefer words return=representation|minimal and resolution=merge-duplicates|ignore-duplicates.
// So the function code keeps its shape and only the place the data lives has changed.
//
// Settings (names only, never values):
//   DATA_DIR   folder on the persistent disk (default ./data). The database file is DATA_DIR/hfl.sqlite.
//   HFL_DB     set to off to switch the database off (the functions then answer 503, as they did before set-up).
//
// Needs Node 22.13 or newer (node:sqlite is built in, no extra package). Node 24 is set in .node-version.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// ---------------------------------------------------------------- schema
// One line per column: "name type flags". Types: uuid text ts date json bool int num serial.
// Flags: pk req uniq ref=table(col) cascade setnull, and =default (now uuid seq [] {} true false 0 '' or plain text).
const TABLES = {
  // Sign-in (our own, replaces the hosted sign-in service)
  auth_users: { cols: ['id uuid pk =uuid', 'email text req uniq', 'password_hash text', "full_name text req =''", 'confirmed bool req =false',
    'token_ver int req =0', 'created_at ts req =now', 'last_login ts'] },
  auth_codes: { cols: ['id serial pk', 'user_id uuid req ref=auth_users(id) cascade', 'kind text req', 'code_hash text req', 'link_hash text req',
    'created_at ts req =now', 'expires_at ts req', 'tries int req =0'], index: ['user_id'] },
  members: { cols: ['id uuid pk ref=auth_users(id) cascade', 'created_at ts req =now', 'full_name text', 'plan text req =free',
    'learning_record json req ={}', 'role text req =learner', 'email text'], index: ['email'] },
  signin_handoff: { cols: ['wait_id text pk', 'access_token text req', "refresh_token text req =''", 'created_at ts req =now'], index: ['created_at'],
    check: ["length(wait_id) = 32 AND wait_id NOT GLOB '*[^a-f0-9]*'"] },
  // Messages and opinions
  messages: { cols: ['id serial pk', 'created_at ts req =now', 'ref text req uniq', 'name text', 'email text', 'topic text', 'message text req',
    'page text', 'site text', 'status text req =new'], check: ["status IN ('new','replied','closed')"] },
  opinions: { cols: ['id serial pk', 'created_at ts req =now', 'ref text req uniq', 'rating int', 'comment text', 'page text', 'site text'],
    check: ['rating IS NULL OR rating BETWEEN 1 AND 5'] },
  ajan_consent: { cols: ['id serial pk', 'client_id text req', 'email text', 'terms_version text req', 'adult_professional bool req',
    'marketing_opt_in bool req =false', 'interests json req =[]', 'skipped_interests bool req =false', 'accepted_at ts req =now', 'user_agent text'],
    index: ['client_id,accepted_at'], check: ["length(client_id) = 32 AND client_id NOT GLOB '*[^a-f0-9]*'"] },
  karma_events: { cols: ['id serial pk', 'created_at ts req =now', 'user_id uuid ref=auth_users(id) cascade', 'email text req', 'member_id text',
    'site text req =houseforlearning.com', 'action text req', 'ref text req', 'points int req', 'label text'],
    unique: [['email', 'action', 'ref']], index: ['email,created_at'], check: ['points BETWEEN 1 AND 100'] },
  ai_services_saved: { cols: ['name text pk', "website text req =''", 'provider text req =none', "env text req =''", "base_url text req =''",
    "model text req =''", "coupon text req =''", "key_enc text req =''", "updated_by text req =''", 'updated_at ts req =now'] },
  // Learning core
  lms_enrolments: { cols: ['id uuid pk =uuid', 'user_id uuid req ref=auth_users(id) cascade', 'course_key text req', 'title text req', 'total int req =1',
    'done json req =[]', 'last_unit int', 'status text req =active', 'pay_method text', 'pay_ref text', 'pay_status text req =test_paid',
    'enrolled_at ts req =now', 'updated_at ts req =now', 'completed_at ts'], unique: [['user_id', 'course_key']] },
  lms_attempts: { cols: ['id uuid pk =uuid', 'user_id uuid req ref=auth_users(id) cascade', 'course_key text req', 'score int req', 'max int req',
    'pct int req', 'passed bool req', 'answers json req =[]', 'created_at ts req =now', "assessment_version text req =legacy", 'integrity json'],
    index: ['user_id,course_key'] },
  lms_certificates: { cols: ['code text pk', 'user_id uuid req ref=auth_users(id) cascade', 'course_key text req', 'title text req', 'holder text req',
    'pct int req', 'issued_at ts req =now', 'issuer_key text req =house-for-learning', 'issuer_name text req =House for Learning',
    'issuer_domain text req =houseforlearning.com'], unique: [['user_id', 'course_key']] },
  lms_notifications: { cols: ['id uuid pk =uuid', 'user_id uuid req ref=auth_users(id) cascade', 'kind text req', 'body text req', 'read bool req =false',
    'created_at ts req =now'], index: ['user_id,read'] },
  lms_courses: { cols: ['id uuid pk =uuid', 'ckey text uniq', 'author_id uuid req ref=auth_users(id) cascade', "author_name text req =''", 'title text req',
    "summary text req =''", 'modules json req =[]', 'quiz json req =[]', 'price_usd num req =0', 'status text req =draft', "review_note text req =''",
    'reviewer_id uuid', 'created_at ts req =now', 'updated_at ts req =now', 'published_at ts'], index: ['author_id', 'status'] },
  lms_sales: { cols: ['id uuid pk =uuid', 'course_id uuid req', 'course_key text req', 'author_id uuid req', 'buyer_id uuid req', 'price_usd num req =0',
    'author_share num req =0', 'platform_share num req =0', 'test bool req =true', 'created_at ts req =now'], index: ['author_id'] },
  lms_board: { cols: ['id uuid pk =uuid', 'user_id uuid req ref=auth_users(id) cascade', 'kind text req =own', 'body text req', 'color text req =ivory',
    "link text req =''", 'due date', 'done bool req =false', "day text req =''", 'created_by uuid', 'created_at ts req =now'], index: ['user_id,done'] },
  lms_assignments: { cols: ['id uuid pk =uuid', 'course_id uuid req ref=lms_courses(id) cascade', 'created_by uuid req ref=auth_users(id) cascade',
    'title text req', 'directions text req', 'outcomes json req =[]', 'rubric json req =[]', 'certificate_required bool req =false',
    'pass_percent int req =70', 'status text req =draft', "review_note text req =''", 'created_at ts req =now', 'updated_at ts req =now'],
    index: ['course_id,status,created_at'], check: ['pass_percent BETWEEN 1 AND 100', "status IN ('draft','review','changes','published')"] },
  lms_assignment_submissions: { cols: ['id uuid pk =uuid', 'assignment_id uuid req ref=lms_assignments(id) cascade', 'user_id uuid req ref=auth_users(id) cascade',
    'attempt int req', 'response text req', "evidence_url text req =''", 'rubric_scores json req =[]', "feedback text req =''", 'score num', 'max_points num',
    'status text req =submitted', 'grader_id uuid ref=auth_users(id) setnull', 'submitted_at ts req =now', 'graded_at ts'],
    unique: [['assignment_id', 'user_id', 'attempt']], index: ['assignment_id,user_id,attempt', 'assignment_id,status,submitted_at'],
    check: ['attempt > 0', "status IN ('submitted','graded')"] },
  lms_quiz_bank: { cols: ['course_key text pk', 'assessment json req ={"questions":[]}', 'answer_key text req', 'version text req =v1', 'active bool req =true',
    'reviewed_at ts', 'created_at ts req =now', 'updated_at ts req =now'],
    check: ["length(answer_key) BETWEEN 1 AND 60 AND answer_key NOT GLOB '*[^0-5]*'", 'length(version) BETWEEN 1 AND 80'] },
  // Vidyapeetha: credits, tutors, checks, cases, badges
  vp_course_credits: { cols: ['course_key text pk', "title text req =''", 'credits int req', 'offering text req =B', "programme text req =''", 'set_by uuid',
    'updated_at ts req =now'], check: ['credits BETWEEN 1 AND 30'] },
  vp_tutors: { cols: ['user_id uuid pk ref=auth_users(id) cascade', 'full_name text req', "phone text req =''", "country text req =''", "city text req =''",
    "area text req =''", "subjects text req =''", "languages text req =''", 'home_visits bool req =false', "id_type text req =''", 'id_path text', 'pcc_path text',
    "pcc_issuer text req =''", 'pcc_issued_on date', 'pcc_valid_until date', "ref1 text req =''", "ref2 text req =''", 'training_pct int', 'training_flags int',
    'training_at ts', 'status text req =applied', "status_note text req =''", 'verified_by uuid', 'verified_at ts', 'reminded json req =[]',
    'created_at ts req =now', 'updated_at ts req =now'], index: ['status,pcc_valid_until'] },
  vp_audits: { cols: ['id uuid pk =uuid', 'tutor_id uuid req ref=vp_tutors(user_id) cascade', 'kind text req', 'due date req', 'result text req =open',
    "note text req =''", 'auditor_id uuid', 'done_at ts', 'created_at ts req =now'], index: ['result,due'] },
  vp_cases: { cols: ['id uuid pk =uuid', 'case_no text req uniq', 'reporter_id uuid req ref=auth_users(id) cascade', 'category text req', "booking_ref text req =''",
    'tutor_id uuid', 'facts text req', 'evidence_path text', 'safety bool req =false', 'stage text req =lodged', "decision text req =''", "decision_note text req =''",
    "appeal_text text req =''", 'decided_by uuid', 'decided_at ts', 'appealed_at ts', 'closed_at ts', 'created_at ts req =now'], index: ['stage,created_at', 'reporter_id'] },
  vp_badges: { cols: ['code text pk', 'seq int req uniq =seq', 'user_id uuid req ref=auth_users(id) cascade', 'kind text req', 'title text req', 'holder text req',
    "course_key text req =''", 'credits int req =0', 'issued_at ts req =now', 'prev_hash text req', 'hash text req uniq', 'revoked bool req =false'],
    unique: [['user_id', 'kind', 'course_key']] },
};

const SQLT = { uuid: 'TEXT', text: 'TEXT', ts: 'TEXT', date: 'TEXT', json: 'TEXT', bool: 'INTEGER', int: 'INTEGER', num: 'REAL', serial: 'INTEGER' };
const META = {}; // table -> { cols: {name: {type, req, def}}, pk: [names] }
for (const [t, spec] of Object.entries(TABLES)) {
  const cols = {}, pk = [];
  for (const line of spec.cols) {
    // a default may hold spaces (=House for Learning): it starts at the first " ="
    const eqAt = line.indexOf(' =');
    const head = (eqAt >= 0 ? line.slice(0, eqAt) : line).split(/\s+/);
    const def = eqAt >= 0 ? line.slice(eqAt + 2) : undefined;
    const [name, type, ...flags] = head;
    cols[name] = { type, req: flags.includes('req'), def, pk: flags.includes('pk') };
    if (flags.includes('pk')) pk.push(name);
  }
  META[t] = { cols, pk };
}
export const tableNames = () => Object.keys(META);
export const columnsOf = (t) => (META[t] ? Object.keys(META[t].cols) : null);
export const pkOf = (t) => (META[t] ? META[t].pk : null);

function ddl(t) {
  const spec = TABLES[t], lines = [];
  for (const line of spec.cols) {
    const eqAt = line.indexOf(' =');
    const head = (eqAt >= 0 ? line.slice(0, eqAt) : line).split(/\s+/);
    const [name, type, ...flags] = head;
    let s = `"${name}" ${type === 'serial' ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : SQLT[type]}`;
    if (flags.includes('pk') && type !== 'serial') s += ' PRIMARY KEY';
    if (flags.includes('req') && type !== 'serial') s += ' NOT NULL';
    if (flags.includes('uniq')) s += ' UNIQUE';
    const ref = flags.find((f) => f.startsWith('ref='));
    if (ref) s += ` REFERENCES ${ref.slice(4)} ON DELETE ${flags.includes('setnull') ? 'SET NULL' : 'CASCADE'}`;
    lines.push(s);
  }
  for (const u of spec.unique || []) lines.push(`UNIQUE (${u.map((c) => `"${c}"`).join(', ')})`);
  for (const c of spec.check || []) lines.push(`CHECK (${c})`);
  return `CREATE TABLE IF NOT EXISTS "${t}" (${lines.join(', ')})`;
}

// ---------------------------------------------------------------- connection
let DB = null, DBPATH = '';
export const dataDir = () => path.resolve(process.env.DATA_DIR || './data');
export const dbEnabled = () => String(process.env.HFL_DB || '').toLowerCase() !== 'off';

async function open() {
  const dir = dataDir();
  if (DB && DBPATH === dir) return DB;
  if (DB) closeDb();
  fs.mkdirSync(dir, { recursive: true });
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(path.join(dir, 'hfl.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL;');
  for (const t of Object.keys(TABLES)) db.exec(ddl(t));
  // additive upgrade: a column added to the schema later appears on old files by itself
  for (const [t, m] of Object.entries(META)) {
    const have = new Set(db.prepare(`PRAGMA table_info("${t}")`).all().map((r) => r.name));
    for (const [c, d] of Object.entries(m.cols)) {
      if (have.has(c)) continue;
      db.exec(`ALTER TABLE "${t}" ADD COLUMN "${c}" ${SQLT[d.type]}`);
    }
  }
  for (const [t, spec] of Object.entries(TABLES)) {
    for (const ix of spec.index || []) db.exec(`CREATE INDEX IF NOT EXISTS "${t}_${ix.replace(/,/g, '_')}" ON "${t}" (${ix.split(',').map((c) => `"${c}"`).join(', ')})`);
  }
  DB = db; DBPATH = dir;
  return db;
}
export function closeDb() { try { if (DB) DB.close(); } catch { /* already closed */ } DB = null; DBPATH = ''; }
// Direct access for the sign-in and import code (same connection, same rules).
export const getDb = open;

// ---------------------------------------------------------------- value conversion
const isIsoLike = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v);
export function normTs(v) {
  if (v === null || v === undefined || v === '') return null;
  const s = typeof v === 'string' ? v : v instanceof Date ? v.toISOString() : String(v);
  if (!isIsoLike(s)) return s;
  const d = new Date(/[zZ]|[+-]\d{2}(:?\d{2})?$/.test(s) ? s.replace(' ', 'T') : s.replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? s : d.toISOString();
}
function toDb(type, v) {
  if (v === undefined) return undefined;
  if (v === null) return null;
  switch (type) {
    case 'json': return typeof v === 'string' && /^\s*[\[{"]/.test(v) && validJson(v) ? v : JSON.stringify(v);
    case 'bool': return v === true || v === 1 || v === 'true' || v === 't' ? 1 : 0;
    case 'ts': return normTs(v);
    case 'int': case 'num': return typeof v === 'number' ? v : Number(v);
    default: return typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
}
const validJson = (s) => { try { JSON.parse(s); return true; } catch { return false; } };
function fromDb(m, row) {
  if (!row) return row;
  const o = {};
  for (const [k, v] of Object.entries(row)) {
    const c = m.cols[k];
    if (v === null || !c) { o[k] = v; continue; }
    if (c.type === 'bool') o[k] = !!v;
    else if (c.type === 'json') { try { o[k] = JSON.parse(v); } catch { o[k] = v; } }
    else o[k] = v;
  }
  return o;
}
function defaultFor(db, t, name, c) {
  const d = c.def;
  if (d === undefined) return undefined;
  switch (d) {
    case 'now': return new Date().toISOString();
    case 'uuid': return randomUUID();
    case 'seq': return (db.prepare(`SELECT COALESCE(MAX("${name}"), 0) + 1 AS n FROM "${t}"`).get().n);
    case 'true': return c.type === 'bool' ? 1 : 'true';
    case 'false': return c.type === 'bool' ? 0 : 'false';
    case "''": return '';
    default:
      if (c.type === 'json') return d;
      if (c.type === 'int' || c.type === 'num') return Number(d);
      return d;
  }
}

// ---------------------------------------------------------------- query words
class DbError extends Error { constructor(status, code, msg) { super(msg); this.status = status; this.code = code; } }
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
const IDENT = /^[a-z_][a-z0-9_]*$/;

function listOf(s) { // "(a,b,"c d")" -> [a, b, c d]
  const inner = s.replace(/^\(/, '').replace(/\)$/, '');
  const out = []; let cur = '', q = false;
  for (const ch of inner) {
    if (ch === '"') { q = !q; continue; }
    if (ch === ',' && !q) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur !== '' || out.length) out.push(cur);
  return out;
}
function like(v) { return String(v).replace(/[\\%_]/g, (m) => '\\' + m).replace(/\*/g, '%'); }

function buildWhere(m, params, args) {
  const parts = [];
  for (const [k, raw] of params) {
    if (RESERVED.has(k)) continue;
    if (!IDENT.test(k) || !m.cols[k]) throw new DbError(400, 'PGRST204', `unknown column ${k}`);
    const col = `"${k}"`, type = m.cols[k].type;
    let op = raw, neg = false;
    if (op.startsWith('not.')) { neg = true; op = op.slice(4); }
    const dot = op.indexOf('.');
    if (dot < 0) throw new DbError(400, 'PGRST100', 'bad filter');
    const word = op.slice(0, dot), val = op.slice(dot + 1);
    const conv = (v) => (type === 'bool' ? (v === 'true' || v === 't' ? 1 : 0) : type === 'ts' ? normTs(v) : type === 'int' || type === 'num' ? Number(v) : v);
    let sql;
    switch (word) {
      case 'eq': sql = `${col} = ?`; args.push(conv(val)); break;
      case 'neq': sql = `${col} IS NOT ?`; args.push(conv(val)); break;
      case 'gt': sql = `${col} > ?`; args.push(conv(val)); break;
      case 'gte': sql = `${col} >= ?`; args.push(conv(val)); break;
      case 'lt': sql = `${col} < ?`; args.push(conv(val)); break;
      case 'lte': sql = `${col} <= ?`; args.push(conv(val)); break;
      case 'like': case 'ilike': sql = `${col} LIKE ? ESCAPE '\\'`; args.push(like(val)); break;
      case 'in': {
        const items = listOf(val);
        if (!items.length) { sql = '0'; break; }
        sql = `${col} IN (${items.map(() => '?').join(',')})`; for (const i of items) args.push(conv(i)); break;
      }
      case 'is': {
        const v = val.toLowerCase();
        sql = v === 'null' ? `${col} IS NULL` : v === 'true' ? `${col} = 1` : v === 'false' ? `${col} = 0` : null;
        if (!sql) throw new DbError(400, 'PGRST100', 'bad is filter');
        break;
      }
      default: throw new DbError(400, 'PGRST100', `filter ${word} is not supported`);
    }
    parts.push(neg ? `NOT (${sql})` : sql);
  }
  return parts;
}
function buildOrder(m, spec) {
  if (!spec) return '';
  const out = [];
  for (const item of spec.split(',')) {
    const [c, ...w] = item.split('.');
    if (!IDENT.test(c) || !m.cols[c]) throw new DbError(400, 'PGRST204', `unknown column ${c}`);
    const desc = w.includes('desc');
    const nulls = w.includes('nullsfirst') ? 'FIRST' : w.includes('nullslast') ? 'LAST' : desc ? 'FIRST' : 'LAST';
    out.push(`"${c}" ${desc ? 'DESC' : 'ASC'} NULLS ${nulls}`);
  }
  return ' ORDER BY ' + out.join(', ');
}
function selectList(m, spec) {
  if (!spec || spec === '*') return '*';
  const cols = spec.split(',').map((s) => s.trim()).filter(Boolean);
  for (const c of cols) if (!IDENT.test(c) || !m.cols[c]) throw new DbError(400, 'PGRST204', `unknown column ${c}`);
  return cols.map((c) => `"${c}"`).join(', ');
}
const prefers = (prefer) => new Set(String(prefer || '').split(',').map((s) => s.trim()).filter(Boolean));
function mapSqliteError(e) {
  const msg = String(e && e.message || e);
  if (e instanceof DbError) return e;
  if (/UNIQUE constraint failed/i.test(msg)) return new DbError(409, '23505', msg);
  if (/FOREIGN KEY constraint failed/i.test(msg)) return new DbError(409, '23503', msg);
  if (/NOT NULL constraint failed/i.test(msg)) return new DbError(400, '23502', msg);
  if (/CHECK constraint failed/i.test(msg)) return new DbError(400, '23514', msg);
  return new DbError(500, 'XX000', msg);
}

// ---------------------------------------------------------------- the one call
// exec('GET', 'lms_board', 'user_id=eq.x&order=created_at.desc&limit=5') -> { status, data }
export async function exec(method, table, query = '', body = null, prefer = '') {
  const m = META[table];
  if (!m) return { status: 404, data: { code: 'PGRST205', message: `no table ${table}` } };
  try {
    const db = await open();
    const params = new URLSearchParams(query || '');
    const pf = prefers(prefer);
    const wantRows = [...pf].some((p) => p === 'return=representation');
    const args = [];
    const where = buildWhere(m, params, args);
    const whereSql = where.length ? ' WHERE ' + where.join(' AND ') : '';

    if (method === 'GET' || method === 'HEAD') {
      let sql = `SELECT ${selectList(m, params.get('select'))} FROM "${table}"${whereSql}${buildOrder(m, params.get('order'))}`;
      const lim = params.get('limit'), off = params.get('offset');
      if (lim !== null) { sql += ' LIMIT ?'; args.push(Math.max(0, parseInt(lim, 10) || 0)); } else if (off !== null) sql += ' LIMIT -1';
      if (off !== null) { sql += ' OFFSET ?'; args.push(Math.max(0, parseInt(off, 10) || 0)); }
      return { status: 200, data: db.prepare(sql).all(...args).map((r) => fromDb(m, r)) };
    }

    if (method === 'POST') {
      const rows = Array.isArray(body) ? body : body && typeof body === 'object' ? [body] : [];
      if (!rows.length) return { status: 400, data: { code: 'PGRST102', message: 'empty body' } };
      const merge = pf.has('resolution=merge-duplicates'), ignore = pf.has('resolution=ignore-duplicates');
      const target = (params.get('on_conflict') || '').split(',').map((s) => s.trim()).filter(Boolean);
      for (const c of target) if (!m.cols[c]) throw new DbError(400, 'PGRST204', `unknown column ${c}`);
      const out = [];
      db.exec('BEGIN');
      try {
        for (const r of rows) {
          const rec = {};
          for (const k of Object.keys(r)) {
            if (!IDENT.test(k) || !m.cols[k]) throw new DbError(400, 'PGRST204', `unknown column ${k}`);
            rec[k] = toDb(m.cols[k].type, r[k]);
          }
          const given = new Set(Object.keys(rec)); // an upsert only changes the columns that were sent; defaults apply to new rows
          for (const [name, c] of Object.entries(m.cols)) {
            if (rec[name] === undefined && c.type !== 'serial') { const d = defaultFor(db, table, name, c); if (d !== undefined) rec[name] = d; }
          }
          const names = Object.keys(rec);
          const cols = names.map((c) => `"${c}"`).join(', '), ph = names.map(() => '?').join(', ');
          let conflict = '';
          const keyCols = target.length ? target : m.pk;
          if (merge && keyCols.length) {
            const upd = names.filter((n) => given.has(n) && !keyCols.includes(n)).map((n) => `"${n}" = excluded."${n}"`);
            conflict = ` ON CONFLICT (${keyCols.map((c) => `"${c}"`).join(', ')}) ${upd.length ? 'DO UPDATE SET ' + upd.join(', ') : 'DO NOTHING'}`;
          } else if (ignore) conflict = target.length ? ` ON CONFLICT (${target.map((c) => `"${c}"`).join(', ')}) DO NOTHING` : ' ON CONFLICT DO NOTHING';
          const sql = `INSERT INTO "${table}" (${cols}) VALUES (${ph})${conflict} RETURNING *`;
          const got = db.prepare(sql).all(...names.map((n) => rec[n]));
          for (const g of got) out.push(fromDb(m, g));
        }
        db.exec('COMMIT');
      } catch (e) { try { db.exec('ROLLBACK'); } catch { /* none open */ } throw e; }
      return { status: 201, data: wantRows ? out : null };
    }

    if (method === 'PATCH') {
      if (!where.length) throw new DbError(400, 'PGRST000', 'a change needs a filter');
      const patch = body && typeof body === 'object' && !Array.isArray(body) ? body : null;
      if (!patch || !Object.keys(patch).length) return { status: 400, data: { code: 'PGRST102', message: 'empty body' } };
      const sets = [], sargs = [];
      for (const [k, v] of Object.entries(patch)) {
        if (!IDENT.test(k) || !m.cols[k]) throw new DbError(400, 'PGRST204', `unknown column ${k}`);
        sets.push(`"${k}" = ?`); sargs.push(toDb(m.cols[k].type, v));
      }
      const rows = db.prepare(`UPDATE "${table}" SET ${sets.join(', ')}${whereSql} RETURNING *`).all(...sargs, ...args).map((r) => fromDb(m, r));
      return wantRows ? { status: 200, data: rows } : { status: 204, data: null };
    }

    if (method === 'DELETE') {
      if (!where.length) throw new DbError(400, 'PGRST000', 'a delete needs a filter');
      const rows = db.prepare(`DELETE FROM "${table}"${whereSql} RETURNING *`).all(...args).map((r) => fromDb(m, r));
      return wantRows ? { status: 200, data: rows } : { status: 204, data: null };
    }
    return { status: 405, data: { code: 'PGRST000', message: 'method not allowed' } };
  } catch (e) {
    const x = mapSqliteError(e);
    return { status: x.status, data: { code: x.code, message: x.message } };
  }
}

// ---------------------------------------------------------------- the shapes the functions use
// svc(): the "is the database switched on" check every function makes first. Truthy object, or null when HFL_DB=off.
export const svc = () => (dbEnabled() ? { local: true } : null);

// rest(s, method, table, query, body, prefer): returns the rows, throws "db <status>" when the call fails (as before).
export async function rest(_s, method, table, query, body, prefer) {
  const r = await exec(method, table, query || '', body || null, prefer || '');
  if (r.status >= 300) throw new Error(`db ${r.status}`);
  return r.data;
}

// restRaw(path, {method, headers, body}): the "table?query" form used by karma and ai-services. Returns { ok, status, data }.
export async function restRaw(_s, pathAndQuery, opt = {}) {
  const [table, ...q] = pathAndQuery.split('?');
  const r = await exec(opt.method || 'GET', table, q.join('?'), opt.body ? JSON.parse(opt.body) : null, (opt.headers || {}).Prefer || '');
  return { status: r.status, ok: r.status < 300, data: r.data };
}

// insert(table, row): the public forms (messages, opinions, consent). Returns { status: 200 } or { status: 502 }.
export async function insertRow(table, row) {
  const r = await exec('POST', table, '', row, 'return=minimal');
  return { status: r.status < 300 ? 200 : 502 };
}
