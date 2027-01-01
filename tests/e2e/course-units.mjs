// Lists every course page in site/ and how many units the learning core will find on it
// (same rules as site/assets/access.js: lesson series, <details class="mod"> modules, or a "Lesson outline" step table).
// A page with no units that links to many course pages is a course LIST (a hub such as learn-brazil-hub), not a course.
// It is written out with the course pages it links to, so the run can check that every one exists and can be joined.
// A page with no units and only a few course links stays NONE, and the run fails it as before.
// Usage: node course-units.mjs <repo> <out units.json> <out courses.txt>
import fs from 'node:fs';
import path from 'node:path';
const [repo, unitsOut, listOut] = process.argv.slice(2);
const site = path.join(repo, 'site');
const COURSE = /^(course-(gl|eu)-|learn-(flagship|brazil|ca|loc|ent|sector|skill)-).*\.html$/;
// Measured on 31 Dec 2026: a course page links to at most 8 other course pages inside <main>; a list page links to 35 or more.
const LIST_MIN_LINKS = 20;
const files = fs.readdirSync(site).filter((f) => COURSE.test(f)).sort();
const units = {};
for (const f of files) {
  const t = fs.readFileSync(path.join(site, f), 'utf8');
  const series = /<main[^>]*data-series=/.test(t);
  const mods = (t.match(/<details[^>]*class="[^"]*\bmod\b/g) || []).length;
  let steps = 0;
  const m = t.match(/<table[^>]*class="[^"]*ws-table[^"]*"[^>]*>\s*<caption>[^<]*Lesson outline[\s\S]*?<\/table>/i);
  if (m && m[0].includes('<tbody')) steps = (m[0].split('<tbody')[1].match(/<tr/g) || []).length;
  let kind = series ? 'series' : mods ? 'modules' : steps >= 2 ? 'steps' : 'NONE';
  let links = null;
  if (kind === 'NONE') {
    const main = (t.match(/<main[\s\S]*?<\/main>/i) || [t])[0];
    const found = new Set();
    for (const h of main.matchAll(/href="([^"#?]+)/g)) {
      let u = h[1].replace(/^\.?\//, '');
      if (!/[./:]/.test(u)) u += '.html'; // a link may be written without .html
      if (COURSE.test(u) && u !== f) found.add(u.replace(/\.html$/, ''));
    }
    if (found.size >= LIST_MIN_LINKS) { kind = 'LIST'; links = [...found].sort(); }
  }
  units[f.replace(/\.html$/, '')] = kind === 'LIST' ? [kind, links.length, links] : [kind, kind === 'modules' ? mods : kind === 'steps' ? steps : null];
}
fs.writeFileSync(unitsOut, JSON.stringify(units));
fs.writeFileSync(listOut, Object.keys(units).join('\n') + '\n');
const count = (k) => Object.values(units).filter((u) => u[0] === k).length;
console.log(`${files.length - count('LIST') - count('NONE')} course pages, ${count('LIST')} course-list pages, ${count('NONE')} pages with no units`);
