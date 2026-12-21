// Lists every course page in site/ and how many units the learning core will find on it
// (same rules as site/assets/access.js: lesson series, <details class="mod"> modules, or a "Lesson outline" step table).
// Usage: node course-units.mjs <repo> <out units.json> <out courses.txt>
import fs from 'node:fs';
import path from 'node:path';
const [repo, unitsOut, listOut] = process.argv.slice(2);
const site = path.join(repo, 'site');
const files = fs.readdirSync(site).filter((f) => /^(course-(gl|eu)-|learn-(flagship|brazil|ca|loc|ent|sector|skill)-).*\.html$/.test(f)).sort();
const units = {};
for (const f of files) {
  const t = fs.readFileSync(path.join(site, f), 'utf8');
  const series = /<main[^>]*data-series=/.test(t);
  const mods = (t.match(/<details[^>]*class="[^"]*\bmod\b/g) || []).length;
  let steps = 0;
  const m = t.match(/<table[^>]*class="[^"]*ws-table[^"]*"[^>]*>\s*<caption>[^<]*Lesson outline[\s\S]*?<\/table>/i);
  if (m && m[0].includes('<tbody')) steps = (m[0].split('<tbody')[1].match(/<tr/g) || []).length;
  const kind = series ? 'series' : mods ? 'modules' : steps >= 2 ? 'steps' : 'NONE';
  units[f.replace(/\.html$/, '')] = [kind, kind === 'modules' ? mods : kind === 'steps' ? steps : null];
}
fs.writeFileSync(unitsOut, JSON.stringify(units));
fs.writeFileSync(listOut, Object.keys(units).join('\n') + '\n');
console.log(files.length + ' course pages');
