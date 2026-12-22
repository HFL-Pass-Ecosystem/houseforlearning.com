// Ajan SNS core engine. Our own code, no outside AI service is called anywhere in this file.
//  - agents: the 52-agent registry (13 desks of 4) and the router that picks the right desk for a request
//  - readDocument: pulls text out of txt, md, csv, json, html, xml, docx and (best effort) pdf
//  - studios: the studio apps that turn a request or a document into sector output
//  - searchIndex: our own word-weight search over the site (data/ajan-index.json, built by tools/build_ajan_index.mjs)
// When our own language model is ready, set AJAN_MODEL_URL (see ajan.mjs). Until then this engine answers by rules and retrieval.
import zlib from 'node:zlib';

// ---------- agents ----------
// 13 desks x 4 agents = 52. Names are working titles: replace the table below with the founder's official 52 names.
export const DESKS = [
  { id: 'learn', name: 'Learning Desk', words: 'course learn study lesson teach train exam certificate level l1 l2 l3 l4 l5 l6 l7 school student syllabus curriculum', agents: ['Course Builder', 'Tutor', 'Assessor', 'Credential Clerk'] },
  { id: 'career', name: 'Career Desk', words: 'career job resume cv interview hire hiring role salary skills pathway promotion', agents: ['Pathway Planner', 'Resume Coach', 'Interview Coach', 'Role Matcher'] },
  { id: 'market', name: 'Marketplace Desk', words: 'buy sell product price quote order marketplace shop catalogue supplier stock inventory resell', agents: ['Catalogue Keeper', 'Quote Writer', 'Order Clerk', 'Supplier Scout'] },
  { id: 'work', name: 'Workplace Desk', words: 'project task team meeting workspace plan schedule deadline milestone manage workflow', agents: ['Project Planner', 'Meeting Scribe', 'Task Router', 'Workflow Keeper'] },
  { id: 'finance', name: 'Finance Desk', words: 'invoice payment bill tax budget cost revenue profit cash loan fund finance bank ledger gst vat', agents: ['Billing Clerk', 'Budget Analyst', 'Cash Forecaster', 'Tax Organiser'] },
  { id: 'legal', name: 'Legal and Policy Desk', words: 'contract agreement terms policy clause nda legal compliance licence law privacy', agents: ['Contract Reader', 'Policy Writer', 'Compliance Checker', 'Clause Finder'] },
  { id: 'build', name: 'Build and Engineering Desk', words: 'code app software website api database build deploy bug test design system architecture', agents: ['Code Builder', 'Test Writer', 'Systems Designer', 'Release Keeper'] },
  { id: 'industry', name: 'Industry Desk', words: 'factory manufacturing pcb semiconductor electronics campus plant machine equipment supply logistics shipment', agents: ['Process Engineer', 'Supply Planner', 'Equipment Advisor', 'Logistics Tracker'] },
  { id: 'health', name: 'Wellbeing Desk', words: 'health yoga wellness fitness diet care sleep stress clean air', agents: ['Wellness Guide', 'Routine Planner', 'Care Navigator', 'Habit Coach'] },
  { id: 'media', name: 'Media and Brand Desk', words: 'brand post social video script poster logo story content caption campaign newsletter', agents: ['Brand Writer', 'Script Writer', 'Campaign Planner', 'Caption Maker'] },
  { id: 'data', name: 'Data and Insight Desk', words: 'data report analysis chart table spreadsheet csv trend summary statistics dashboard', agents: ['Data Reader', 'Report Writer', 'Trend Spotter', 'Dashboard Maker'] },
  { id: 'secure', name: 'Cyber and Trust Desk', words: 'security cyber password risk breach threat audit access encryption trust fraud', agents: ['Risk Reviewer', 'Access Guard', 'Audit Keeper', 'Incident Scribe'] },
  { id: 'help', name: 'Member Help Desk', words: 'help support account login pass membership refund complaint contact how where', agents: ['Front Door', 'Account Helper', 'Complaint Handler', 'Guide'] },
];
export const AGENTS = DESKS.flatMap((d) => d.agents.map((a, i) => ({ id: `${d.id}-${i + 1}`, desk: d.id, name: a })));

const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ');
const words = (s) => norm(s).split(/\s+/).filter((w) => w.length > 1);
const STOP = new Set('the a an and or of to in on for with is are was were be been it this that as at by from we you i me my our your their they them his her he she not no yes can will would should could do does did have has had if then than so but about into over under up down out more most some any all each per via also just very'.split(' '));

export function route(message, sector) {
  const w = new Set(words(message + ' ' + (sector || '')));
  const scored = DESKS.map((d) => {
    const dw = d.words.split(' ');
    return { d, s: dw.filter((x) => w.has(x)).length };
  }).sort((a, b) => b.s - a.s);
  const best = scored[0].s > 0 ? scored[0].d : DESKS.find((x) => x.id === 'help');
  const second = scored[1].s > 0 && scored[1].d.id !== best.id ? scored[1].d : null;
  const agent = AGENTS.find((a) => a.desk === best.id && a.id.endsWith('-' + (1 + (scored[0].s % 4)))) || AGENTS.find((a) => a.desk === best.id);
  return { desk: best.id, deskName: best.name, agent: agent.name, agentId: agent.id, also: second ? second.name : null, matched: scored[0].s };
}

// ---------- documents ----------
const TEXT_EXT = ['txt', 'md', 'csv', 'tsv', 'json', 'html', 'htm', 'xml', 'log'];
export const stripTags = (h) => String(h).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

function zipEntries(buf) { // minimal zip reader (central directory)
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = {};
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const lh = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    out[name] = () => { const raw = buf.subarray(lh, lh + csize); return method === 0 ? raw : zlib.inflateRawSync(raw); };
    p += 46 + nl + xl + cl;
  }
  return out;
}
function docxText(buf) {
  const z = zipEntries(buf); const f = z['word/document.xml']; if (!f) throw new Error('no document.xml');
  return f().toString('utf8').replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();
}
function xlsxText(buf) {
  const z = zipEntries(buf); const ss = z['xl/sharedStrings.xml'];
  const strs = ss ? [...ss().toString('utf8').matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]) : [];
  const sh = Object.keys(z).find((k) => /^xl\/worksheets\/sheet1\.xml$/.test(k)); if (!sh) return strs.join('\n');
  const rows = [...z[sh]().toString('utf8').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => [...r[1].matchAll(/<c([^>]*)>(?:[\s\S]*?<v>([\s\S]*?)<\/v>)?/g)].map((c) => (/t="s"/.test(c[1]) ? strs[Number(c[2])] : c[2]) ?? '').join(','));
  return rows.join('\n');
}
function pdfText(buf) { // best effort: text in Flate streams drawn with Tj / TJ. Scanned or encrypted PDFs give little or nothing.
  const s = buf.toString('latin1'); const out = [];
  for (const m of s.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let d; try { d = zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); } catch { continue; }
    for (const t of d.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:\\.|[^\]])*)\]\s*TJ/g)) {
      const raw = t[1] ?? [...t[2].matchAll(/\(((?:\\.|[^\\)])*)\)/g)].map((x) => x[1]).join('');
      out.push(raw.replace(/\\([()\\])/g, '$1').replace(/\\n/g, ' '));
    }
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}
export function readDocument(file) { // {name, text?, base64?} -> {name, kind, text, note?}
  const name = String(file.name || 'document'); const ext = (name.split('.').pop() || '').toLowerCase();
  try {
    if (typeof file.text === 'string') return { name, kind: ext || 'text', text: ext === 'html' || ext === 'htm' || ext === 'xml' ? stripTags(file.text) : file.text };
    const buf = Buffer.from(String(file.base64 || ''), 'base64');
    if (ext === 'docx') return { name, kind: 'docx', text: docxText(buf) };
    if (ext === 'xlsx') return { name, kind: 'xlsx', text: xlsxText(buf) };
    if (ext === 'pdf') { const t = pdfText(buf); return { name, kind: 'pdf', text: t, note: t ? 'PDF read on a best-effort basis.' : 'No readable text found in this PDF (it may be a scan). Paste the text or send a Word or text copy.' }; }
    if (TEXT_EXT.includes(ext)) return { name, kind: ext, text: buf.toString('utf8') };
    return { name, kind: ext, text: '', note: `The ${ext || 'unknown'} format is not read yet. Send it as Word, Excel, PDF, text, CSV, HTML or JSON.` };
  } catch (e) { return { name, kind: ext, text: '', note: 'This file could not be opened.' }; }
}

// ---------- text helpers ----------
export const sentences = (t) => String(t).replace(/\s+/g, ' ').split(/(?<=[.!?।])\s+(?=[\p{Lu}\d"'(])/u).map((s) => s.trim()).filter((s) => s.length > 25 && s.length < 400);
function weights(t) { const f = {}; for (const w of words(t)) if (!STOP.has(w) && w.length > 2) f[w] = (f[w] || 0) + 1; return f; }
export function keyPoints(t, n = 6) {
  const ss = sentences(t); if (!ss.length) return [];
  const f = weights(t);
  const sc = ss.map((s, i) => { const ws = words(s).filter((w) => f[w]); return { s, i, v: ws.reduce((a, w) => a + f[w], 0) / Math.sqrt(ws.length || 1) + (i < 3 ? 1 : 0) }; });
  return sc.sort((a, b) => b.v - a.v).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.s);
}
export function topTerms(t, n = 8) { return Object.entries(weights(t)).sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]); }
export function actions(t) {
  const re = /\b(must|shall|need to|needs to|should|will|to be done|action|deadline|due|by \d|before|submit|send|review|approve|pay|complete|prepare|arrange)\b/i;
  return sentences(t).filter((s) => re.test(s)).slice(0, 10);
}
export function facts(t) {
  const u = (re) => [...new Set([...String(t).matchAll(re)].map((m) => m[0]))].slice(0, 12);
  return {
    money: u(/(?:₹|Rs\.?|INR|USD|US\$|\$|AED|€|£)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:crore|lakh|million|billion|M|bn|k))?/gi),
    dates: u(/\b\d{1,2}[\s\/.-](?:\d{1,2}|[A-Za-z]{3,9})[\s\/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g),
    emails: u(/[\w.+-]+@[\w-]+\.[\w.-]+/g),
    percents: u(/\b\d+(?:\.\d+)?\s?%/g),
  };
}
export function parseCsv(t) {
  const lines = String(t).split(/\r?\n/).filter((l) => l.trim()); if (lines.length < 2) return null;
  const d = [',', '\t', ';', '|'].map((c) => [c, lines[0].split(c).length]).sort((a, b) => b[1] - a[1])[0]; if (d[1] < 2) return null;
  const split = (l) => { const o = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === d[0] && !q) { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o.map((x) => x.trim()); };
  const head = split(lines[0]); const rows = lines.slice(1).map(split);
  const cols = head.map((h, i) => { const v = rows.map((r) => r[i]).filter((x) => x !== undefined && x !== ''); const nums = v.map((x) => Number(String(x).replace(/[,₹$%]/g, ''))).filter((x) => Number.isFinite(x));
    if (v.length && nums.length / v.length > 0.8) { const sum = nums.reduce((a, b) => a + b, 0); return { name: h, type: 'number', count: nums.length, sum, mean: sum / nums.length, min: Math.min(...nums), max: Math.max(...nums) }; }
    const c = {}; v.forEach((x) => { c[x] = (c[x] || 0) + 1; }); return { name: h, type: 'text', count: v.length, distinct: Object.keys(c).length, top: Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]) }; });
  return { rows: rows.length, cols };
}

// ---------- studios ----------
const bullet = (a) => a.map((x) => `• ${x}`).join('\n');
const clip = (t, n = 6000) => String(t).slice(0, n);
export const STUDIOS = [
  { id: 'summary', name: 'Summary Studio', blurb: 'Short summary and key points of anything you send.', run: (t) => { const k = keyPoints(t, 6); return k.length ? `Summary\n${bullet(k)}\n\nMain topics: ${topTerms(t).join(', ')}` : 'There was not enough text to summarise.'; } },
  { id: 'actions', name: 'Action Plan Studio', blurb: 'Pulls out who-does-what style actions and deadlines.', run: (t) => { const a = actions(t), f = facts(t); return (a.length ? `Actions found\n${bullet(a.map((x, i) => `${i + 1}. ${x}`))}` : 'No clear actions were found.') + (f.dates.length ? `\n\nDates mentioned: ${f.dates.join(', ')}` : ''); } },
  { id: 'facts', name: 'Facts and Figures Studio', blurb: 'Lists amounts, dates, percentages and contacts found.', run: (t) => { const f = facts(t); const l = Object.entries(f).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.join(', ')}`); return l.length ? l.join('\n') : 'No amounts, dates or contacts were found.'; } },
  { id: 'table', name: 'Data Studio', blurb: 'Reads a CSV or Excel sheet and reports each column.', run: (t) => { const p = parseCsv(t); if (!p) return 'This does not look like a table. Send a CSV or Excel file.'; return `${p.rows} rows, ${p.cols.length} columns\n` + p.cols.map((c) => c.type === 'number' ? `• ${c.name}: total ${+c.sum.toFixed(2)}, average ${+c.mean.toFixed(2)}, lowest ${c.min}, highest ${c.max}` : `• ${c.name}: ${c.distinct} different values; most common: ${c.top.join(', ')}`).join('\n'); } },
  { id: 'study', name: 'Study Plan Studio', blurb: 'Turns material into a 7-step learning ladder with check questions.', run: (t) => { const k = keyPoints(t, 7); if (!k.length) return 'Send some study material first.'; const lv = ['L1 Know', 'L2 Understand', 'L3 Apply', 'L4 Analyse', 'L5 Evaluate', 'L6 Create', 'L7 Lead'];
    return 'Study ladder\n' + k.map((s, i) => `${lv[i]}: ${s}\n   Check yourself: In your own words, what does this mean for your work?`).join('\n'); } },
  { id: 'quote', name: 'Quote and Proposal Studio', blurb: 'Drafts a quotation skeleton from the items and amounts in your request.', run: (t) => { const f = facts(t); const items = sentences(t).filter((s) => /\d/.test(s)).slice(0, 8); return `Quotation draft\nValid for 30 days.\n${items.length ? bullet(items) : '• (list the items and quantities)'}\n\nAmounts seen: ${f.money.join(', ') || 'none yet'}\nA person confirms final prices before this is sent.`; } },
  { id: 'letter', name: 'Letter and Email Studio', blurb: 'Drafts a polite reply from the points in a message.', run: (t) => { const k = keyPoints(t, 3); return `Dear Sir or Madam,\n\nThank you for your message. ${k.length ? 'We note the following: ' + k.join(' ') : ''}\n\nWe will review this and reply with our next steps shortly.\n\nWith regards,\nAjan SNS desk`; } },
  { id: 'checklist', name: 'Checklist and SOP Studio', blurb: 'Makes a tick-list from the steps in a document.', run: (t) => { const s = sentences(t).filter((x) => /\b(step|first|then|next|finally|check|ensure|make sure|must|should)\b/i.test(x)).slice(0, 12); return s.length ? 'Checklist\n' + s.map((x) => `☐ ${x}`).join('\n') : 'No steps were found. Send a procedure or instructions.'; } },
];

export function runStudio(id, text) { const s = STUDIOS.find((x) => x.id === id); return s ? { studio: s.name, output: s.run(clip(text)) } : null; }
export function pickStudio(message, hasTable) {
  const m = norm(message);
  const rules = [['quote', /quote|quotation|price|proposal/], ['actions', /action|task|deadline|to.?do|follow.?up/], ['facts', /figure|amount|date|number|fact/], ['table', /table|csv|excel|sheet|column|total/], ['study', /study|learn|course|teach|quiz|exam/], ['letter', /letter|email|reply|draft/], ['checklist', /checklist|steps|procedure|sop/], ['summary', /summar|brief|overview|key point|explain|tl;?dr/]];
  for (const [id, re] of rules) if (re.test(m)) return id;
  return hasTable ? 'table' : 'summary';
}

// ---------- own search ----------
export function searchIndex(index, query, n = 5) {
  const q = words(query).filter((w) => !STOP.has(w)); if (!q.length || !Array.isArray(index)) return [];
  const df = {}; for (const w of q) df[w] = index.reduce((a, p) => a + (p.k.includes(w) ? 1 : 0), 0) || 1;
  return index.map((p) => { const t = norm(p.t), k = p.k; let s = 0; for (const w of q) { if (t.includes(w)) s += 3 * Math.log(1 + index.length / df[w]); else if (k.includes(w)) s += Math.log(1 + index.length / df[w]); } return { p, s }; })
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map((x) => ({ title: x.p.t, url: x.p.u, about: x.p.d }));
}
