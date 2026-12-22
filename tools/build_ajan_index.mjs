// Builds data/ajan-index.json: one small row per site page (title, address, short description, keywords).
// Our own search for the Ajan SNS core reads this file. Run: node tools/build_ajan_index.mjs
import fs from 'node:fs'; import path from 'node:path';
const SITE = path.resolve('site'); const rows = [];
const strip = (h) => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const dec = (x) => x.replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const STOP = new Set('the and for with that this from your you are our not but can will all any more has have was were their they them about into over also just very each per via'.split(' '));
for (const f of fs.readdirSync(SITE)) {
  if (!f.endsWith('.html') || /^(404|index)\.html$/.test(f) && f === '404.html') continue;
  const h = fs.readFileSync(path.join(SITE, f), 'utf8'); if (/name="robots"[^>]*noindex/i.test(h)) continue;
  const t = dec((h.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || f)).replace(/\s+/g, ' ').trim();
  const d = dec((h.match(/<meta name="description" content="([^"]*)"/i) || [])[1] || '').trim().slice(0, 160);
  const body = strip((h.match(/<main[\s\S]*?<\/main>/i) || [h])[0]).slice(0, 3000).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ');
  const c = {}; for (const w of body.split(/\s+/)) if (w.length > 3 && !STOP.has(w)) c[w] = (c[w] || 0) + 1;
  rows.push({ t: t.slice(0, 90), u: '/' + f, d, k: Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 14).map((x) => x[0]).join(' ') });
}
fs.writeFileSync('data/ajan-index.json', JSON.stringify(rows)); console.log('pages indexed:', rows.length);
