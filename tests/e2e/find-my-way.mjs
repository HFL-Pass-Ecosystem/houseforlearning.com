// Find my way in a real browser: every screen and tool of the member area, on phone and computer, left to right and right to left.
//   node server.mjs &   then   BASE=http://127.0.0.1:10000 CHROME=/usr/bin/google-chrome node tests/e2e/find-my-way.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:10000', W = {};
new Function('window', fs.readFileSync(new URL('../../site/member-home/way/way-map.js', import.meta.url), 'utf8'))(W);
const PAGES = Object.keys(W.HFL_WAY.pages), HOME = '/member-home/', MAP = HOME + 'way/', bad = [];
const SCREENS = [['phone', 360, 740], ['phone-rtl', 390, 844, 1], ['tablet', 820, 1100], ['computer', 1440, 900], ['computer-rtl', 1440, 900, 1], ['wide', 1920, 1000]];
const look = () => {
  const out = [], vis = e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden';
  const rgb = s => (s.match(/[\d.]+/g) || []).map(Number), lum = c => { const f = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const back = e => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] === 1) return c; } return [255, 255, 255]; };
  for (const e of [...document.querySelectorAll('.wf-wrap *, .way-page main *')].filter(vis)) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect(), what = e.tagName + '.' + e.getAttribute('class') + ' "' + e.textContent.trim().slice(0, 30) + '"';
    if (e.matches('a,button,input:not([type=hidden])') && r.height < 43.5) out.push('small ' + r.height + ' ' + what);
    if (e.matches('.wf-vh') || r.width < 2) continue;
    if (r.left < -1 || r.right > innerWidth + 1) out.push('outside ' + what);
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) {
      const a = lum(rgb(s.color)), b = lum(back(e)), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (k < 4.5) out.push('contrast ' + k.toFixed(1) + ' ' + what);
      if (e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline') out.push('cut ' + what);
    }
  }
  const box = document.querySelector('.wf-wrap');
  if (box) {
    // nothing may lie on the strip, and without it the page is no narrower and no control was easier to reach
    for (const e of [...box.querySelectorAll('a,button')].filter(vis)) { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (r.bottom < innerHeight - 90 && t && !box.contains(t)) out.push('covered ' + e.textContent + ' by ' + t.tagName + '.' + t.className); }
    const scrolls = e => { while ((e = e.parentElement) && e !== document.body) if (/auto|scroll/.test(getComputedStyle(e).overflowY)) return true; return false; };
    const root = document.documentElement, size = () => [root.scrollWidth - innerWidth, root.scrollHeight - innerHeight], lost = () => [...document.querySelectorAll('button,a[href],input,select,textarea')].filter(e => !box.contains(e) && vis(e) && !scrolls(e)).filter(e => { const r = e.getBoundingClientRect(); return r.width && r.top + scrollY > root.scrollHeight && getComputedStyle(e).position !== 'fixed'; }).length;
    const w = size(), l = lost(), h = box.offsetHeight; box.style.setProperty('display', 'none', 'important'); const o = size(), m = lost(); box.style.removeProperty('display');
    if (w[0] > Math.max(0, o[0]) + 1) out.push('sideways ' + (w[0] - o[0]));
    if (l > m) out.push((l - m) + ' controls can no longer be reached');
    if (h > innerHeight * .42) out.push('strip takes ' + h + ' of ' + innerHeight);
  } else if (!document.querySelector('.way-page')) out.push('no strip');
  return out;
};
const go = async (p, u) => { await p.goto('about:blank'); await p.goto(BASE + u); await p.waitForSelector('.wf-wrap .wf, .wf-map'); };
const b = await chromium.launch({ executablePath: process.env.CHROME });
let n = 0;
await Promise.all(SCREENS.map(async ([name, width, height, rtl]) => {
  const c = await b.newContext({ viewport: { width, height } }), p = await c.newPage();
  if (rtl) await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.dir = 'rtl'; }));
  p.on('pageerror', e => bad.push(p.url() + ' ' + e));
  p.on('console', m => { if (m.type() === 'error' && /\/way\//.test(m.text() + m.location().url)) bad.push(p.url() + ' ' + m.text()); });
  for (const u of [...PAGES, MAP, MAP + '?from=' + encodeURIComponent(HOME + 'tools/care-desk/') + '&to=' + encodeURIComponent(HOME + '#/live'), MAP + '?q=help', MAP + '?q=zzzz', MAP + '?from=%22%3E%3Cscript%3E&to=//evil.example&q=%3Cimg%20src=x%3E']) {
    await go(p, u);
    for (const x of await p.evaluate(look)) bad.push([name, u, x].join(' | ')); n++;
  }
}));
// guided by keyboard: from a tool to a screen whose menu group is hidden, and from the home to a tool
for (const [from, to, width] of [[HOME + 'tools/care-desk/', HOME + '#/tms', 1440], [HOME + '#/lms', HOME + 'tools/dispatch-desk/', 390], [HOME, HOME + 'tools/karma/', 1440]]) {
  const p = await (await b.newContext({ viewport: { width, height: 900 } })).newPage();
  await go(p, from); await p.focus('.wf-find'); await p.keyboard.press('Enter'); await p.waitForSelector('.wf-map');
  await p.focus('a[data-p="' + to + '"]'); await p.keyboard.press('Enter'); await p.waitForSelector('#wf-walk');
  if (!await p.$('.wf-path')) bad.push('no line on the map');
  await p.focus('#wf-walk'); await p.keyboard.press('Enter'); await p.waitForSelector('.is-walking');
  for (let i = 0; i < 6 && !await p.$('.wf-arrived'); i++) {
    if (await p.locator('[data-wf-target]').count() !== 1) bad.push('nothing marked at ' + p.url());
    const was = p.url(); await p.focus('.wf-wrap .wf-go'); await p.keyboard.press('Enter');
    await p.waitForFunction(u => location.href !== u, was); await p.waitForSelector('.wf-wrap .wf'); await p.waitForTimeout(150);
  }
  if (!await p.$('.wf-arrived') || !p.url().endsWith(to)) bad.push('did not arrive at ' + to + ': ' + p.url());
}
// the Back button goes back one screen, the menu still works, and Stop stops
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await go(p, HOME); await p.click('.item[data-v=lms]'); await p.click('.item[data-v=live]'); await p.goBack();
if (await p.textContent('#content h1') !== 'Learning (LMS)') bad.push('Back did not go back');
await p.goBack(); if (!await p.$('.hello')) bad.push('Back did not reach the home');
await p.click('.item[data-v=tools]'); await p.click('.tools-open'); await p.waitForURL(/tools\/$/);
await p.evaluate(t => sessionStorage.setItem('hfl.way', t), HOME + '#/live'); await p.reload(); await p.click('.wf-stop');
if (await p.$('.is-walking') || !await p.$('.wf-place')) bad.push('Stop did not stop');
await b.close();
const seen = [...new Set(bad)];
console.log(seen.length ? seen.slice(0, 60).join('\n') + '\n' + seen.length + ' PROBLEMS in ' + n + ' looks' : 'all fine: ' + n + ' looks at ' + SCREENS.length + ' screens');
process.exit(seen.length ? 1 : 0);
