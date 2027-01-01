// /api/ajan: the Ajan SNS core. One door for chat, voice (already turned to text by the visitor's own device) and documents.
//   GET  -> what the desk offers: desks, studios, the kinds of file it reads, its limits; with ?q=words, the best pages of the library
//   POST -> one request, one answer. Two ways to send it:
//           JSON  { message, sector?, studio?, history?:[{role,text}], files?:[{name, text? | base64?}] }   (up to 5 MB)
//           form  (multipart/form-data) with the fields message, sector, studio, history and the files themselves under "files"
//   out: { reply, desk, agent, also, studio, output, sources:[{title,url,about}], links:[{title,url}], notes:[], read:[{name,kind}], engine }
// No outside AI service is called. If our own model is running, set AJAN_MODEL_URL (https) and it is asked first; when it is
// missing or fails, the built-in engine answers. Nothing a visitor sends is stored by this function.
// The door-keeper (_ajan_guard.mjs) limits how often and how much may be sent; documents are read in a separate worker
// (_ajan_worker.mjs) so the pages of the site are never held up.
import { STUDIOS, AGENTS, DESKS, READS, LIMITS, answer, searchIndex } from './_ajan_core.mjs';
import { NOTES } from './_ajan_docs.mjs';
import { knowledge } from './_ajan_know.mjs';
import { Refuse, json, makeGuard, clientKey, originCheck, corsHeaders, preflight, readBody, letGo, parseForm, MAX_JSON, SMALL, maxUpload } from './_ajan_guard.mjs';
import { runJob, refreshKnowledge } from './_ajan_worker.mjs';

const guard = makeGuard();
const str = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '');
const limited = (kind, cors) => (kind === 'busy'
  ? json(503, { error: 'The desk is busy just now. Please try again in a moment.' }, { 'Retry-After': '5', ...cors })
  : json(429, { error: 'Please wait a moment and try again.' }, { 'Retry-After': '20', ...cors }));
const modelUrl = () => { const u = process.env.AJAN_MODEL_URL; return u && /^https:\/\//.test(u) ? u : ''; };
async function ownModel(payload) {
  const url = modelUrl(); if (!url) return null;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.AJAN_MODEL_KEY ? { Authorization: 'Bearer ' + process.env.AJAN_MODEL_KEY } : {}) }, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null; const j = await r.json(); return typeof j.text === 'string' && j.text ? j.text.slice(0, 8000) : null;
  } catch { return null; }
}
const pastTurns = (h) => (Array.isArray(h) ? h.slice(-6).map((x) => ({ role: x && x.role === 'bot' ? 'bot' : 'user', text: str(x && x.text, 2000) })).filter((x) => x.text) : []);
const couldNotRead = (code) => ({ reply: `I could not read what you sent. ${NOTES[code] || NOTES.bad}`, desk: 'Member Help Desk', agent: 'Front Door', also: null, studio: null, output: null, sources: [], links: [], notes: [NOTES[code] || NOTES.bad], read: [], engine: 'ajan-rules' });

function about(url) {
  const K = knowledge(), q = (url.searchParams.get('q') || '').slice(0, 200);
  return { name: 'Ajan SNS core', desks: DESKS.map((d) => ({ id: d.id, name: d.name })), agents: AGENTS.length, studios: STUDIOS.map((s) => ({ id: s.id, name: s.name, blurb: s.blurb })),
    reads: READS, limits: { files: LIMITS.files, bytes: maxUpload(), message: LIMITS.message }, pagesKnown: K.index.length, pathways: K.pathways && K.pathways.pathways ? K.pathways.pathways.length : 0,
    ownModel: !!modelUrl(), q: q ? searchIndex(K.index, q) : undefined };
}

async function post(req, key, cors) {
  const type = req.headers.get('content-type') || '', form = /^multipart\/form-data/i.test(type);
  const big = form || !req.headers.has('content-length') || Number(req.headers.get('content-length')) > SMALL; // may carry a document
  let release = null, out, input, history;
  try {
    if (big) { const l = guard.take('doc', key); if (l) return limited(l, cors); release = guard.enter(key); if (!release) return limited('busy', cors); } else { const l = guard.take('chat', key); if (l) return limited(l, cors); }
    const buf = await readBody(req, form ? maxUpload() : big ? MAX_JSON : SMALL, big ? 60000 : 10000); // a file may take a minute to arrive on a slow line
    let body = null;
    if (form) {
      const f = parseForm(buf, type);
      if (f.fields.website) return json(200, { reply: '', sources: [], notes: [] }, cors); // the hidden field: people never fill it in, spam robots do
      input = { message: f.fields.message, sector: f.fields.sector, studio: f.fields.studio, files: f.files.slice(0, LIMITS.files + 1).map((x) => ({ name: x.name, start: x.start, end: x.end })) };
      if (f.fields.history) { try { history = JSON.parse(f.fields.history); } catch { history = null; } }
      if (input.files.length) body = buf.buffer;
    } else {
      let j; try { j = JSON.parse(buf.toString('utf8')); } catch { throw new Refuse(400, 'bad request'); }
      if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Refuse(400, 'bad request');
      if (j.website) return json(200, { reply: '', sources: [], notes: [] }, cors);
      input = { message: str(j.message, 16000), sector: str(j.sector, 200), studio: str(j.studio, 40), files: (Array.isArray(j.files) ? j.files : []).slice(0, LIMITS.files + 1)
        .map((f) => ({ name: str(f && f.name, 300), text: f && typeof f.text === 'string' ? f.text : undefined, base64: f && typeof f.base64 === 'string' ? f.base64 : undefined })) };
      history = j.history;
    }
    refreshKnowledge();
    if (input.files.length) {
      if (!release) { const l = guard.take('doc', key); if (l) return limited(l, cors); release = guard.enter(key); if (!release) return limited('busy', cors); } // a small request that carries a file after all
      try { out = await runJob(input, { body, wantDoc: !!modelUrl() }); } catch (e) {
        if (e && (e.code === 'too-slow' || e.code === 'too-large' || e.code === 'bad')) out = couldNotRead(e.code);
        else if (e && (e.code === 'no-worker' || e.code === 'no-room')) return json(503, { error: 'Documents cannot be read just now. Please try again in a few minutes, or paste the text into the box.' }, { 'Retry-After': e.code === 'no-room' ? '60' : '300', ...cors });
        else throw e;
      }
    } else out = answer(input, knowledge());
  } finally { if (release) release(); }
  const document = out.document || ''; delete out.document;
  if (modelUrl() && out.reply) {
    const t = await ownModel({ message: str(input.message, LIMITS.message), sector: str(input.sector, 60), desk: out.desk, agent: out.agent, document, studio: out.studio, draft: out.output, history: pastTurns(history) });
    if (t) { out.reply = t; out.engine = 'ajan-model'; }
  }
  return json(200, out, cors);
}

const WORDS = { 400: 'That request could not be read. Please try again.', 408: 'The upload took too long. Please try again, or send a smaller file.' };
async function serve(req) {
  let cors = {};
  try {
    if (req.method === 'OPTIONS') return preflight(req);
    const origin = originCheck(req);
    if (origin === null) return json(403, { error: 'This desk answers only on its own pages.' });
    cors = corsHeaders(origin);
    const key = clientKey(req);
    if (req.method === 'GET' || req.method === 'HEAD') { const l = guard.take('get', key); if (l) return limited(l, cors); refreshKnowledge(); return json(200, about(new URL(req.url)), cors); }
    if (req.method !== 'POST') return json(405, { error: 'Use POST' }, { Allow: 'GET, POST, OPTIONS', ...cors });
    return await post(req, key, cors);
  } catch (e) {
    if (e instanceof Refuse) {
      const tooLarge = e.cap >= 1e6 ? `That is too large for one message. Send up to ${Math.floor(e.cap / 1e6)} MB at a time, or only the pages that matter.` : 'That message is too long. Please shorten it.';
      return json(e.status, { error: e.status === 413 ? tooLarge : WORDS[e.status] || WORDS[400] }, { ...e.headers, ...cors });
    }
    if (process.env.AJAN_DEBUG) console.error('[ajan]', e);
    return json(500, { error: 'Something went wrong. Please try again.' }, cors);
  }
};
// Whatever the answer: what is left of the request on the line is read and dropped, or the answer says that the connection
// ends (see letGo). A request is never answered "keep this connection" while part of it is still unread.
export default async (req) => {
  let res; try { res = await serve(req); } catch { res = json(500, { error: 'Something went wrong. Please try again.' }); }
  let rest = 'close'; try { rest = letGo(req); } catch { /* counted as unread */ }
  if (rest === 'close') { try { res.headers.set('Connection', 'close'); } catch { /* an answer whose headers cannot be changed goes as it is */ } }
  return res;
};
