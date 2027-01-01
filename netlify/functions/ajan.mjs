// POST /api/ajan: the Ajan SNS core. One door for chat, voice (already turned to text by the visitor's device) and documents.
//   in : { message, sector?, studio?, history?:[{role,text}], files?:[{name, text? | base64?}] }
//   out: { reply, desk, agent, also, studio?, output?, sources:[{title,url,about}], notes:[], engine }
// No outside AI service is called. If our own model is running, set AJAN_MODEL_URL (https) and it is asked first;
// when it is missing or fails, the built-in engine answers. Nothing is stored by this function.
import fs from 'node:fs';
import path from 'node:path';
import { ok, fail, text } from './_lib.mjs';
import { route, readDocument, runStudio, pickStudio, parseCsv, searchIndex, STUDIOS, AGENTS, DESKS } from './_ajan_core.mjs';

const MAX_BODY = 5_000_000, MAX_FILES = 5;
let INDEX = null;
function index() {
  if (INDEX) return INDEX;
  for (const p of [path.join(process.cwd(), 'data/ajan-index.json'), path.resolve('data/ajan-index.json'), '/var/task/data/ajan-index.json']) {
    try { INDEX = JSON.parse(fs.readFileSync(p, 'utf8')); return INDEX; } catch { /* try next */ }
  }
  INDEX = []; return INDEX;
}
const hits = new Map(); // simple per-address limit: 40 requests a minute
function limited(req) {
  const ip = (req.headers.get('x-forwarded-for') || req.headers.get('x-nf-client-connection-ip') || 'x').split(',')[0].trim();
  const now = Date.now(), a = (hits.get(ip) || []).filter((t) => now - t < 60000); a.push(now); hits.set(ip, a);
  if (hits.size > 5000) hits.clear();
  return a.length > 40;
}
async function ownModel(payload) {
  const url = process.env.AJAN_MODEL_URL;
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.AJAN_MODEL_KEY ? { Authorization: 'Bearer ' + process.env.AJAN_MODEL_KEY } : {}) }, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null; const j = await r.json(); return typeof j.text === 'string' && j.text ? j.text.slice(0, 8000) : null;
  } catch { return null; }
}

export default async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') return ok({ name: 'Ajan SNS core', desks: DESKS.map((d) => ({ id: d.id, name: d.name })), agents: AGENTS.length, studios: STUDIOS.map((s) => ({ id: s.id, name: s.name, blurb: s.blurb })), pagesKnown: index().length, ownModel: !!process.env.AJAN_MODEL_URL, q: url.searchParams.get('q') ? searchIndex(index(), url.searchParams.get('q')) : undefined });
  if (req.method !== 'POST') return fail(405, 'Use POST');
  const site = process.env.SITE_ORIGIN, origin = req.headers.get('origin');
  if (site && origin && origin !== site) return fail(403, 'Wrong origin');
  if (limited(req)) return fail(429, 'Please wait a moment and try again');
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return fail(413, 'Files are too large. Please send up to 5 MB in total.');
  let body; try { body = await req.json(); } catch { return fail(400, 'Bad request'); }
  if (!body || typeof body !== 'object' || body.website) return ok({ reply: '', sources: [], notes: [] });

  const message = text(body.message, 4000), sector = text(body.sector, 60);
  const files = (Array.isArray(body.files) ? body.files : []).slice(0, MAX_FILES).map((f) => readDocument({ name: text(f && f.name, 120), text: typeof (f && f.text) === 'string' ? f.text.slice(0, 400000) : undefined, base64: typeof (f && f.base64) === 'string' ? f.base64 : undefined }));
  const notes = files.map((f) => f.note).filter(Boolean);
  const docText = files.map((f) => f.text).filter(Boolean).join('\n\n');
  if (!message && !docText) return ok({ reply: 'Hello, I am the Ajan SNS desk. Ask me anything, speak to me, or send a document, and tell me what you would like made from it.', sources: [], notes, desk: 'help', agent: 'Front Door', engine: 'ajan-rules' });

  const r = route(message + ' ' + docText.slice(0, 600), sector);
  const wanted = text(body.studio, 20);
  const studioId = STUDIOS.some((s) => s.id === wanted) ? wanted : (docText || /summar|quote|checklist|steps|letter|email|action|study/i.test(message) ? pickStudio(message, !!(docText && parseCsv(docText))) : null);
  const source = docText || (studioId ? message : '');
  const made = studioId && source ? runStudio(studioId, source) : null;
  const found = searchIndex(index(), message || docText.slice(0, 200), 5);

  let reply, engine = 'ajan-rules';
  const modelText = await ownModel({ message, sector, desk: r.deskName, agent: r.agent, document: docText.slice(0, 20000), studio: made && made.studio, draft: made && made.output, history: Array.isArray(body.history) ? body.history.slice(-6) : [] });
  if (modelText) { reply = modelText; engine = 'ajan-model'; }
  else if (made) reply = `${r.agent} (${r.deskName}) used the ${made.studio}:\n\n${made.output}`;
  else if (found.length) reply = `${r.agent} (${r.deskName}) can help with this. These pages in our library fit your question best:\n` + found.map((x, i) => `${i + 1}. ${x.title}${x.about ? ' - ' + x.about : ''}`).join('\n') + '\n\nSend a document, or tell me what to make from it, and a studio will do the work.';
  else reply = `${r.agent} (${r.deskName}) has your request. I did not find a matching page in our library yet. Tell me a little more, or send a document and choose what you want made from it.`;
  return ok({ reply, desk: r.deskName, agent: r.agent, also: r.also, studio: made ? made.studio : null, output: made ? made.output : null, sources: found, notes, engine });
};
