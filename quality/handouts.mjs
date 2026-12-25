// No program file is handed out and nobody is told to click past a warning (owner's rule, 23 December 2026). Reads the text of one page.
//   node handouts.mjs --test
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PROGRAM = /\.(?:exe|msix?|apk|aab|dmg|pkg|bat|cmd|ps1|jar|docm|xlsm|zip)$/i;
const PAST = /\brun anyway\b|\bkeep anyway\b|\bdownload (?:anyway|suspicious file|insecure file)\b|\binstall anyway\b|\bmore info\b[^.!?]{0,30}\brun\b|\b(?:ignore|dismiss|click past|skip) (?:the |this |any )?(?:security |browser |windows |smartscreen )?warnings?\b|\b(?:allow|enable|turn on)\b[^.!?]{0,40}\bunknown (?:sources|apps)\b/i;
export function handouts(html, page) {
  const out = new Set();
  for (const m of html.matchAll(/<(?:a|iframe|source|object|embed|link)\b[^>]*?\b(?:href|src|data)=["']?([^"'\s>]+)/gi)) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), 'https://this.site' + page); } catch { continue; }
    if (/^https?:$/.test(u.protocol) && PROGRAM.test(decodeURIComponent(u.pathname.replace(/%(?![0-9a-f]{2})/gi, '')))) out.add('hands out a program file: ' + (u.host === 'this.site' ? '' : u.host) + u.pathname);
  }
  const said = html.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').match(PAST);
  if (said) out.add(`tells people to click past a warning: "${said[0]}"`);
  return [...out];
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) && process.argv[2] === '--test') {
  const bad = ['<a href="/files/HFL-Setup.exe">Get it</a>', '<a class=x href=https://a.example/x.apk?v=2>App</a>', '<a href="app.zip" download>All files</a>', '<p>Choose More info, then <b>Run</b> anyway.</p>', '<p>Ignore the warning.</p>'],
    good = ['<a href="/price-list.csv">Prices</a>', '<a href="/install">Install the app from your browser</a>', '<a href="/course.html?file=x.zip">Course</a>', '<p>Warning: do not open the panel.</p>', '<p>Never ignore a gas alarm.</p>', '<a href="mailto:a@b.apk">Mail</a>'];
  const wrong = [...bad.filter(h => !handouts(h, '/').length).map(h => 'should fail: ' + h), ...good.filter(h => handouts(h, '/').length).map(h => 'should pass: ' + h)];
  console.log(wrong.length ? wrong.join('\n') : `handouts: ${bad.length} bad pages caught, ${good.length} good pages passed`); process.exit(wrong.length ? 1 : 0);
}
