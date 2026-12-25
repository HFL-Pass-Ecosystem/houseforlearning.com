/* Find my way on the public pages: the button in the services bar, the map with "You are here", search, the tour and the keyboard.
   Opens one page of every folder and of every course family, at phone, tablet and computer size.
   BASE=http://127.0.0.1:8911 CHROME=/usr/bin/google-chrome node tests/e2e/find-my-way-public.mjs
   For another site of the family: SITE=<its folder> SKIP=<folders without the bar, a pattern> PAGES=<a list of addresses instead of a folder> APP=<addresses the members application answers, a pattern>. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8080', SITE = process.env.SITE ? path.resolve(process.env.SITE) + '/' : new URL('../../site/', import.meta.url).pathname;
const SKIP = new RegExp(process.env.SKIP || '^(family-story|member-home|tools|studio|drafts|assets)(/|$)'), bad = [], links = new Set();

const kinds = new Map();
if (!process.env.PAGES) (function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name), rel = path.relative(SITE, p);
    if (SKIP.test(rel)) continue;
    if (f.isDirectory()) walk(p);
    else if (f.name.endsWith('.html') && !/http-equiv="refresh"/.test(fs.readFileSync(p, 'utf8').slice(0, 3000))) {
      const kind = f.name === 'index.html' && rel !== f.name ? path.dirname(path.dirname(rel)) + '/*/' : path.dirname(rel) + '/' + f.name.split(/[-.]/)[0];
      if (!kinds.has(kind)) kinds.set(kind, rel);
    }
  }
})(SITE);
const pages = process.env.PAGES ? process.env.PAGES.split(',') : [...new Set(['index.html', 'courses.html', 'support.html', '404.html', ...kinds.values()])].filter(p => fs.existsSync(SITE + p));

const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let looks = 0, without = new Set(), away = new Set();
const jobs = pages.flatMap(p => [[360, 740], [820, 1180], [1440, 900]].map(s => [p, ...s]));
const look = async (c, page, w, h) => {
  const p = await c.newPage(), say = m => bad.push(`${page} ${w}: ${m}`);
  p.on('pageerror', e => { if (/site-guide|one-bar/.test(e.stack || '')) say('script error: ' + e.message.slice(0, 120)); });
  try {
    await p.setViewportSize({ width: w, height: h });
    await p.goto(`${BASE}/${page}`, { waitUntil: 'load' });
    const btn = p.locator('#one-bar > .guide');
    try { await btn.waitFor({ timeout: 4000 }); }
    catch { if (await p.evaluate(() => !!(window.SiteGuide))) say('the guide is on, but not in the bar'); else without.add(page); return; }
    looks++;
    const on = await btn.evaluate(e => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const cut = [...e.parentElement.children].filter(x => x.offsetWidth && x.id !== 'one-bar-all' && (x.getBoundingClientRect().right > innerWidth + 1 || [...x.querySelectorAll('span')].some(s => s.offsetWidth && s.scrollWidth > s.offsetWidth + 1))).map(x => x.innerText);
      return { away: e.tagName === 'A', top: e.contains(t), w: r.width, h: r.height, cut, wide: document.documentElement.scrollWidth - innerWidth }; });
    if (!on.top) say('the button is covered');
    if (on.w < 34 || on.h < 38) say(`the button is small: ${on.w} x ${on.h}`);
    if (on.cut.length) say('cut words in the bar: ' + on.cut.join(', '));
    await btn.focus(); await p.keyboard.press('Enter');
    if (on.away) { await p.waitForURL(u => u.hash === '#/find-my-way', { timeout: 5000 }); away.add(page); }
    await p.waitForSelector('.sg-mappane:not([hidden])', { timeout: 3000 });
    const map = await p.evaluate(() => { const x = document.querySelector('.sg-box').getBoundingClientRect(), a = [...document.querySelectorAll('.sg-mappane .sg-card a')];
      return { fits: x.left >= 0 && x.right <= innerWidth + 1 && x.top >= 0 && x.bottom <= innerHeight + 1, here: document.querySelector('.sg-crumbs').innerText.replace(/\s+/g, ' ').trim(), links: a.map(n => n.href), side: document.querySelector('.sg-mappane').scrollWidth - document.querySelector('.sg-mappane').clientWidth }; });
    if (!map.fits) say('the map does not fit the screen');
    if (map.side > 1) say('the map slides sideways');
    if (!map.here) say('no "You are here"');
    if (map.links.length < (process.env.LEAST || 20)) say('only ' + map.links.length + ' links on the map');
    map.links.forEach(l => links.add(l.split('#')[0]));
    const word = await p.locator('.sg-mappane .sg-card li').nth(5).locator('a').evaluate(a => a.firstChild.textContent.trim());  /* a page on the map, in the language of this page */
    await p.fill('#sg-q', word);
    if (!await p.locator('.sg-mappane .sg-card li:visible').count()) say('search finds nothing for "' + word + '"');
    await p.fill('#sg-q', 'zzzz'); if (!await p.locator('.sg-none:visible').count()) say('no message when nothing matches');
    await p.keyboard.press('Escape');
    if (await p.locator('.sg-dlg:visible').count()) say('Escape does not close it');
    if (!on.away && !await btn.evaluate(e => e === document.activeElement)) say('focus does not come back to the button');
  } catch (e) { say(e.message.split('\n')[0].slice(0, 160)); } finally { await p.close(); }
};
await Promise.all(Array.from({ length: +(process.env.TABS || 5) }).map(async () => { const c = await b.newContext({ reducedMotion: 'reduce' }); await c.route(u => u.origin !== new URL(BASE).origin, r => r.abort()); while (jobs.length) await look(c, ...jobs.shift()); await c.close(); }));

/* The tour: every step at every length, by keyboard, on a phone and a computer. */
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }); await p.goto(BASE + (process.env.PAGES ? '/' : '/index.html')); await p.waitForSelector('#one-bar > .guide');
  for (const n of [30, 60, 90]) {
    await p.evaluate(x => window.SiteGuide.tour(x), n); await p.waitForFunction(() => document.querySelector('.sg-dlg').contains(document.activeElement));
    const steps = await p.locator('.sg-seg').count(); if (steps < 4) bad.push(`tour ${n} at ${w}: only ${steps} steps`);
    for (let i = 0; i < steps; i++) { const t = await p.textContent('.sg-cap'); if (!t.includes(`Step ${i + 1} of ${steps}`)) bad.push(`tour ${n} at ${w}: step ${i + 1} not shown`); if (i < steps - 1) await p.keyboard.press('ArrowRight'); }
    await p.keyboard.press('Escape');
  }
  await p.evaluate(() => window.SiteGuide.open('help')); if (await p.locator('.sg-way').count() < 4) bad.push('Help me shows too little at ' + w);
  (await p.$$eval('.sg-way a', a => a.map(x => x.href))).forEach(l => links.add(l.split('#')[0])); await p.close();
}
await b.close();
const APP = process.env.APP && new RegExp(process.env.APP);
for (const l of links) if (l.startsWith(BASE) && !(APP && APP.test(l.slice(BASE.length)))) { const r = await fetch(l, { redirect: 'manual' }); if (r.status >= 400) bad.push(`the map leads to ${l.slice(BASE.length)}: ${r.status}`); }
bad.slice(0, 60).forEach(x => console.log(x));
console.log(`${bad.length ? bad.length + ' faults' : 'all fine'}: ${pages.length} pages, ${looks} looks, ${links.size} map links; ${away.size} pages without a site menu lead to the map on the home page; ${without.size} pages have no button${without.size ? ', for example ' + [...without].slice(0, 6).join(', ') : ''}`);
process.exit(bad.length ? 1 : 0);
