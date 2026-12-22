// POST /api/hit: one page view from site/site-count.js, sent only after the visitor said yes in the privacy bar.
// It is handed to our own visitor counter (ahfl-workspace, ahfl-systems/sitecount.py), which keeps totals for each day and page,
// never an address, a name or a cookie. The visitor always gets the same empty answer: counting must never trouble a page.
// Settings: VISITOR_COUNT=on switches it on; COUNT_URL is the counter's address (optional).
import { visitorIp } from './_lib.mjs';

const COUNTER = 'https://ahfl-sites-live.onrender.com/_s/hfl/_hit';
const OURS = /SiteQualityCheck|AHFL-ONE-sync|bot|crawl|spider|headless|python|curl|wget|monitor|uptime/i;
const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export default async (req) => {
  if (process.env.VISITOR_COUNT !== 'on' || req.method !== 'POST') return done();
  const ua = req.headers.get('user-agent') || '';
  const origin = req.headers.get('origin'), host = req.headers.get('host');
  if (!ua || OURS.test(ua)) return done();
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return done();  // only our own pages
  if (Number(req.headers.get('content-length') || 0) > 2000) return done();
  let view;
  try {
    const d = JSON.parse((await req.text()).slice(0, 2000));
    view = { p: String(d.p || '/').slice(0, 300), r: String(d.r || '').slice(0, 200), u: String(d.u || '').slice(0, 40), w: Number(d.w) || 0 };
  } catch { return done(); }
  try {
    await fetch(process.env.COUNT_URL || COUNTER, {
      method: 'POST', signal: AbortSignal.timeout(5000), body: JSON.stringify(view),
      // the counter needs these to tell two visitors apart on the same day; it keeps neither
      headers: { 'Content-Type': 'application/json', 'User-Agent': ua, 'Accept-Language': req.headers.get('accept-language') || '', 'X-Forwarded-For': visitorIp(req), 'X-Forwarded-Host': host },
    });
  } catch (e) { console.log(`Visitor counter not reached: ${String(e && e.name)}`); }
  return done();
};
