// Ajan SNS: one front door for every kind of document. The kind is decided by what is inside the file, not by its name.
// Our own readers do all the work; nothing is sent to any outside service and nothing is kept after the answer is given.
import { DocError, makeBudget, tidy, htmlToText, xmlWalk, xmlTextOf, collector } from './_ajan_scan.mjs';
import { pdfText } from './_ajan_pdf.mjs';
import { zipDocument, rtfText } from './_ajan_office.mjs';
import { oleDocument } from './_ajan_legacy.mjs';
import { tableStats, sniffDelimiter, csvRows } from './_ajan_table.mjs';

// What a visitor is told when a file cannot be read in full. Plain words, and each one says what to do next.
export const NOTES = {
  locked: 'This file is locked with a password, so it cannot be read here. Send a copy without the password, or paste the text.',
  'too-large': 'This file is too large to read here in one go. Send a smaller part of it, or paste the text you need.',
  'too-slow': 'This file took too long to read. Send a smaller part of it, or save it again as a PDF or text file and send that.',
  bad: 'This file could not be opened. It may be damaged, or it may not be the kind of file its name says.',
  cut: 'This file is long, so only the first part was read.',
  empty: 'No text was found in this file.',
  picture: 'This is a picture. The desk reads the text of documents and does not read pictures yet. Send the document itself, or type the text.',
  media: 'This is a sound or video file. The desk reads documents and does not listen to recordings yet. Send the notes or the transcript.',
  archive: 'This is a folder of files packed into one. Send the documents themselves, one by one.',
  xlsb: 'This is an Excel binary workbook (.xlsb), which is not read yet. In Excel, use Save As and choose Excel Workbook (.xlsx), then send that.',
  unknown: 'This kind of file is not read yet. Send it as PDF, Word, Excel, PowerPoint, text, CSV or a web page.',
  full: 'The limit for one request was reached before this file. Send it on its own.',
};

const has = (b, sig, at = 0) => { if (at + sig.length > b.length) return false; for (let i = 0; i < sig.length; i++) if (b[at + i] !== sig[i]) return false; return true; };
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
const SIG = { pdf: ascii('%PDF-'), zip: [0x50, 0x4b, 0x03, 0x04], zipEmpty: [0x50, 0x4b, 0x05, 0x06], ole: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], rtf: ascii('{\\rtf') };
function pictureOrMedia(b) {
  if (has(b, [0x89, 0x50, 0x4e, 0x47]) || has(b, [0xff, 0xd8, 0xff]) || has(b, ascii('GIF8')) || has(b, ascii('BM')) && b.length > 26 && b.readUInt32LE(2) === b.length || has(b, [0x49, 0x49, 0x2a, 0x00]) || has(b, [0x4d, 0x4d, 0x00, 0x2a]) || (has(b, ascii('RIFF')) && has(b, ascii('WEBP'), 8))) return 'picture';
  if (has(b, ascii('ID3')) || has(b, ascii('OggS')) || has(b, ascii('fLaC')) || (has(b, ascii('RIFF')) && (has(b, ascii('WAVE'), 8) || has(b, ascii('AVI '), 8))) || has(b, ascii('ftyp'), 4) || has(b, [0x1a, 0x45, 0xdf, 0xa3]) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && b.length > 4096)) return 'media';
  if (has(b, [0x1f, 0x8b]) || has(b, ascii('Rar!')) || has(b, [0x37, 0x7a, 0xbc, 0xaf]) || has(b, ascii('ustar'), 257)) return 'archive';
  return '';
}

// Bytes to text. A mark at the start says how the letters are stored; without one the file is read as UTF-8, and as the
// Western European Windows set when it is not valid UTF-8 (older files from Word and Excel).
const isWide = (buf) => { // text stored two bytes a letter, with no mark at the start: every second byte is zero
  let odd = 0, even = 0; const look = Math.min(buf.length, 2000);
  for (let i = 0; i < look; i++) if (buf[i] === 0) { if (i & 1) odd++; else even++; }
  return look > 40 && odd > look * 0.3 && even < look * 0.05;
};
export function decodeText(buf, maxChars) {
  const lim = Math.min(buf.length, maxChars * 4 + 16);
  if (has(buf, [0xef, 0xbb, 0xbf])) return buf.toString('utf8', 3, lim);
  if (has(buf, [0xff, 0xfe])) return buf.toString('utf16le', 2, lim - ((lim - 2) % 2));
  if (has(buf, [0xfe, 0xff])) { const c = Buffer.from(buf.subarray(2, lim - ((lim - 2) % 2))); c.swap16(); return c.toString('utf16le'); }
  if (isWide(buf)) return buf.toString('utf16le', 0, lim - (lim % 2));
  let end = lim; if (end < buf.length) while (end > 0 && (buf[end] & 0xc0) === 0x80) end--; // do not cut a letter in two
  const part = buf.subarray(0, end);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(part); } catch { return new TextDecoder('windows-1252').decode(part); }
}
function looksBinary(buf) {
  const n = Math.min(buf.length, 4096); let odd = 0;
  for (let i = 0; i < n; i++) { const c = buf[i]; if (c === 0 || (c < 9) || (c > 13 && c < 32 && c !== 27)) odd++; }
  return n > 0 && odd / n > 0.02;
}
function xmlPlain(buf, cap, budget) { // any XML that is not a web page: the text of each element on its own line
  const out = collector(cap);
  xmlWalk(buf, { text(a, b, raw) { if (out.full) return false; const t = xmlTextOf(buf, a, b, raw).trim(); if (t) out.push(t + '\n'); return undefined; } }, budget);
  return tidy(out.text());
}

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/, CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g;
const extOf = (name) => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(name); return m ? m[1].toLowerCase() : ''; };
const cleanName = (n) => String(n || 'document').slice(0, 400).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 120) || 'document';

// file: { name, bytes?: Buffer, base64?: string, text?: string }  ->  { name, kind, text, note?, tables?, cut? }
export function readDocument(file, budget = makeBudget()) {
  if (!file || typeof file !== 'object') file = {};
  const name = cleanName(file.name), ext = extOf(name);
  // whatever reader made the text: letters that do nothing but confuse a screen (left over from a damaged file) are taken out
  const done = (kind, text, extra = {}) => { if (CONTROL.test(text)) text = text.replace(CONTROLS, '').trim(); budget.textLeft -= text.length; return { name, kind, text, ...extra }; };
  try {
    const cap = Math.min(budget.perDoc, budget.textLeft);
    if (cap <= 0 || (cap < 500 && cap < budget.perDoc)) return { name, kind: ext || 'file', text: '', note: NOTES.full }; // a few letters left over are not worth a reading
    let buf = file.bytes ? (Buffer.isBuffer(file.bytes) ? file.bytes : Buffer.from(file.bytes.buffer, file.bytes.byteOffset, file.bytes.byteLength)) : null;
    if (!buf && typeof file.base64 === 'string') buf = Buffer.from(file.base64, 'base64');
    if (!buf && typeof file.text === 'string') buf = Buffer.from(file.text.slice(0, cap * 2 + 16), 'utf8');
    if (!buf || !buf.length) return { name, kind: ext || 'file', text: '', note: NOTES.empty };
    budget.check();
    let r = null;
    const pdfAt = buf.subarray(0, 1024).indexOf('%PDF-');
    if (pdfAt >= 0) { const p = pdfText(pdfAt ? buf.subarray(pdfAt) : buf, budget, cap); return done('PDF document', p.text, { note: p.note || undefined, pages: p.pages, cut: p.read < p.pages }); }
    if (has(buf, SIG.zip) || has(buf, SIG.zipEmpty)) { r = zipDocument(buf, budget, cap); if (!r) return { name, kind: 'zip', text: '', note: NOTES.archive }; }
    else if (has(buf, SIG.ole)) { r = oleDocument(buf, budget, cap); if (!r) return { name, kind: ext || 'file', text: '', note: NOTES.unknown }; }
    else if (has(buf, SIG.rtf)) r = rtfText(buf, budget, cap);
    if (r) return done(r.kind, r.text, { note: !r.text ? NOTES.empty : r.cut ? NOTES.cut : undefined, tables: r.tables && r.tables.length ? r.tables.slice(0, 40) : undefined, cut: !!r.cut });
    const other = pictureOrMedia(buf); if (other) return { name, kind: other, text: '', note: NOTES[other] };
    if (looksBinary(buf) && !has(buf, [0xff, 0xfe]) && !has(buf, [0xfe, 0xff]) && !isWide(buf)) return { name, kind: ext || 'file', text: '', note: NOTES.unknown };
    // ---- text of some kind
    const lead = buf.toString('latin1', 0, Math.min(buf.length, 600)).replace(/^\uFEFF|^ï»¿/, '').trimStart().toLowerCase();
    const isHtml = ext === 'html' || ext === 'htm' || ext === 'xhtml' || lead.startsWith('<!doctype html') || lead.startsWith('<html') || (lead.startsWith('<?xml') && lead.includes('<html'));
    if (isHtml) { const full = decodeText(buf, cap * 12), text = htmlToText(full, cap); return done('Web page', text, { note: !text ? NOTES.empty : text.length >= cap - 1 ? NOTES.cut : undefined, cut: text.length >= cap - 1 }); }
    if (ext === 'xml' || ext === 'svg' || lead.startsWith('<?xml')) { const text = xmlPlain(buf.subarray(0, Math.min(buf.length, budget.room() || 1)), cap, budget); return done('XML file', text, { note: !text ? NOTES.empty : undefined }); }
    const whole = ext === 'csv' || ext === 'tsv' || ext === 'tab';
    const full = decodeText(buf, whole ? Math.max(cap, 12_000_000) : cap + 1);
    if (whole || ext === 'txt' || ext === '') { // a table kept as text: its facts cover every row, the text shown is the first part
      const delim = ext === 'tsv' || ext === 'tab' ? '\t' : sniffDelimiter(full);
      if (delim && (whole || delim === '\t')) {
        const stats = tableStats(''), out = collector(cap); let late = false;
        const flat = (c) => (c.indexOf('\n') >= 0 || c.indexOf('\t') >= 0 || c.indexOf('\r') >= 0 ? c.replace(/[\t\r\n]+/g, ' ') : c);
        try { csvRows(full, delim, (row) => { stats.add(row); if (!out.full) out.push(row.map(flat).join('\t') + '\n'); }, budget); } catch (e) { if (!(e instanceof DocError) || e.code !== 'too-slow') throw e; late = true; }
        const facts = stats.result(), text = tidy(out.text());
        if (facts.rows > 0 && facts.cols.length > 1) return done(whole ? 'CSV table' : 'Text table', text, { tables: [facts], note: late ? 'This table is very long, so only the first part was read.' : out.full ? 'This table is long: every row was counted, and the first part is shown.' : undefined, cut: late || out.full });
        if (late) throw new DocError('too-slow');
      }
    }
    const text = tidy(full.slice(0, cap).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' '));
    const kind = ext === 'json' ? 'JSON file' : ext === 'md' || ext === 'markdown' ? 'Markdown text' : ext === 'csv' || ext === 'tsv' ? 'CSV table' : 'Text file';
    return done(kind, text, { note: !text ? NOTES.empty : full.length > cap ? NOTES.cut : undefined, cut: full.length > cap });
  } catch (e) {
    const code = e instanceof DocError ? e.code : e && e.code === 'ERR_BUFFER_TOO_LARGE' ? 'too-large' : 'bad';
    if (!(e instanceof DocError) && process.env.AJAN_DEBUG) console.error('[ajan] reader fault on', name, e);
    return { name, kind: ext || 'file', text: '', note: NOTES[code] || NOTES.bad, error: code };
  }
}

// The kinds of file the desk reads today, for the page and for the "what can you read" answer.
export const READS = ['PDF', 'Word (.docx, .doc)', 'Excel (.xlsx, .xls)', 'PowerPoint (.pptx, .ppt)', 'OpenDocument (.odt, .ods, .odp)', 'Rich Text (.rtf)', 'EPUB books', 'saved Outlook messages (.msg)', 'web pages (.html)', 'CSV and text tables', 'plain text, Markdown, JSON and XML'];
