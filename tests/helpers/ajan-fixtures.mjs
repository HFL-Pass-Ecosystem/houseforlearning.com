// Small makers of test files for the Ajan SNS readers: every file a test needs is built here, in memory, from plain words.
// Nothing is read from disk and no real document is kept in the repository. Each maker can also be told to lie about its
// own sizes, which is how the tests check that a file made to be huge or endless is stopped.
import zlib from 'node:zlib';

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export const crc32 = (b) => { let r = 0xffffffff; for (let i = 0; i < b.length; i++) r = CRC[(r ^ b[i]) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
const bytes = (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v ?? ''));
export const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- zip (the wrapper of the newer Office files, OpenDocument and EPUB) ----------
// entries: [{ name, data, store?, raw? (bytes already packed), size? (the unpacked size it claims), sameAs? (index of an
// earlier entry whose packed bytes it points at) }]; o.count = the number of entries the file claims to hold
export function zip(entries, o = {}) {
  const parts = [], dir = [], at = []; let off = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name), data = bytes(e.data), method = e.store ? 0 : 8;
    const packed = e.raw || (method ? zlib.deflateRawSync(data) : data), size = e.size ?? data.length, sum = e.raw ? 0 : crc32(data);
    let where = off;
    if (e.sameAs === undefined) {
      const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(method, 8); h.writeUInt32LE(sum, 14); h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(size >>> 0, 22); h.writeUInt16LE(name.length, 26);
      parts.push(h, name, packed); off += 30 + name.length + packed.length;
    } else where = at[e.sameAs];
    at.push(where);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(method, 10); c.writeUInt32LE(sum, 16); c.writeUInt32LE((e.packedSize ?? packed.length) >>> 0, 20); c.writeUInt32LE(size >>> 0, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(where, 42);
    dir.push(c, name);
  }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(o.count ?? entries.length, 8); end.writeUInt16LE(o.count ?? entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(o.dirAt ?? off, 16);
  return Buffer.concat([...parts, cd, end]);
}
const TYPES = (list) => `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${list.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join('')}</Types>`;
const RELS = (list) => `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join('')}</Relationships>`;
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

// A Word file. blocks: a string is a paragraph; { heading } a heading; { table: [[cell, ...], ...] } a table.
export const wordBody = (blocks) => blocks.map((b) => {
  if (typeof b === 'string') return `<w:p><w:r><w:t xml:space="preserve">${xml(b)}</w:t></w:r></w:p>`;
  if (b.heading) return `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${xml(b.heading)}</w:t></w:r></w:p>`;
  return `<w:tbl>${b.table.map((r) => `<w:tr>${r.map((c) => `<w:tc><w:p><w:r><w:t>${xml(c)}</w:t></w:r></w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
}).join('');
export function docx(blocks, o = {}) {
  const body = o.body ?? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${wordBody(blocks)}<w:sectPr/></w:body></w:document>`;
  return zip([
    { name: '[Content_Types].xml', data: TYPES([['/word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml']]) },
    { name: '_rels/.rels', data: RELS([['rId1', 'officeDocument', 'word/document.xml']]) },
    { name: 'word/document.xml', data: body }, ...(o.more || []),
  ], o);
}
const colName = (i) => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
// An Excel file. sheets: [{ name, rows: [[cell, ...], ...] }]; a number is stored as a number, anything else as shared text.
export function xlsx(sheets, o = {}) {
  const shared = [], idx = new Map(), sst = (t) => { if (!idx.has(t)) { idx.set(t, shared.length); shared.push(t); } return idx.get(t); };
  const sheetXml = (rows) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => (v === '' || v === null || v === undefined ? '' : typeof v === 'number' ? `<c r="${colName(ci)}${ri + 1}"><v>${v}</v></c>` : `<c r="${colName(ci)}${ri + 1}" t="s"><v>${sst(String(v))}</v></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const files = sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s.rows) }));
  return zip([
    { name: '[Content_Types].xml', data: TYPES([['/xl/workbook.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'], ...sheets.map((s, i) => [`/xl/worksheets/sheet${i + 1}.xml`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml']), ['/xl/sharedStrings.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml']]) },
    { name: '_rels/.rels', data: RELS([['rId1', 'officeDocument', 'xl/workbook.xml']]) },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: RELS([...sheets.map((s, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), ['rIdS', 'sharedStrings', 'sharedStrings.xml']]) },
    ...files,
    { name: 'xl/sharedStrings.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${shared.length}" uniqueCount="${shared.length}">${shared.map((t) => `<si><t xml:space="preserve">${xml(t)}</t></si>`).join('')}</sst>` },
    ...(o.more || []),
  ], o);
}
// A PowerPoint file. slides: [{ title, lines: [..], notes? }]
export function pptx(slides, o = {}) {
  const P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const shape = (type, lines) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="x"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/>${lines.map((l) => `<a:p><a:r><a:t>${xml(l)}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;
  const files = [];
  slides.forEach((s, i) => {
    files.push({ name: `ppt/slides/slide${i + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld ${P}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shape('title', [s.title])}${shape('body', s.lines || [])}</p:spTree></p:cSld></p:sld>` });
    files.push({ name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: RELS(s.notes ? [['rId1', 'notesSlide', `../notesSlides/notesSlide${i + 1}.xml`]] : []) });
    if (s.notes) files.push({ name: `ppt/notesSlides/notesSlide${i + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:notes ${P}><p:cSld><p:spTree>${shape('body', [s.notes])}</p:spTree></p:cSld></p:notes>` });
  });
  return zip([
    { name: '[Content_Types].xml', data: TYPES([['/ppt/presentation.xml', 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'], ...slides.map((s, i) => [`/ppt/slides/slide${i + 1}.xml`, 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml'])]) },
    { name: '_rels/.rels', data: RELS([['rId1', 'officeDocument', 'ppt/presentation.xml']]) },
    { name: 'ppt/presentation.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${P}><p:sldIdLst>${slides.map((s, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst></p:presentation>` },
    { name: 'ppt/_rels/presentation.xml.rels', data: RELS(slides.map((s, i) => [`rId${i + 1}`, 'slide', `slides/slide${i + 1}.xml`])) },
    ...files, ...(o.more || []),
  ], o);
}
// OpenDocument: kind 'text' (paragraphs and tables as for docx) or 'spreadsheet' ([{ name, rows }])
export function odf(kind, content) {
  const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"';
  const cell = (v) => (typeof v === 'number' ? `<table:table-cell office:value-type="float" office:value="${v}"><text:p>${v}</text:p></table:table-cell>` : `<table:table-cell office:value-type="string"><text:p>${xml(v)}</text:p></table:table-cell>`);
  const table = (name, rows) => `<table:table table:name="${xml(name)}">${rows.map((r) => `<table:table-row>${r.map(cell).join('')}</table:table-row>`).join('')}</table:table>`;
  const inner = kind === 'spreadsheet' ? content.map((s) => table(s.name, s.rows)).join('')
    : content.map((b) => (typeof b === 'string' ? `<text:p>${xml(b)}</text:p>` : b.heading ? `<text:h text:outline-level="1">${xml(b.heading)}</text:h>` : table('T', b.table))).join('');
  return zip([
    { name: 'mimetype', data: `application/vnd.oasis.opendocument.${kind}`, store: true },
    { name: 'content.xml', data: `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${NS}><office:body><office:${kind}>${inner}</office:${kind}></office:body></office:document-content>` },
  ]);
}
export function epub(chapters) { // chapters: [{ title, html }]
  return zip([
    { name: 'mimetype', data: 'application/epub+zip', store: true },
    { name: 'META-INF/container.xml', data: '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
    { name: 'OEBPS/book.opf', data: `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Test book</dc:title></metadata><manifest>${chapters.map((c, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${chapters.map((c, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>` },
    ...chapters.map((c, i) => ({ name: `OEBPS/c${i}.xhtml`, data: `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${xml(c.title)}</title></head><body><h1>${xml(c.title)}</h1>${c.html}</body></html>` })),
  ]);
}

// ---------- the compound file (the wrapper of the older Office files) ----------
// streams: [{ name, data }]. o.loop: every chain of sectors runs in a circle; o.claim: { name: size } a stream claims that size.
export function cfb(streams, o = {}) {
  const SS = 512, END = 0xfffffffe, FREE = 0xffffffff, list = streams.map((s) => ({ name: s.name, data: bytes(s.data) }))
    .sort((a, b) => a.name.length - b.name.length || (a.name.toUpperCase() < b.name.toUpperCase() ? -1 : 1));
  const pad = (b, to) => (b.length % to ? Buffer.concat([b, Buffer.alloc(to - (b.length % to))]) : b);
  const small = list.filter((s) => s.data.length < 4096), large = list.filter((s) => s.data.length >= 4096);
  const miniFat = [], miniParts = [];
  for (const s of small) { const n = Math.ceil(s.data.length / 64); s.start = n ? miniFat.length : END; for (let i = 0; i < n; i++) miniFat.push(i === n - 1 ? END : miniFat.length + 1); miniParts.push(pad(s.data, 64)); }
  const mini = pad(Buffer.concat(miniParts), SS), secs = (n) => Math.ceil(n / SS);
  const dirSecs = secs((list.length + 1) * 128), miniFatSecs = secs(miniFat.length * 4), body = dirSecs + miniFatSecs + secs(mini.length) + large.reduce((n, s) => n + secs(s.data.length), 0);
  let fatSecs = 1, moreSecs = 0; // the first 109 sectors of the table are listed in the header; a larger file lists the rest in sectors of their own
  for (;;) { moreSecs = fatSecs > 109 ? Math.ceil((fatSecs - 109) / 127) : 0; if (fatSecs * (SS / 4) >= fatSecs + moreSecs + body) break; fatSecs++; }
  const fat = [...new Array(fatSecs).fill(0xfffffffd), ...new Array(moreSecs).fill(0xfffffffc)], out = []; let next = fatSecs + moreSecs;
  const place = (buf) => { const n = secs(buf.length), first = n ? next : END; for (let i = 0; i < n; i++) fat.push(o.loop ? first : i === n - 1 ? END : next + i + 1); next += n; out.push(pad(buf, SS)); return first; };
  const dirAt = next; for (let i = 0; i < dirSecs; i++) fat.push(i === dirSecs - 1 ? (o.loop ? dirAt : END) : next + i + 1); next += dirSecs; // its place is kept; the bytes are written below
  const miniFatBuf = Buffer.alloc(miniFat.length * 4); miniFat.forEach((v, i) => miniFatBuf.writeUInt32LE(o.loop && v === END ? 0 : v, i * 4));
  const miniFatAt = place(miniFatBuf), miniAt = place(mini);
  for (const s of large) s.start = place(s.data);
  const dir = Buffer.alloc(dirSecs * SS);
  const entry = (i, name, type, start, size, child, right) => {
    const at = i * 128; dir.write(name, at, 'utf16le'); dir.writeUInt16LE(2 * name.length + 2, at + 64); dir[at + 66] = type; dir[at + 67] = 1;
    dir.writeUInt32LE(FREE, at + 68); dir.writeUInt32LE(right, at + 72); dir.writeUInt32LE(child, at + 76); dir.writeUInt32LE(start >>> 0, at + 116); dir.writeUInt32LE(size >>> 0, at + 120);
  };
  entry(0, 'Root Entry', 5, miniAt, mini.length, list.length ? 1 : FREE, FREE);
  list.forEach((s, i) => entry(i + 1, s.name, 2, s.start, (o.claim && o.claim[s.name]) ?? s.data.length, FREE, o.loop ? 1 : i + 1 < list.length ? i + 2 : FREE));
  for (let i = list.length + 1; i < dirSecs * 4; i++) { dir.writeUInt32LE(FREE, i * 128 + 68); dir.writeUInt32LE(FREE, i * 128 + 72); dir.writeUInt32LE(FREE, i * 128 + 76); }
  const head = Buffer.alloc(SS, 0); Buffer.from('d0cf11e0a1b11ae1', 'hex').copy(head, 0);
  head.writeUInt16LE(0x3e, 24); head.writeUInt16LE(3, 26); head.writeUInt16LE(0xfffe, 28); head.writeUInt16LE(9, 30); head.writeUInt16LE(6, 32);
  head.writeUInt32LE(fatSecs, 44); head.writeUInt32LE(dirAt, 48); head.writeUInt32LE(o.cutoff ?? 4096, 56); head.writeUInt32LE(miniFat.length ? miniFatAt : END, 60); head.writeUInt32LE(miniFatSecs, 64); head.writeUInt32LE(moreSecs ? fatSecs : END, 68); head.writeUInt32LE(moreSecs, 72);
  for (let i = 0; i < 109; i++) head.writeUInt32LE(i < fatSecs ? i : FREE, 76 + 4 * i);
  while (fat.length < fatSecs * (SS / 4)) fat.push(FREE);
  const fatBuf = Buffer.alloc(fat.length * 4); fat.forEach((v, i) => fatBuf.writeUInt32LE(v >>> 0, i * 4));
  const more = Buffer.alloc(moreSecs * SS, 0xff);
  for (let i = 109; i < fatSecs; i++) more.writeUInt32LE(i, Math.floor((i - 109) / 127) * SS + ((i - 109) % 127) * 4);
  for (let k = 0; k < moreSecs; k++) more.writeUInt32LE(k === moreSecs - 1 ? END : fatSecs + k + 1, k * SS + SS - 4);
  return Buffer.concat([head, fatBuf, more, dir, ...out]); // after the table: the directory first, then the rest in the order they were placed
}
// An Excel 97 to 2003 file. sheets: [{ name, rows }]; numbers as numbers, { date: serial } as a date cell, the rest as text.
export function xls(sheets, o = {}) {
  const rec = (id, data) => { const d = bytes(data), h = Buffer.alloc(4); h.writeUInt16LE(id, 0); h.writeUInt16LE(d.length, 2); return Buffer.concat([h, d]); };
  const u16 = (...v) => { const b = Buffer.alloc(2 * v.length); v.forEach((x, i) => b.writeUInt16LE(x, 2 * i)); return b; };
  const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0, 0); return b; };
  const f64 = (v) => { const b = Buffer.alloc(8); b.writeDoubleLE(v, 0); return b; };
  const bof = (type) => rec(0x0809, Buffer.concat([u16(0x0600, type, 0x0dbb, 0x07cc), u32(0), u32(6)]));
  const shared = [], idx = new Map(), sst = (t) => { if (!idx.has(t)) { idx.set(t, shared.length); shared.push(t); } return idx.get(t); };
  const sheetStreams = sheets.map((s) => Buffer.concat([bof(0x0010), ...s.rows.flatMap((r, ri) => r.map((v, ci) => {
    if (v === '' || v === null || v === undefined) return Buffer.alloc(0);
    if (typeof v === 'number') return rec(0x0203, Buffer.concat([u16(ri, ci, 0), f64(v)]));
    if (typeof v === 'object') return rec(0x0203, Buffer.concat([u16(ri, ci, 1), f64(v.date)]));
    return rec(0x00fd, Buffer.concat([u16(ri, ci, 0), u32(sst(String(v)))]));
  })), rec(0x000a, '')]));
  const xf = (format) => rec(0x00e0, Buffer.concat([u16(0, format), Buffer.alloc(16)]));
  const strings = Buffer.concat(shared.map((t) => { const wide = /[^\x00-\xff]/.test(t); return Buffer.concat([u16(t.length), Buffer.from([wide ? 1 : 0]), Buffer.from(t, wide ? 'utf16le' : 'latin1')]); }));
  const sstRec = rec(0x00fc, Buffer.concat([u32(shared.length), u32(shared.length), strings]));
  const head = [bof(0x0005), xf(0), xf(14)], bound = (name, at) => rec(0x0085, Buffer.concat([u32(at), Buffer.from([0, 0, name.length, 0]), Buffer.from(name, 'latin1')]));
  const fixed = Buffer.concat(head).length + sheets.reduce((n, s) => n + bound(s.name, 0).length, 0) + sstRec.length + 4;
  let at = fixed; const bounds = sheets.map((s, i) => { const b = bound(s.name, at); at += sheetStreams[i].length; return b; });
  return cfb([{ name: 'Workbook', data: Buffer.concat([...head, ...bounds, sstRec, rec(0x000a, ''), ...sheetStreams, ...(o.tail ? [o.tail] : [])]) }], o);
}
// A PowerPoint 97 to 2003 file. slides: [{ title, lines }]. o.boxes: each slide also has a part of its own, found through
// the list of parts at the end of the file (as real files have); o.samePlace: every slide points at the first slide's part.
export function ppt(slides, o = {}) {
  const rec = (ver, inst, type, data) => { const d = bytes(data), h = Buffer.alloc(8); h.writeUInt16LE((inst << 4) | ver, 0); h.writeUInt16LE(type, 2); h.writeUInt32LE(d.length, 4); return Buffer.concat([h, d]); };
  const u32s = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, i) => b.writeUInt32LE(x >>> 0, 4 * i)); return b; };
  const text = (kind, t) => Buffer.concat([rec(0, 0, 3999, u32s(kind)), /[^\x00-\xff]/.test(t) ? rec(0, 0, 4000, Buffer.from(t, 'utf16le')) : rec(0, 0, 4008, Buffer.from(t, 'latin1'))]);
  const words = (s) => Buffer.concat([text(0, s.title), ...(s.lines || []).map((l) => text(1, l))]);
  const outline = Buffer.concat(slides.map((s, i) => Buffer.concat([rec(0, 0, 1011, u32s(o.samePlace ? 2 : i + 2, 0, 2, 256 + i, 0)), o.boxes ? Buffer.alloc(0) : words(s)])));
  const doc = rec(15, 0, 1000, rec(15, 0, 4080, outline));
  if (!o.boxes) return cfb([{ name: 'PowerPoint Document', data: Buffer.concat([doc, ...(o.tail ? [o.tail] : [])]) }], o);
  const boxes = slides.map((s) => rec(15, 0, 1006, words(s))); let at = doc.length;
  const where = boxes.map((b) => { const x = at; at += b.length; return x; });
  const all = [0, ...where], groups = []; // part 1 is the document, parts 2 and up the slides; one group lists at most 4,000 parts
  for (let i = 0; i < all.length; i += 4000) { const g = all.slice(i, i + 4000); groups.push(u32s((g.length << 20) | (i + 1), ...g)); }
  const parts = rec(0, 0, 6002, Buffer.concat(groups)), editAt = at + parts.length;
  const edit = rec(0, 0, 4085, Buffer.concat([u32s(256, 0x03000dbc, 0, at, 1, 2 + boxes.length), Buffer.alloc(4)]));
  const user = Buffer.alloc(64); user.writeUInt16LE(4086, 2); user.writeUInt32LE(editAt, 16);
  return cfb([{ name: 'PowerPoint Document', data: Buffer.concat([doc, ...boxes, parts, edit]) }, { name: 'Current User', data: user }], o);
}
// A Word 97 to 2003 file holding plain paragraphs (and, with '\u0007' marks, table cells).
export function doc(text, o = {}) {
  const body = Buffer.from(String(text).replace(/\n/g, '\r'), 'latin1'), at = 2048, fib = Buffer.alloc(at);
  fib.writeUInt16LE(0xa5ec, 0); fib.writeUInt16LE(193, 2); fib.writeUInt16LE(0x0200 | (o.locked ? 0x0100 : 0), 10);
  fib.writeUInt32LE(at, 24); fib.writeUInt32LE(at + body.length, 28); fib.writeUInt32LE(o.chars ?? body.length, 76);
  const plc = Buffer.alloc(16); plc.writeUInt32LE(0, 0); plc.writeUInt32LE(o.chars ?? body.length, 4); plc.writeUInt32LE(((at * 2) | 0x40000000) >>> 0, 10);
  const clx = Buffer.concat([Buffer.from([2]), (() => { const b = Buffer.alloc(4); b.writeUInt32LE(plc.length, 0); return b; })(), plc]);
  fib.writeUInt32LE(0, 418); fib.writeUInt32LE(clx.length, 422);
  return cfb([{ name: 'WordDocument', data: Buffer.concat([fib, body, Buffer.alloc(Math.max(0, 4096 - at - body.length))]) }, { name: '1Table', data: clx }], o);
}

// ---------- PDF ----------
// pages: [[line, ...], ...]. o.pack: the page text is packed (and says so); o.silent: packed without saying so.
export function pdf(pages, o = {}) {
  const esc = (t) => String(t).replace(/[\\()]/g, (c) => '\\' + c), objs = [];
  const add = (body) => { objs.push(body); return objs.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), kids = [], pagesId = 2 + pages.length * 2; // 1 is the font, then two objects for each page
  for (const lines of pages) {
    let stream = Buffer.from(`BT /F1 12 Tf 72 760 Td 14 TL\n${lines.map((l) => `(${esc(l)}) Tj T*`).join('\n')}\nET`, 'latin1'), dict = '';
    if (o.pack || o.silent) { stream = zlib.deflateSync(stream); if (o.pack) dict = ' /Filter /FlateDecode'; }
    const c = add(Buffer.concat([Buffer.from(`<< /Length ${stream.length}${dict} >>\nstream\n`), stream, Buffer.from('\nendstream')]));
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${c} 0 R >>`));
  }
  add(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`);
  const root = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')], offs = []; let len = parts[0].length;
  objs.forEach((b, i) => { offs.push(len); const p = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), bytes(b), Buffer.from('\nendobj\n')]); parts.push(p); len += p.length; });
  parts.push(Buffer.from(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((x) => String(x).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root ${root} 0 R >>\nstartxref\n${len}\n%%EOF\n`));
  return Buffer.concat(parts);
}
export const rtf = (paragraphs) => Buffer.from(`{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0 Arial;}}\n${paragraphs.map((p) => String(p).replace(/[\\{}]/g, (c) => '\\' + c).replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0)}?`) + '\\par').join('\n')}\n}`, 'latin1');

// A request body as a browser's form sends it. fields: { name: value }; files: [{ name, data, type? }]
export function formBody(fields, files = [], boundary = '----ajanTestBoundary7MA4YWxkTrZu0gW') {
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  for (const f of files) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="${f.name}"\r\nContent-Type: ${f.type || 'application/octet-stream'}\r\n\r\n`), bytes(f.data), Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), type: `multipart/form-data; boundary=${boundary}` };
}
