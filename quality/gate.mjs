#!/usr/bin/env node
// Quality gate for one change to a site that is built into a folder. Compares the build before the change with the build after it.
//   node gate.mjs --site hfl --before DIR --after DIR [--shard i/n] [--out DIR] [--allow FILE] [--press N]
// 1. Works out every page the change touches: pages whose own file changed, and every page that loads a changed script, style or data file.
// 2. Opens each of them before and after, at computer and phone size. Fails on a lost feature, link, button or form, a control that is now
//    covered, a new script error, a page that became wider than the screen, a new placeholder or a hosting address in view.
// 3. Presses every control on the pages whose own file changed (up to --press per shard, default 25) and on a page of each kind that loads
//    a changed shared file. Faults that were there before the change are listed, but do not fail it.
// 4. Writes report.md with what was tested and what was not. Exit code 1 means the change must not go live.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { handouts } from './handouts.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const opt = {};
for (let i = 2; i < process.argv.length; i += 2) opt[process.argv[i].slice(2)] = process.argv[i + 1];
const site = JSON.parse(fs.readFileSync(path.join(here, 'sites.json'), 'utf8')).sites[opt.site];
if (!site || !opt.before || !opt.after) { console.error('Use --site, --before and --after'); process.exit(2); }
const out = path.resolve(opt.out || 'quality-report'), [si, sn] = (opt.shard || '0/1').split('/').map(Number);
fs.mkdirSync(out, { recursive: true });
const walk = (d, r = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), r) : [path.relative(r, path.join(d, e.name))]);
const was = new Set(walk(opt.before)), now = new Set(walk(opt.after));
const same = f => { const a = fs.readFileSync(path.join(opt.before, f)), b = fs.readFileSync(path.join(opt.after, f)); return a.equals(b); };
const changed = [...now].filter(f => !was.has(f) || !same(f)), gone = [...was].filter(f => !now.has(f));
const html = f => f.endsWith('.html');
const parts = [...changed, ...gone].filter(f => /\.(m?js|css|json)$/.test(f));
const touched = new Set(changed.filter(html)), own = new Set(touched), kinds = new Map();
if (parts.length) {
  // A script can load another script, so follow the names until nothing new is found.
  const names = new Set(parts.map(f => path.basename(f)));
  for (let grew = true; grew;) { grew = false; for (const f of now) if (/\.(m?js|css)$/.test(f) && !names.has(path.basename(f))) { const t = fs.readFileSync(path.join(opt.after, f), 'utf8'); if ([...names].some(n => t.includes(n))) { names.add(path.basename(f)); grew = true; } } }
  for (const f of now) if (html(f)) { const t = fs.readFileSync(path.join(opt.after, f), 'utf8'), n = [...names].filter(x => t.includes(x)); if (n.length) { touched.add(f); const k = path.dirname(f).split(path.sep)[0] + '|' + n.sort().join(); if (!kinds.has(k)) kinds.set(k, f); } }
}
const lostPages = gone.filter(html);
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8'), given = [...own].flatMap(f => { const old = was.has(f) ? handouts(read(opt.before, f), '/' + f) : []; return handouts(read(opt.after, f), '/' + f).filter(x => !old.includes(x)).map(x => f + ': ' + x); });
const list = [...touched].sort().filter((_, i) => i % sn === si), old = list.filter(f => was.has(f));
const cap = +(opt.press || 25), wish = [...new Set([...own, ...kinds.values()])].sort().filter((_, i) => i % sn === si), pressed = wish.slice(0, cap);
const run = (args) => new Promise(done => { let t = ''; const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', d => t += d); p.on('close', code => done({ code, t })); });
const file = (n, l) => { const f = path.join(out, n); fs.writeFileSync(f, l.join('\n')); return f; };
let lost = { lost: [], opened: 0 }, broken = '';
if (old.length && !opt['skip-compare']) {  // --skip-compare 1: only press the controls, after a comparison that was already done
  const f = path.join(out, 'lost.json'); fs.rmSync(f, { force: true });
  const r = await run([path.join(here, 'lost.mjs'), '--origin', site.base, '--before', opt.before, '--after', opt.after, '--list', file('pages.txt', old.map(x => '/' + x)), '--out', f, '--workers', opt.workers || '3', ...(opt.allow ? ['--allow', opt.allow] : [])]);
  if (fs.existsSync(f)) lost = JSON.parse(fs.readFileSync(f, 'utf8')); else broken = 'The comparison did not finish (exit ' + r.code + ').';
  // On a busy machine a page can be read half drawn. A loss counts only when it shows again: the pages concerned are compared once more, one at a time.
  if (lost.lost.length && !broken) {
    const g = path.join(out, 'lost-again.json'); fs.rmSync(g, { force: true });
    const say = x => [x.page, x.size, x.what].join('|');
    await run([path.join(here, 'lost.mjs'), '--origin', site.base, '--before', opt.before, '--after', opt.after, '--list', file('lost-pages.txt', [...new Set(lost.lost.map(x => x.page))]), '--out', g, '--workers', '1', ...(opt.allow ? ['--allow', opt.allow] : [])]);
    if (fs.existsSync(g)) { const twice = new Set(JSON.parse(fs.readFileSync(g, 'utf8')).lost.map(say)); lost.lost = lost.lost.filter(x => twice.has(say(x))); }
  }
}
const faultsOf = async (dir, tag, pages) => {
  if (!pages.length) return [];
  const o = path.join(out, tag); await run([path.join(here, 'sitecheck.mjs'), '--site', opt.site, '--dir', dir, '--workers', opt.workers || '4', '--pages', file(tag + '.txt', pages.map(x => '/' + x.replace(/(^|\/)index\.html$/, '$1'))), '--out', o]);
  try { return JSON.parse(fs.readFileSync(path.join(o, 'faults.json'), 'utf8')).filter(x => x.hard); } catch { broken ||= 'Pressing the controls did not finish (' + tag + ').'; return []; }
};
const [after, before] = await Promise.all([faultsOf(opt.after, 'after', pressed), faultsOf(opt.before, 'before', pressed.filter(f => was.has(f)))]);
// A dead link that sits on many pages is reported once, under the first page that has it, so its page does not count.
// A control is known by its name, because its place in the page can move.
const key = x => [x.rule, x.size === 'all' ? '' : x.page, x.size, x.name || x.control].join('|'), known = new Set(before.map(key));
let fresh = after.filter(x => !known.has(key(x)));
/* Some pages change by themselves, so a fault can show in one visit and not in the next. A new fault counts only when it shows in every
   visit to the page after the change and in no visit before it: the pages concerned are visited twice more. */
for (let again = 0; again < 2 && fresh.length; again++) {
  const pages = [...new Set(fresh.map(x => (x.page.replace(/^\//, '') + (x.page.endsWith('/') ? 'index.html' : ''))))].filter(f => now.has(f));
  const [a, b] = await Promise.all([faultsOf(opt.after, 'after-again-' + again, pages), faultsOf(opt.before, 'before-again-' + again, pages.filter(f => was.has(f)))]);
  const seen = new Set(a.map(key)), older = new Set(b.map(key));
  fresh = fresh.filter(x => (x.size === 'all' || seen.has(key(x))) && !older.has(key(x)));
}
/* The voice button comes from another server, which sleeps and wakes by itself, so one visit has it and the next has not. What it lies over
   is still written down, to be looked at on the live site, but it does not decide about a change to our own files. */
const voice = fresh.filter(x => x.rule === 'covered' && /^under [a-z]+[.#]vaani-/.test(x.detail)); fresh = fresh.filter(x => !voice.includes(x));
const fail = lostPages.length + lost.lost.length + fresh.length + (broken ? 1 : 0) || given.length > 0;
const by = new Map(); for (const l of lost.lost) by.set(l.what, [...(by.get(l.what) || []), l.page + ' (' + l.size + ')']);
const show = (a, n = 40) => a.slice(0, n).map(x => '- ' + x).join('\n') + (a.length > n ? '\n- and ' + (a.length - n) + ' more, see the full report' : '');
const md = [`## ${site.name}: ${fail ? 'FAIL, do not publish' : 'PASS'}${sn > 1 ? ' (part ' + (si + 1) + ' of ' + sn + ')' : ''}`, '',
  `The change touches ${touched.size} of ${[...now].filter(html).length} pages (${changed.length} files changed, ${gone.length} removed). This part compared ${old.length} pages before and after, at computer and phone size, and pressed every control on ${pressed.length} pages.`,
  broken && '\n**' + broken + ' Treat this as a fail.**',
  lostPages.length && '\n### Pages that disappeared\n' + show(lostPages),
  given.length && '\n### Hands out a program file, or tells people to click past a warning\n' + show(given),
  by.size && '\n### Lost or damaged compared with the version before\n' + show([...by].map(([w, p]) => `${w}: on ${p.length}, for example ${p.slice(0, 2).join(', ')}`)),
  fresh.length && '\n### New faults when pressing the controls\n' + show(fresh.map(x => `${x.page} (${x.size}): ${x.rule}, ${x.name || x.control} ${x.detail}`)),
  voice.length && '\n### To look at: under the outside voice button. This does not fail the change\n' + show(voice.map(x => `${x.page} (${x.size}): ${x.name || x.control} ${x.detail}`)),
  before.length && `\n${before.length} older faults on these pages were there before this change. They do not fail it.`,
  '\n### Not tested', show([...(wish.length > pressed.length ? [`Pressing every control on ${wish.length - pressed.length} changed pages: over the limit of ${cap} for one part. They were opened and compared.`] : []), `Pressing every control on ${list.length - wish.length} pages that only load a changed shared file. They were opened and compared.`, 'Safari, Firefox and a real phone.', 'Pages behind sign-in, and real sending of forms. Nothing was sent.'])
].filter(Boolean).join('\n');
fs.writeFileSync(path.join(out, 'report.md'), md + '\n'); console.log(md);
process.exit(fail ? 1 : 0);
