// The "Finding your way?" offer: waits for the privacy answer, then stands free of everything fixed.
// BASE and pages: node tests/e2e/find-my-way-offer.mjs http://127.0.0.1:8080 hfl /contact.html /index.html   (CHROME=<browser>)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , B, name, ...pages] = process.argv;
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); let bad = 0;
  for (const P of pages) for (const [w, h] of [[360, 640], [390, 844], [820, 1180], [1440, 900]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }), p = await c.newPage(), errs = [];
    p.on('pageerror', e => { if (/sg-|settle|asking|nudge/.test(e.stack || '')) errs.push(e.message); });
    await p.goto(B + P); await p.waitForTimeout(3000);
    const ask = () => p.evaluate(() => [...document.querySelectorAll('.cookie,[data-cookie-banner]')].some(e => e.offsetHeight > 60 && getComputedStyle(e).position === 'fixed' && getComputedStyle(e).visibility !== 'hidden'));
    // plain text, pressed as a lost visitor would: the event goes to a paragraph
    const lost = () => p.evaluate(() => { const t = [...document.querySelectorAll('p, h1, h2')].find(e => !e.closest('a,button,label,summary,details,[role="button"],[onclick],[tabindex]:not([tabindex="-1"]),.cookie')) || document.body; for (let i = 0; i < 8; i++) t.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    const first = await ask(); let early = null;
    await lost(); await p.waitForTimeout(700);
    if (first) {
      early = await p.$('.sg-nudge');
      const ok = await p.evaluate(() => { const x = [...document.querySelectorAll('.cookie button,[data-cookie-banner] button')].find(e => /reject|decline|necessary|essential|only|no/i.test(e.textContent) && e.offsetHeight) || [...document.querySelectorAll('.cookie button')].find(e => e.offsetHeight); if (x) x.click(); return x && x.textContent.trim(); });
      if (!ok) console.log('   no answer button found');
      await p.waitForTimeout(3500);
    }
    const r = await p.evaluate(() => {
      const n = document.querySelector('.sg-nudge'); if (!n) return null;
      const deep = (x, y) => { let e = document.elementFromPoint(x, y); while (e && e.shadowRoot && e.shadowRoot.elementFromPoint(x, y)) { const d = e.shadowRoot.elementFromPoint(x, y); if (d === e) break; e = d; } return e; };
      const q = n.getBoundingClientRect(), over = [];
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 8; j++) { const e = deep(q.left + 4 + (q.width - 8) * i / 12, q.top + 4 + (q.height - 8) * j / 8); if (e && !n.contains(e)) over.push(e.tagName + '.' + String(e.className).slice(0, 20)); }
      const all = []; const walk = s => s.querySelectorAll('*').forEach(e => { if (e.shadowRoot) walk(e.shadowRoot); all.push(e); }); walk(document);
      const hidden = all.filter(e => { if (n.contains(e) || !/^(fixed|sticky)$/.test(getComputedStyle(e).position)) return false; const z = getComputedStyle(e); if (z.visibility === 'hidden' || z.pointerEvents === 'none' || !+z.opacity) return false; const t = e.getBoundingClientRect(); return t.width && t.height && t.left < q.right && t.right > q.left && t.top < q.bottom && t.bottom > q.top; }).map(e => e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 20));
      return { at: [q.left, q.top, q.width, q.height].map(Math.round), over: [...new Set(over)], hidden, off: q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight };
    });
    const f = early || !r || r.over.length || r.hidden.length || r.off || errs.length; if (f) bad++;
    let closes = '';
    if (r) { if (process.env.SHOTS && P === pages[0]) await p.screenshot({ path: `${process.env.SHOTS}/nudge-${name}-${w}.png` }); await p.click('.sg-nx', { timeout: 3000 }).catch(() => { closes = 'CLOSE BUTTON NOT FREE'; bad++; }); }
    console.log(name, P, w, first ? 'question first' : 'no question', f || closes ? 'FAULT ' + (early ? 'too early ' : '') + JSON.stringify(r) + errs + closes : 'ok ' + r.at);
    await c.close();
  }
  console.log(name, 'faults', bad); await b.close(); process.exit(bad ? 1 : 0);
})();
