#!/usr/bin/env node
// One-time import of the House for Learning data from the old hosted database into our own database (DATA_DIR/hfl.sqlite).
// The OWNER runs this on their own PC (or in the Render shell), once, with their own service key in an environment variable.
// The key is read from the environment, sent only to the old service, and never printed, logged or saved. Nobody else needs to see it.
//
//   PowerShell:   $env:HFL_OLD_URL = "https://<project>.supabase.co"      (the address of the old project)
//                 $env:HFL_OLD_KEY = "<service key>"                       (typed in your own window only)
//                 $env:DATA_DIR = "C:\hfl-data"                            (any folder; on Render the disk path)
//                 node tools/import_from_supabase.mjs            (add --dry-run to only count; --no-files to skip the private files)
//
// Safe to run again: rows that already exist are left as they are. It only reads from the old service and never changes it.
// Members are brought over with their same ids, so every certificate, enrolment and badge stays theirs. Passwords are not
// held by us in readable form, so each member signs in once with an emailed code and may then choose a password.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { exec, columnsOf, pkOf, getDb, closeDb, dataDir } from '../netlify/functions/_db.mjs';
import { storeFile, SAFE_PATH } from '../netlify/functions/_files.mjs';

// Order matters: members first, then what hangs on them.
export const TABLES = ['members', 'messages', 'opinions', 'ajan_consent', 'karma_events', 'ai_services_saved',
  'lms_courses', 'lms_quiz_bank', 'lms_enrolments', 'lms_attempts', 'lms_certificates', 'lms_notifications', 'lms_sales', 'lms_board',
  'lms_assignments', 'lms_assignment_submissions', 'vp_course_credits', 'vp_tutors', 'vp_audits', 'vp_cases', 'vp_badges'];
// signin_handoff is only a few minutes of waiting sign-ins, so it is not brought over.
const PAGE = 1000;

export async function runImport({ env = process.env, fetchImpl = fetch, log = console.log, dry = false, files = true } = {}) {
  const base = String(env.HFL_OLD_URL || env.SUPABASE_URL || '').replace(/\/$/, ''), key = String(env.HFL_OLD_KEY || env.SUPABASE_SERVICE_KEY || '');
  if (!base || !key) throw new Error('Set HFL_OLD_URL and HFL_OLD_KEY in this window first (see the top of this file).');
  const scrub = (m) => String(m).split(key).join('***');
  const get = async (p, init = {}) => {
    const r = await fetchImpl(base + p, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, ...(init.headers || {}) } });
    if (!r.ok) throw new Error(`the old service answered ${r.status} for ${p.split('?')[0]}`);
    return r;
  };
  const report = [];
  let rowsLeftOut = 0;
  await getDb();

  // 1. sign-in accounts (id, email, name, confirmed)
  let users = 0, usersSrc = 0;
  for (let page = 1; ; page++) {
    const r = await get(`/auth/v1/admin/users?page=${page}&per_page=200`);
    const d = await r.json();
    const list = Array.isArray(d) ? d : d.users || [];
    if (!list.length) break;
    usersSrc += list.length;
    if (!dry) {
      const rows = list.filter((u) => u.email).map((u) => ({ id: u.id, email: String(u.email).toLowerCase(),
        full_name: (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || '', confirmed: !!(u.email_confirmed_at || u.confirmed_at),
        created_at: u.created_at, last_login: u.last_sign_in_at || null }));
      const x = await exec('POST', 'auth_users', 'on_conflict=id', rows, 'resolution=ignore-duplicates,return=representation');
      if (x.status >= 300) throw new Error('could not save accounts: ' + (x.data && x.data.message));
      users += x.data.length;
    }
    if (list.length < 200) break;
  }
  const have = async (t) => ((await exec('GET', t, 'select=*')).data || []).length;
  report.push({ table: 'accounts (sign-in)', source: usersSrc, ours: dry ? null : await have('auth_users') });

  // 2. the tables
  for (const t of TABLES) {
    const cols = new Set(columnsOf(t)), pk = pkOf(t);
    let src = null, copied = 0;
    for (let off = 0; ; off += PAGE) {
      const r = await get(`/rest/v1/${t}?select=*&order=${pk[0]}.asc&limit=${PAGE}&offset=${off}`, { headers: { Prefer: 'count=exact' } });
      if (src === null) { const m = /\/(\d+)$/.exec(r.headers.get('content-range') || ''); src = m ? Number(m[1]) : null; }
      const rows = await r.json();
      if (!Array.isArray(rows) || !rows.length) break;
      if (!dry) {
        const clean = rows.map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => cols.has(k))));
        for (let i = 0; i < clean.length; i += 200) {
          const part = clean.slice(i, i + 200), q = `on_conflict=${pk.join(',')}`, pref = 'resolution=ignore-duplicates,return=representation';
          const x = await exec('POST', t, q, part, pref);
          if (x.status < 300) { copied += x.data.length; continue; }
          for (const one of part) { // one bad row (for example a member that no longer exists) must not stop the rest
            const y = await exec('POST', t, q, [one], pref);
            if (y.status < 300) copied += y.data.length; else rowsLeftOut++;
          }
        }
      }
      if (rows.length < PAGE) break;
    }
    const ours = dry ? null : await have(t);
    report.push({ table: t, source: src, ours, newly: dry ? null : copied });
  }

  // 3. the private file vault (ID, police clearance, evidence)
  let fileSrc = 0, fileNew = 0, fileSkipped = 0;
  if (files) {
    const list = async (prefix) => (await (await get('/storage/v1/object/list/vp-vault', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix, limit: 1000, offset: 0 }) })).json()) || [];
    const paths = [];
    for (const top of await list('')) {
      if (top.id) { paths.push(top.name); continue; } // a file at the top (not expected)
      for (const f of await list(top.name + '/')) if (f.id) paths.push(`${top.name}/${f.name}`);
    }
    fileSrc = paths.length;
    for (const p of paths) {
      if (!SAFE_PATH.test(p)) { fileSkipped++; continue; }
      if (dry) continue;
      const r = await get('/storage/v1/object/vp-vault/' + p.split('/').map(encodeURIComponent).join('/'));
      if (storeFile(p, Buffer.from(await r.arrayBuffer())) === 'ok') fileNew++;
    }
    report.push({ table: 'private files', source: fileSrc, ours: dry ? null : fs.existsSync(path.join(dataDir(), 'vault')) ? countFiles(path.join(dataDir(), 'vault')) : 0, newly: dry ? null : fileNew });
  }

  // 4. the check: the same counts on both sides
  let bad = 0;
  log('');
  log('table'.padEnd(30) + 'old'.padStart(8) + 'ours'.padStart(8) + '  result');
  for (const r of report) {
    const same = dry ? '-' : r.source === null ? 'n/a' : r.ours >= r.source ? 'same' : 'MISSING ' + (r.source - r.ours);
    if (same.startsWith('MISSING')) bad++;
    log(r.table.padEnd(30) + String(r.source ?? '?').padStart(8) + String(r.ours ?? '-').padStart(8) + '  ' + same);
  }
  if (rowsLeftOut) log(`(${rowsLeftOut} row(s) were refused, for example because the member they belong to is not in the user list)`);
  if (fileSkipped) log(`(${fileSkipped} file name(s) did not match the expected pattern and were left out)`);
  log(dry ? '\nDry run: nothing was written.' : bad ? `\n${bad} table(s) are short. Run it again; it only adds what is missing.` : '\nEvery table matches. You can check a few members by signing in with an emailed code.');
  return { report, bad, scrub };
}
const countFiles = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? countFiles(path.join(d, e.name)) : 1), 0);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = new Set(process.argv.slice(2));
  runImport({ dry: args.has('--dry-run'), files: !args.has('--no-files') })
    .then((r) => { closeDb(); process.exit(r.bad ? 1 : 0); })
    .catch((e) => {
      const key = process.env.HFL_OLD_KEY || process.env.SUPABASE_SERVICE_KEY || '';
      console.error('Stopped: ' + (key ? String(e.message).split(key).join('***') : e.message));
      process.exit(2);
    });
}
