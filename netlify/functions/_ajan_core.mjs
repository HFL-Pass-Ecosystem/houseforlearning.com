// Ajan SNS core engine. Our own code: no outside AI service is called anywhere in this file.
//  - agents: the 52-agent registry (13 desks of 4) and the router that picks the right desk for a request
//  - text helpers: sentences, key points, actions, facts. Each one takes time in proportion to the text, whatever the text holds
//  - studios: the studio apps that turn a request or a document into output (nine today, the Pathway Studio is the newest)
//  - answer(): one request in, one answer out. Documents are read by _ajan_docs.mjs, the library and the pathways by _ajan_know.mjs
// When our own language model is ready, set AJAN_MODEL_URL (see ajan.mjs). Until then this engine answers by rules and retrieval.
import { makeBudget, htmlToText, oneLine } from './_ajan_scan.mjs';
import { readDocument, READS } from './_ajan_docs.mjs';
import { tableStats, sniffDelimiter, csvRows, textTables, describeTable } from './_ajan_table.mjs';
import { norm, words, STOP, searchIndex, hasPage, pathwayAnswer, matchPathway, matchAtlas, knowledge } from './_ajan_know.mjs';

export { readDocument, READS, searchIndex };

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
const DESK_WORDS = DESKS.map((d) => d.words.split(' '));

export function route(message, sector) {
  const w = new Set(words(String(message || '').slice(0, 6000) + ' ' + (sector || '')));
  const scored = DESKS.map((d, i) => ({ d, s: DESK_WORDS[i].filter((x) => w.has(x)).length })).sort((a, b) => b.s - a.s);
  const best = scored[0].s > 0 ? scored[0].d : DESKS.find((x) => x.id === 'help');
  const second = scored[1].s > 0 && scored[1].d.id !== best.id ? scored[1].d : null;
  const agent = AGENTS.find((a) => a.desk === best.id && a.id.endsWith('-' + (1 + (scored[0].s % 4)))) || AGENTS.find((a) => a.desk === best.id);
  return { desk: best.id, deskName: best.name, agent: agent.name, agentId: agent.id, also: second ? second.name : null, matched: scored[0].s };
}

// ---------- text helpers ----------
// Kept for older callers: the text of a web page on one line.
export const stripTags = (h) => oneLine(htmlToText(String(h == null ? '' : h), 400000));

const ABBR = new Set(['rs', 'no', 'nos', 'dr', 'mr', 'mrs', 'ms', 'st', 'vs', 'etc', 'eg', 'ie', 'fig', 'sec', 'art', 'ltd', 'inc', 'co', 'pvt', 'smt', 'shri', 'sri', 'jr', 'sr', 'prof', 'approx', 'dept', 'govt', 'vol', 'pp', 'ref', 'tel', 'ext']);
const CLOSERS = new Set(['"', "'", ')', ']', '”', '’', '»']), OPENERS = new Set(['"', "'", '(', '[', '“', '‘', '«']);
const isDigit = (c) => c >= '0' && c <= '9';
const isLetter = (c) => c.toLowerCase() !== c.toUpperCase() || c > '\u02af'; // a quick test; scripts without capitals count as letters
const startsSentence = (c) => isDigit(c) || OPENERS.has(c) || (c.toLowerCase() !== c.toUpperCase() ? c === c.toUpperCase() : c > '\u02af');
const BULLET = /^(?:[•◦▪■●○*·–—-]|\d{1,3}[.)]|[a-zA-Z][.)]|\(\w{1,3}\))\s/;
// One paragraph into sentences, in one pass. "Rs. 500", "3.5", "A. Kumar" and "e.g." do not end a sentence.
function cut(p, out, limit) {
  const n = p.length; let a = 0;
  const keep = (s) => { s = s.trim(); if (s.length > 25 && s.length < 400) out.push(s); };
  for (let i = 0; i < n && out.length < limit; i++) {
    const ch = p[i];
    if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '।' && ch !== '؟') continue;
    let j = i + 1; while (j < n && CLOSERS.has(p[j])) j++;
    if (j < n && p[j] !== ' ') continue;
    let k = j; while (k < n && p[k] === ' ') k++;
    if (k < n && ch !== '।' && !startsSentence(p[k])) continue;
    if (ch === '.') {
      let b = i; while (b > a && i - b < 12 && isLetter(p[b - 1])) b--;
      const w = p.slice(b, i).toLowerCase();
      if (w.length === 1 || ABBR.has(w)) continue;
    }
    keep(p.slice(a, j)); a = k; i = k - 1;
  }
  if (a < n && out.length < limit) keep(p.slice(a));
}
// The sentences of a text (25 to 400 letters long each, at most "limit" of them). Lines that were wrapped by the page are
// joined again; table rows (lines with tabs) are not sentences and are left out.
export function sentences(t, limit = 6000) {
  const s = String(t == null ? '' : t), n = s.length, out = []; let para = '', last = 0, i = 0;
  const flush = () => { if (para) { cut(para, out, limit); para = ''; } };
  while (i < n && out.length < limit) {
    let j = s.indexOf('\n', i); if (j < 0) j = n;
    const raw = s.slice(i, Math.min(j, i + 20000)); i = j + 1;
    if (raw.indexOf('\t') >= 0) { flush(); last = 0; continue; }
    const line = raw.replace(/[\s\u00a0]+/g, ' ').trim();
    if (!line) { flush(); last = 0; continue; }
    if (para) {
      const e = para[para.length - 1], ended = e === '.' || e === '!' || e === '?' || e === '।' || e === ':' || CLOSERS.has(e);
      if (ended || BULLET.test(line) || (last < 40 && startsSentence(line[0])) || para.length > 4000) flush();
    }
    para = para ? para + ' ' + line : line; last = line.length;
  }
  flush();
  return out;
}
// Sentences once each: a line that repeats on every page (a running header) is dropped.
function uniqueSentences(t, limit) {
  const all = sentences(t, limit), count = new Map(), key = (s) => s.toLowerCase().replace(/\d+/g, '#');
  for (const s of all) { const k = key(s); count.set(k, (count.get(k) || 0) + 1); }
  const seen = new Set();
  return all.filter((s) => { const k = key(s); if (count.get(k) > 2 || seen.has(k)) return false; seen.add(k); return true; });
}
const content = (s) => words(s).filter((w) => w.length > 2 && !STOP.has(w));
export function keyPoints(t, n = 6) {
  const ss = uniqueSentences(t); if (!ss.length) return [];
  const f = new Map(), ws = ss.map((s) => { const w = content(s); for (const x of w) f.set(x, (f.get(x) || 0) + 1); return w; });
  const sc = ss.map((s, i) => ({ s, i, v: ws[i].reduce((a, w) => a + Math.log(1 + f.get(w)), 0) / Math.sqrt(ws[i].length || 1) + (i < 3 ? 1 : 0) }));
  return sc.sort((a, b) => b.v - a.v || a.i - b.i).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.s);
}
export function topTerms(t, n = 8) {
  const f = new Map(); for (const w of content(String(t == null ? '' : t).slice(0, 400000))) if (!/^\d+$/.test(w)) f.set(w, (f.get(w) || 0) + 1);
  return [...f.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
}
const ACTION = /\b(?:must|shall|need to|needs to|should|will|to be done|action|deadline|due|by \d|before|submit|send|review|approve|pay|complete|prepare|arrange)\b/i;
export function actions(t) { const out = []; for (const s of sentences(t)) { if (ACTION.test(s)) { out.push(s); if (out.length >= 10) break; } } return out; }

// The first different matches of a pattern. Each pattern below is written so that it cannot re-read long text.
function take(re, t, ok, max = 12) {
  const seen = new Set(); let m, n = 0; re.lastIndex = 0;
  while (seen.size < max && n++ < 20000 && (m = re.exec(t))) { if (m[0] === '') { re.lastIndex++; continue; } if (!ok || ok(m)) seen.add(m[0].trim()); }
  return [...seen];
}
const MON = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const DATE_WORDS = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?[ -]${MON}\\.?,?[ -]\\d{2,4}\\b|\\b${MON}\\.? \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}\\b|\\b${MON}\\.? \\d{4}\\b`, 'gi');
const DATE_NUM = /\b(\d{1,2})([/.-])(\d{1,2})\2(\d{2,4})\b|\b\d{4}-\d{2}-\d{2}\b/g;
const dateOk = (m) => { if (m[1] === undefined) return true; const a = +m[1], b = +m[3], y = m[4]; return a >= 1 && b >= 1 && ((a <= 31 && b <= 12) || (a <= 12 && b <= 31)) && (y.length === 4 ? +y >= 1900 && +y <= 2100 : y.length === 2 && m[2] !== '.'); };
const MONEY = /(?:[₹$€£]|(?<![A-Za-z])(?:Rs\.?|INR|USD|US\$|AED|Dhs?\.?|EUR|GBP|SAR|QAR|SGD|CAD|AUD))\s?\d[\d,]*(?:\.\d{1,4})?(?:\s?(?:crores?|lakhs?|million|billion|thousand|mn|bn|cr|[MKk])\b)?|\b\d{1,3}(?:,\d{2,3}){0,6}(?:\.\d{1,4})?\s?(?:crores?|lakhs?|million|billion)\b/gi;
const PERCENT = /\b\d{1,15}(?:\.\d{1,6})?\s?%/g;
function emails(t, max = 12) { // found from each "@" outwards, so a long run of letters is never read twice
  const out = new Set(), local = /[A-Za-z0-9._%+-]/, host = /[A-Za-z0-9.-]/; let i = -1;
  for (let n = 0; n < 5000 && out.size < max; n++) {
    i = t.indexOf('@', i + 1); if (i < 0) break;
    let a = i; while (a > 0 && i - a < 64 && local.test(t[a - 1])) a--;
    let b = i + 1; while (b < t.length && b - i < 254 && host.test(t[b])) b++;
    const l = t.slice(a, i).replace(/^[._%+-]+/, ''), h = t.slice(i + 1, b).replace(/[.-]+$/, '');
    if (l && /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(h) && /[A-Za-z]{2,}$/.test(h)) out.add(l + '@' + h);
  }
  return [...out];
}
export function facts(t) {
  const s = String(t == null ? '' : t).slice(0, 300000);
  return { money: take(MONEY, s), dates: [...new Set([...take(DATE_WORDS, s), ...take(DATE_NUM, s, dateOk)])].slice(0, 12), emails: emails(s), percents: take(PERCENT, s) };
}

// ---------- tables ----------
// Kept for older callers: the facts of a text that is one table (CSV or tab-separated). null when it is not a table.
export function parseCsv(t) {
  const s = String(t == null ? '' : t).slice(0, 2000000), d = sniffDelimiter(s); if (!d) return null;
  const st = tableStats(''); csvRows(s, d, (row) => st.add(row));
  const r = st.result(); return r.rows > 0 && r.cols.length > 1 ? r : null;
}
// The tables written inside a text: blocks of tab-separated rows (what the readers make of a table), or the text as one CSV.
function tablesInText(t) {
  const out = [];
  for (const b of textTables(t, 6)) { const st = tableStats(b.name); for (const row of b.rows) st.add(row); const r = st.result(); if (r.rows > 0 && r.cols.length > 1) out.push(r); }
  if (!out.length) { const p = parseCsv(t); if (p) out.push(p); }
  return out;
}
const mostlyRows = (t) => { // is this text a table more than it is prose?
  const s = t.slice(0, 60000); let lines = 0, rows = 0, i = 0;
  while (i < s.length) { let j = s.indexOf('\n', i); if (j < 0) j = s.length; if (j > i) { lines++; if (s.slice(i, j).indexOf('\t') >= 0) rows++; } i = j + 1; }
  return lines >= 3 && rows / lines > 0.6;
};

// ---------- studios ----------
const bullet = (a) => a.map((x) => `• ${x}`).join('\n');
const STUDIO_TEXT = 600000; // letters of text one studio works on
export const STUDIOS = [
  { id: 'summary', name: 'Summary Studio', blurb: 'Short summary and key points of anything you send.', run: (t) => { const k = keyPoints(t, 6); return k.length ? `Summary\n${bullet(k)}\n\nMain topics: ${topTerms(t).join(', ')}` : 'There was not enough text to summarise.'; } },
  { id: 'actions', name: 'Action Plan Studio', blurb: 'Pulls out who-does-what style actions and deadlines.', run: (t) => { const a = actions(t), f = facts(t); return (a.length ? `Actions found\n${bullet(a.map((x, i) => `${i + 1}. ${x}`))}` : 'No clear actions were found.') + (f.dates.length ? `\n\nDates mentioned: ${f.dates.join(', ')}` : ''); } },
  { id: 'facts', name: 'Facts and Figures Studio', blurb: 'Lists amounts, dates, percentages and contacts found.', run: (t) => { const f = facts(t); const l = Object.entries(f).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.join(', ')}`); return l.length ? l.join('\n') : 'No amounts, dates or contacts were found.'; } },
  { id: 'table', name: 'Data Studio', blurb: 'Reads a CSV file, an Excel workbook or a table in a document and reports each column.', run: (t, ctx) => {
    const tabs = ctx && ctx.tables && ctx.tables.length ? ctx.tables : tablesInText(t);
    if (!tabs.length) return 'This does not look like a table. Send a CSV or Excel file, or a document with a table in it.';
    return tabs.slice(0, 12).map(describeTable).join('\n\n') + (tabs.length > 12 ? `\n\n…and ${tabs.length - 12} more ${tabs.length - 12 === 1 ? 'table' : 'tables'} not listed here.` : ''); } },
  { id: 'study', name: 'Study Plan Studio', blurb: 'Turns material into a 7-step learning ladder with check questions.', run: (t) => { const k = keyPoints(t, 7); if (!k.length) return 'Send some study material first.'; const lv = ['L1 Know', 'L2 Understand', 'L3 Apply', 'L4 Analyse', 'L5 Evaluate', 'L6 Create', 'L7 Lead'];
    return 'Study ladder\n' + k.map((s, i) => `${lv[i]}: ${s}\n   Check yourself: In your own words, what does this mean for your work?`).join('\n'); } },
  { id: 'quote', name: 'Quote and Proposal Studio', blurb: 'Drafts a quotation skeleton from the items and amounts in your request.', run: (t) => { const f = facts(t); const items = []; for (const s of sentences(t)) { if (/\d/.test(s)) { items.push(s); if (items.length >= 8) break; } } return `Quotation draft for you to complete and send\nValid for 30 days.\n${items.length ? bullet(items) : '• Add your items and quantities.'}\n\nAmounts seen: ${f.money.join(', ') || 'none yet'}\nCheck every price and total before you send this.`; } },
  { id: 'letter', name: 'Letter and Email Studio', blurb: 'Drafts a polite reply from the points in a message.', run: (t) => { const k = keyPoints(t, 3); return `Draft reply for you to check, sign and send\n\nDear Sir or Madam,\n\nThank you for your message. ${k.length ? 'We note the following: ' + k.join(' ') : ''}\n\nWe will review this and reply with our next steps shortly.\n\nWith regards,`; } },
  { id: 'checklist', name: 'Checklist and SOP Studio', blurb: 'Makes a tick-list from the steps in a document.', run: (t) => { const s = []; for (const x of sentences(t)) { if (/\b(?:step|first|then|next|finally|check|ensure|make sure|must|should)\b/i.test(x)) { s.push(x); if (s.length >= 12) break; } } return s.length ? 'Checklist\n' + s.map((x) => `☐ ${x}`).join('\n') : 'No steps were found. Send a procedure or instructions.'; } },
  { id: 'pathway', name: 'Pathway Studio', blurb: 'Connects a course to its career pathway, or a career to the courses that lead to it.', run: (t, ctx) => pathwayAnswer(((ctx && ctx.K) || knowledge()).pathways, ctx && ctx.hasDoc ? `${ctx.message || ''}\n${t}` : t) },
];

export function runStudio(id, text, ctx) {
  const s = STUDIOS.find((x) => x.id === id); if (!s) return null;
  const r = s.run(String(text == null ? '' : text).slice(0, STUDIO_TEXT), ctx || {});
  return typeof r === 'string' ? { studio: s.name, output: r, links: [] } : { studio: s.name, output: r.output, links: r.links || [] };
}
// Which studio does a request ask for? An output named in so many words ("a summary", "a quotation") counts double; a word
// that is only about the subject counts once. With nothing to go on: the Data Studio for a table, else the Summary Studio.
const PICK = [
  ['quote', /\b(?:quot(?:e|es|ed|ation|ations)|proposals?|estimates?)\b/, /\b(?:prices?|pricing|rates?|costs?)\b/g],
  ['actions', /\b(?:action (?:plan|items?|points?)|to ?do list|follow ?ups?|next steps)\b/, /\b(?:actions?|tasks?|deadlines?|to ?dos?)\b/g],
  ['facts', /\b(?:facts? and figures|key figures|list (?:the )?(?:amounts|dates|numbers))\b/, /\b(?:figures?|amounts?|dates?|numbers?|facts?)\b/g],
  ['table', /\b(?:data studio|analy[sz]e (?:the |this )?(?:table|sheet|data|csv)|column totals?)\b/, /\b(?:tables?|csv|excel|(?:spread|work)?sheets?|columns?|totals?)\b/g],
  ['pathway', /\b(?:pathways?|career (?:paths?|plans?|ladders?|options?)|(?:which|what) courses?|what (?:should|can) i (?:study|learn|become))\b/, /\b(?:careers?|become|becoming|professions?|vocations?|jobs?|roles?)\b/g],
  ['study', /\b(?:study (?:plan|ladder|guide)|lesson plan|quiz me|revision)\b/, /\b(?:study|studying|learn|learning|courses?|teach|teaching|teachers?|quiz|quizzes|exams?|examinations?)\b/g],
  ['letter', /\b(?:(?:news)?letters?|e ?mails?|reply|replies|respond)\b/, /\b(?:draft|write to)\b/g],
  ['checklist', /\b(?:check ?lists?|sops?|procedures?|step by step)\b/, /\b(?:steps|ensure|tick)\b/g],
  ['summary', /\b(?:summar[a-z]*|overview|key points?|tl dr|in brief|gist|main points?)\b/, /\b(?:explain[a-z]*|brief(?:ly)?|short)\b/g],
]; // whole words only: "logistics" is not "gist", and "corporate strategy" has no "rate"
function scores(message) {
  const m = norm(String(message || '').slice(0, 4000)).replace(/\s+/g, ' ');
  return PICK.map(([id, strong, weak]) => { const w = m.match(weak); return { id, strong: strong.test(m), s: (strong.test(m) ? 2 : 0) + Math.min(3, w ? w.length : 0) }; });
}
export function pickStudio(message, hasTable) {
  let best = null; for (const x of scores(message)) if (x.s > 0 && (!best || x.s > best.s)) best = x;
  return best ? best.id : hasTable ? 'table' : 'summary';
}
// A question about a career, or about where a course leads, in everyday words: "I want to become a nurse", "jobs in solar",
// "what can I do after the electrician course", "where does this course lead", "I am a cashier, how do I grow".
const CAREER = new RegExp('\\b(?:' + [
  'careers?', 'jobs?', 'profession', 'vocation', 'occupation', 'employment', 'promotion', 'roles', 'role (?:as|of)',
  'becom(?:e|es|ing)', '(?:want|wants|wanted|wish|wishes|hope|hopes|like|love|plan|plans|aim|aims|dream|dreams|going) to be', 'wanna be',
  'work(?:ing|s)? (?:as|in)', 'get into', 'go into', 'train(?:ing)? (?:as|to be)', 'qualify as', 'learn to be', 'study (?:to|for)',
  'how (?:do|can|could|should|would|to) (?:i |we |one |he |she |they |my [a-z]+ )?(?:grow|progress|move up|switch|get there|get ahead|get started|start)',
  'what next', 'next steps?', 'what (?:can|could|should) (?:i|we|he|she|they|my [a-z]+) do (?:after|with|next)',
  '(?:move|grow|progress|switch|change|rise) (?:from|up|into|to)',
  'where (?:does|do|will|can|would|could|might) .{1,160}? (?:lead|take (?:me|us|him|her|them|you))', 'leads? to', 'leading to',
  'after (?:the |this |my |a |an |doing |finishing |completing |i finish |i complete |i do )?(?:[a-z0-9]+ ){0,5}?(?:courses?|class|diploma|degree|training|certificate|school|college|graduation|10th|12th)',
  'courses? (?:for|in|on|about|to be|to become)',
].join('|') + ')\\b');
// With no document, a studio runs only when the request clearly asks for it. The Pathway Studio works from what the desk knows:
// it answers a request that names pathways or careers in so many words, a career question in everyday words when the pathway
// list is sure of its match, and a request that is nothing but a role ("welder"). The other studios need enough words to work on.
// An instruction in front of pasted text: "Summarise this: <text>", "Please draft a reply to this: <text>". The instruction
// says which studio is wanted, and the studio works on the text after it, not on the instruction.
const ASKED = /^(?:please |kindly )?(?:can you |could you |will you )?(?:please )?(?:make|create|write|draft|prepare|build|produce|generate|summari[sz]e|list|find|pull out|turn|give me)\b[^:\n]{0,80}:\s+/i;
const instruction = (message) => { const m = ASKED.exec(message); return m && message.length - m[0].length >= 40 ? m[0] : ''; };
const pasted = (message) => message.slice(instruction(message).length);
function pickForMessage(message, K) {
  const head = instruction(message);
  if (head) { // the instruction decides; the words of the pasted text do not outvote it ("Summarise this: ... send the quotation ...")
    let b = null; for (const x of scores(head)) if (x.s > 0 && (!b || x.s > b.s)) b = x;
    if (b) return b.id === 'pathway' || String(message).length >= 120 ? b.id : null;
  }
  const all = scores(message); let best = null; for (const x of all) if (x.s > 0 && (!best || x.s > best.s)) best = x;
  if (best && best.id === 'pathway' && best.s >= 2) return 'pathway';
  if (best && best.id !== 'pathway' && best.strong && String(message).length >= 120) return best.id;
  if (all.some((x) => x.strong && x.id !== 'pathway')) return null; // another studio was asked for by name ("a cover letter for a nurse job")
  const m = norm(String(message).slice(0, 400)).replace(/\s+/g, ' ').trim();
  if (!m || String(message).length > 300 || !K || !K.pathways) return null;
  const hit = matchPathway(K.pathways, message);
  if (hit && (hit.bare || (hit.sure && CAREER.test(m)))) return 'pathway';
  if (!CAREER.test(m) || !K.pathways.atlas) return null;
  return matchAtlas(K.pathways.atlas, message).strict ? 'pathway' : null; // a career question that names a role, a trade or a course of one of this site's own course pathways ("I want to become a coach")
}
// A studio asked for by name with nothing to work on yet ("summarise this for me", "write a letter"): which one?
function namedStudio(message) {
  let best = null; for (const x of scores(message)) if (x.strong && x.id !== 'pathway' && (!best || x.s > best.s)) best = x;
  return best ? STUDIOS.find((s) => s.id === best.id) || null : null;
}

// ---------- one request, one answer ----------
export const LIMITS = { files: 5, message: 4000 };
const HELLO = 'Hello, I am the Ajan SNS desk. Ask me anything, speak to me, or send a document, and tell me what you would like made from it.';
const clean = (v, max) => (v === null || v === undefined ? '' : String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max));
const GREETING = /^(?:hello|hi|hey|namaste|namaskar|namaskara|vanakkam|salaam|salam|good (?:morning|afternoon|evening|day))(?: [\p{L}\p{M}]{1,20}){0,3}$/u;
const ASKS_WHAT = /^help$|what (?:can|do) you (?:read|make|do)|which (?:files?|formats?|documents?)|what (?:files?|formats?|kinds? of (?:files?|documents?))|what are the studios|list (?:the )?studios/;
const ASKS_WHO = /^(?:who|what) are you$|^what is (?:this|this desk|ajan sns|the ajan sns desk)$|^(?:tell me )?about (?:you|yourself|this desk|ajan sns)$|^what is your (?:role|job|name|purpose|work)$|^what do you do$/;
const THANKS = /^(?:(?:ok|okay|great|good|nice|cool|perfect) )?(?:thanks?|thank you|thankyou|thx)(?: (?:you|so much|very much|a lot|all|again))*$|^(?:good|great|nice) (?:job|work)$|^well done$/;
const DONE = /^(?:ok|okay|got it|understood|fine|all right|alright|bye|goodbye|good bye|see you|no thanks?|no thank you|that is all|that s all)$/;
const WELCOME = 'You are welcome. Ask me anything else, or send a document and tell me what to make from it.', LATER = 'All right. I am here when you need me: ask a question, or send a document.';
const CONTACT = '/contact.html';
const MAKE = /^(?:please |kindly )?(?:can you |could you |will you |i need you to |i want you to |help me (?:to )?|give me )?(?:please )?(?:make|create|write|draft|prepare|build|produce|generate|summari[sz]e|do)\b/; // "make a checklist" asks for work, not for pages about checklists
const abilities = () => `I can read: ${READS.join('; ')}.\n\nFrom what you send or say, a studio can make:\n${STUDIOS.map((s) => `• ${s.name}: ${s.blurb}`).join('\n')}\n\nYou can also ask about any page in our library.`;

// input: { message, sector, studio, files: [{ name, bytes | base64 | text }] }. K: what the desk knows (see _ajan_know.mjs).
export function answer(input, K, opts = {}) {
  const know = K || knowledge(), budget = opts.budget || makeBudget({ ms: opts.ms ?? 2500, pace: opts.pace, pacer: opts.pacer });
  const message = clean(input && input.message, LIMITS.message), sector = clean(input && input.sector, 60), wanted = clean(input && input.studio, 20);
  const sent = input && Array.isArray(input.files) ? input.files : [];
  const rest = typeof budget.pace === 'function' ? budget.pace : () => {}; // between the steps a worker on a small host rests (see makePacer); elsewhere this does nothing
  const docs = sent.slice(0, LIMITS.files).map((f) => { const d = readDocument(f || {}, budget); rest(); return d; });
  const notes = docs.filter((d) => d.note).map((d) => (docs.length > 1 ? `${d.name}: ${d.note}` : d.note));
  if (sent.length > LIMITS.files) notes.push(`Only the first ${LIMITS.files} files were read. Send the others in your next message.`);
  const docText = docs.map((d) => d.text).filter(Boolean).join('\n\n');
  const read = docs.map((d) => ({ name: d.name, kind: d.kind, pages: d.pages || undefined, cut: d.cut || undefined, text: d.text ? d.text.length : 0 }));
  const out = { reply: '', desk: 'Member Help Desk', agent: 'Front Door', also: null, studio: null, output: null, sources: [], links: [], notes, read, engine: 'ajan-rules' };
  const unread = docs.length && !docText ? `I could not read ${docs.length === 1 ? 'the file you sent' : 'the files you sent'}. ${notes.join(' ')}` : '';
  if (!message && !docText) { out.reply = unread || HELLO; return out; }

  const r = route(message + ' ' + docText.slice(0, 600), sector);
  out.desk = r.deskName; out.agent = r.agent; out.also = r.also;
  const withTables = docs.filter((d) => d.tables && d.tables.length), tables = [];
  for (const d of withTables) for (const t of d.tables) tables.push(withTables.length > 1 ? { ...t, name: t.name ? `${d.name} / ${t.name}` : d.name } : t);
  const lower = norm(message).replace(/\s+/g, ' ').trim();
  let studioId = STUDIOS.some((s) => s.id === wanted) ? wanted : null;
  const readable = docs.filter((d) => d.text), sheets = readable.length > 0 && readable.every((d) => /workbook|spreadsheet|table/i.test(d.kind)); // a sheet by itself goes to the Data Studio
  const talk = docText ? '' : GREETING.test(lower) ? HELLO : ASKS_WHO.test(lower) ? `I am the Ajan SNS desk. ${abilities()}` : ASKS_WHAT.test(lower) ? abilities() : THANKS.test(lower) ? WELCOME : DONE.test(lower) ? LATER : ''; // a greeting, a thank-you, "what can you do"
  if (!studioId) studioId = docText ? pickStudio(message, sheets || mostlyRows(docText)) : talk ? null : pickForMessage(message, know);
  const made = studioId ? runStudio(studioId, docText || (studioId === 'pathway' ? message : pasted(message)), { tables, message, K: know, hasDoc: !!docText }) : null;
  rest();
  // beside a pathway answer the library is searched for the subject alone: "IT jobs" is not about job cards
  const subject = made && studioId === 'pathway' && !docText ? message.replace(/\b(?:jobs?|careers?|roles?|professions?|vocations?|occupations?|employment|becom(?:e|es|ing)|work(?:ing|s)?)\b/gi, ' ') : message || docText.slice(0, 200);
  const fit = {}, hits = talk && !made ? [] : searchIndex(know.index, subject, 5, rest, fit);
  const found = fit.show ? hits : []; // pages that are about something else are not shown (see searchIndex)
  if (made && studioId === 'pathway' && !docText && r.desk !== 'career') { // a career question is the Career Desk's, whatever words it was asked in
    const career = DESKS.find((d) => d.id === 'career'); out.also = r.matched > 0 ? r.deskName : r.also; out.desk = career.name; out.agent = career.agents[0];
  }
  const who = `${out.agent} (${out.desk})`;
  if (made) { out.studio = made.studio; out.output = made.output; out.links = made.links; out.reply = `${who} used the ${made.studio}:\n\n${made.output}`; }
  else if (talk) out.reply = talk;
  else if (!docText && namedStudio(message) && (!found.length || MAKE.test(lower))) out.reply = `${who} can do that with the ${namedStudio(message).name}. Send the document it should be made from, or type the text here (a few lines are enough).`;
  else if (found.length) out.reply = `${who} can help with this. These pages in our library are the closest to your question:\n` + found.map((x, i) => `${i + 1}. ${x.title}${x.about ? ' - ' + x.about : ''}`).join('\n') + '\n\nSend a document, or tell me what to make from it, and a studio will do the work.';
  else {
    out.reply = `${who} searched our library and did not find a page that answers this yet. Tell me a little more, or send a document and choose what you want made from it.`; // nothing here may sound as if a desk now holds the request and will come back to the visitor
    if (hasPage(know.index, CONTACT)) { out.reply += ' If it helps, the contact page is linked below.'; out.links = [{ title: 'Contact House for Learning', url: CONTACT }]; }
  }
  if (unread) out.reply = `${unread}\n\n${out.reply}`;
  out.sources = found;
  if (opts.wantDoc) out.document = docText.slice(0, 20000);
  return out;
}
