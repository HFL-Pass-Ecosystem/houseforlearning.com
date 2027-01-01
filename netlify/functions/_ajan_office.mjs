// Ajan SNS: readers for Office files (Word .docx, Excel .xlsx, PowerPoint .pptx and their template and macro kinds),
// OpenDocument files (.odt .ods .odp) and Rich Text (.rtf). Our own code, no outside service: nothing is sent anywhere.
// Same rule as the scanners: time is in proportion to the size of the input, and one budget caps unpacked bytes, text and time.
import zlib from 'node:zlib';
import { DocError, collector, tidy, oneLine, xmlWalk, tagAttr, xmlTextOf, htmlToText } from './_ajan_scan.mjs';
import { tableStats } from './_ajan_table.mjs';

const u16 = (b, o) => (o >= 0 && o + 2 <= b.length ? b.readUInt16LE(o) : 0);
const u32 = (b, o) => (o >= 0 && o + 4 <= b.length ? b.readUInt32LE(o) : 0);
const u64 = (b, o) => (o >= 0 && o + 8 <= b.length ? Number(b.readBigUInt64LE(o)) : 0);
const local = (name) => { const i = name.indexOf(':'); return i < 0 ? name : name.slice(i + 1); };

// ---------- zip ----------
// The first part of a packed entry, at most "room" bytes. A part that is larger gives its beginning (cut = true): a short
// piece of the packed bytes is unpacked first to learn how well this part packs, then a piece sized to fill the room.
// The number of tries is fixed, so a file made to be huge costs little.
function inflatePrefix(data, room) {
  const opt = { maxOutputLength: room, finishFlush: zlib.constants.Z_SYNC_FLUSH };
  const tryIt = (bytes) => { try { return zlib.inflateRawSync(bytes, opt); } catch (e) { if (e && e.code === 'ERR_BUFFER_TOO_LARGE') return null; throw new DocError('bad'); } };
  const whole = tryIt(data); if (whole) return { out: whole, cut: false };
  let probe = null, took = 0;
  for (let take = Math.min(data.length >> 1, 262144), tries = 0; tries < 4 && take > 256 && !probe; tries++, take >>= 3) { probe = tryIt(data.subarray(0, take)); took = take; }
  if (!probe) return null; // even a tiny piece unpacks to more than the room: not a document part
  const ratio = Math.max(1, probe.length / took);
  for (const share of [0.9, 0.6]) {
    const take = Math.floor((room / ratio) * share); if (take <= took * 1.5 || take >= data.length) continue;
    const out = tryIt(data.subarray(0, take)); if (out) return { out, cut: true };
  }
  return { out: probe, cut: true };
}

const EOCD = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
export function openZip(buf, budget) {
  const n = buf.length; if (n < 22) throw new DocError('bad');
  const from = Math.max(0, n - 65557), rel = buf.subarray(from).lastIndexOf(EOCD); // the end record sits in the last 65,557 bytes
  if (rel < 0) throw new DocError('bad');
  const e = from + rel;
  let count = u16(buf, e + 10), cdOff = u32(buf, e + 16);
  if (count === 0xffff || cdOff === 0xffffffff) { // the long form of the end record
    const l = e - 20;
    if (u32(buf, l) === 0x07064b50) { const z = u64(buf, l + 8); if (u32(buf, z) === 0x06064b50) { count = u64(buf, z + 32); cdOff = u64(buf, z + 48); } }
  }
  if (!(cdOff < n)) throw new DocError('bad');
  const names = new Map(), lower = new Map(); let p = cdOff, locked = false;
  for (let i = 0; i < count && i < 5000 && p + 46 <= n; i++) {
    if (u32(buf, p) !== 0x02014b50) break;
    const flags = u16(buf, p + 8), method = u16(buf, p + 10), nl = u16(buf, p + 28), xl = u16(buf, p + 30), cl = u16(buf, p + 32);
    let csize = u32(buf, p + 20), usize = u32(buf, p + 24), off = u32(buf, p + 42);
    if (csize === 0xffffffff || usize === 0xffffffff || off === 0xffffffff) { // long sizes are kept in an extra field
      let x = p + 46 + nl; const xe = Math.min(n, x + xl);
      while (x + 4 <= xe) {
        const id = u16(buf, x), len = u16(buf, x + 2);
        if (id === 1) { let y = x + 4; if (usize === 0xffffffff) { usize = u64(buf, y); y += 8; } if (csize === 0xffffffff) { csize = u64(buf, y); y += 8; } if (off === 0xffffffff) off = u64(buf, y); break; }
        x += 4 + len;
      }
    }
    const name = buf.toString('utf8', p + 46, Math.min(n, p + 46 + Math.min(nl, 1024)));
    if (flags & 1) locked = true;
    if (!names.has(name)) { const en = { name, method, csize, off, flags }; names.set(name, en); const lo = name.toLowerCase(); if (!lower.has(lo)) lower.set(lo, en); }
    p += 46 + nl + xl + cl;
    budget.tick();
  }
  // the unpacked bytes of one part: { data, cut } or null when the part is not there or cannot be unpacked
  function read(name, want) {
    const en = typeof name === 'string' ? (names.get(name) || lower.get(name.toLowerCase())) : name; if (!en) return null;
    if (en.flags & 1) throw new DocError('locked');
    budget.check();
    const o = en.off; if (!(o + 30 <= n) || u32(buf, o) !== 0x04034b50) return null;
    const start = o + 30 + u16(buf, o + 26) + u16(buf, o + 28); if (!(start <= n)) return null;
    const raw = buf.subarray(start, Math.min(n, start + en.csize)), room = Math.min(budget.room(), want || Infinity);
    if (room <= 0) throw new DocError('too-large');
    let r;
    if (en.method === 0) r = raw.length > room ? { out: raw.subarray(0, room), cut: true } : { out: raw, cut: false };
    else if (en.method === 8) { r = inflatePrefix(raw, room); if (!r) throw new DocError('too-large'); }
    else return null;
    budget.spend(r.out.length);
    return { data: r.out, cut: r.cut };
  }
  return { names, lower, locked, read, has: (x) => names.has(x) || lower.has(x.toLowerCase()) };
}

// "rels" parts say which part an id points to. Paths are worked out from the folder of the part that owns them.
function resolvePath(dir, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (dir + target).split('/'), out = [];
  for (const x of parts.slice(0, 64)) { if (x === '..') out.pop(); else if (x !== '.' && x !== '') out.push(x); }
  return out.join('/');
}
function relsOf(zip, partPath, budget) {
  const slash = partPath.lastIndexOf('/'), dir = partPath.slice(0, slash + 1), file = partPath.slice(slash + 1);
  const r = zip.read(dir + '_rels/' + file + '.rels', 2_000_000), map = new Map(); if (!r) return map;
  xmlWalk(r.data, { tag(name, closing, sc, s, e) {
    if (closing || local(name) !== 'Relationship' || map.size >= 5000) return;
    const id = tagAttr(r.data, s, e, 'Id'), target = tagAttr(r.data, s, e, 'Target'); if (!id || !target) return;
    if (tagAttr(r.data, s, e, 'TargetMode') === 'External') return;
    map.set(id, { path: resolvePath(dir, target), type: tagAttr(r.data, s, e, 'Type') || '' });
  } }, budget);
  return map;
}

// ---------- charts ----------
// A chart as a small table: one row for each category and one column for each series, from the values saved with the chart.
function chartTable(d, budget) {
  const series = [], titles = []; let inTitle = 0, part = '', inV = false, inT = false, idx = 0, ser = null, cur = [];
  xmlWalk(d, {
    tag(name, closing, sc, s, e) {
      const l = local(name);
      if (l === 'ser') { if (closing) { if (ser && series.length < 60) series.push(ser); ser = null; part = ''; } else if (!sc) ser = { name: '', cats: [], vals: [] }; }
      else if (l === 'title' && !sc) { if (closing) { inTitle = Math.max(0, inTitle - 1); const t = oneLine(cur.join('')); cur = []; if (t && titles.length < 4) titles.push(t); } else inTitle++; }
      else if (ser && (l === 'tx' || l === 'cat' || l === 'val' || l === 'xVal' || l === 'yVal')) part = closing ? '' : l;
      else if (l === 'pt' && !closing) idx = Number(tagAttr(d, s, e, 'idx')) || 0;
      else if (l === 'v') inV = !closing && !sc;
      else if (l === 't') inT = !closing && !sc;
    },
    text(a, b) {
      if (inTitle && !ser) { if ((inT || inV) && cur.length < 40) cur.push(xmlTextOf(d, a, b)); return; }
      if (!inV || !ser || !part || idx > 2000) return;
      const t = oneLine(xmlTextOf(d, a, b)).slice(0, 200);
      if (part === 'tx') ser.name = ser.name || t; else if (part === 'cat' || part === 'xVal') ser.cats[idx] = t; else ser.vals[idx] = numberText(t, '', false);
    },
  }, budget);
  if (!series.length) return '';
  const cats = (series.find((x) => x.cats.length) || { cats: [] }).cats, n = Math.min(2000, Math.max(cats.length, ...series.map((x) => x.vals.length)));
  const rows = [['', ...series.map((x, i) => x.name || `Series ${i + 1}`)].join('\t')];
  for (let i = 0; i < n; i++) rows.push([cats[i] ?? String(i + 1), ...series.map((x) => x.vals[i] ?? '')].join('\t'));
  return `Chart${titles.length ? ': ' + titles.join(' / ') : ''}\n${rows.join('\n')}\n`;
}
function chartsOf(zip, partPath, budget, max = 20) { // the charts a part points to, as text
  const found = [];
  for (const rel of relsOf(zip, partPath, budget).values()) {
    if (found.length >= max || !rel.type.endsWith('/chart')) continue;
    const x = zip.read(rel.path, 4_000_000), t = x ? chartTable(x.data, budget) : ''; if (t) found.push(t);
  }
  return found;
}

// ---------- Word (.docx .docm .dotx) ----------
// Paragraphs become lines and table rows become lines with a tab between cells. Text that was deleted with change tracking,
// field codes and the older copy of a text box are left out.
function wordPart(d, out, budget) {
  let inT = false, tbl = 0, cellNo = 0, cellPara = 0, skip = 0, inTabs = false;
  xmlWalk(d, {
    tag(name, closing, sc, s, e) {
      if (out.full) return false;
      switch (local(name)) {
        case 't': inT = !closing && !sc; break;
        case 'tabs': inTabs = !closing && !sc; break;
        case 'tab': case 'ptab': if (!inTabs && !skip) out.push(tbl ? ' ' : '\t'); break;
        case 'br': case 'cr': if (!skip) out.push(tbl ? ' ' : '\n'); break;
        case 'noBreakHyphen': if (!skip) out.push('-'); break;
        case 'p':
          if (skip) break;
          if (closing || sc) { if (tbl) cellPara++; else out.push('\n'); } else if (tbl && cellPara > 0) out.push(' ');
          break;
        case 'pStyle': if (!tbl && !skip) { const v = tagAttr(d, s, e, 'w:val'); if (v && /^(heading|title)/i.test(v)) out.push('\n'); } break;
        case 'tbl': if (closing) { if (tbl > 0 && --tbl === 0) out.push('\n'); } else if (!sc && tbl++ === 0) out.push('\n'); break;
        case 'tr': if (tbl === 1) { if (closing) out.push('\n'); else cellNo = 0; } break;
        case 'tc': if (tbl === 1 && !closing && !sc) { if (cellNo++ > 0) out.push('\t'); cellPara = 0; } break;
        case 'Fallback': case 'moveFrom': case 'del': if (!sc) skip = Math.max(0, skip + (closing ? -1 : 1)); break;
        default:
      }
    },
    text(a, b) { if (inT && !skip && !out.full) out.push(xmlTextOf(d, a, b)); },
  }, budget);
}
function docx(zip, budget, cap) {
  const out = collector(cap); let cut = false;
  const main = zip.read('word/document.xml') || zip.read('word/document2.xml');
  if (!main) throw new DocError('bad');
  cut = main.cut; wordPart(main.data, out, budget);
  for (const extra of ['word/footnotes.xml', 'word/endnotes.xml']) {
    if (out.full || !zip.has(extra)) continue;
    const r = zip.read(extra, 2_000_000); if (!r) continue;
    const notes = collector(Math.max(0, cap - out.length)); wordPart(r.data, notes, budget);
    const t = tidy(notes.text()); if (t) out.push('\n\nNotes\n' + t + '\n');
  }
  if (!out.full) for (const c of chartsOf(zip, zip.has('word/document.xml') ? 'word/document.xml' : 'word/document2.xml', budget)) out.push('\n' + c);
  return { text: tidy(out.text()), cut: cut || out.full, kind: 'Word document' };
}

// ---------- Excel (.xlsx .xlsm .xltx) ----------
const xmlEsc = (s) => (s.indexOf('_x') < 0 ? s : s.replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => { const c = parseInt(h, 16); return c < 32 ? ' ' : String.fromCharCode(c); }));
const cellClean = (s) => oneLine(xmlEsc(s)).slice(0, 2000);
// Is a number format a date, a time, a percentage, or a plain number? (The same test spreadsheet programs use: the letters d m y h s
// outside quotes and brackets, with no digit places.)
export function formatKind(id, code) {
  if (id === 9 || id === 10) return 'p';
  if ((id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58)) return 'd';
  if ((id >= 18 && id <= 21) || (id >= 45 && id <= 47)) return 't';
  if (!code) return '';
  const c = String(code).slice(0, 200).replace(/"[^"]{0,200}"/g, '').replace(/\[[^\]]{0,60}\]/g, '').replace(/\\./g, '');
  if (/[0#?]/.test(c)) return c.includes('%') ? 'p' : '';
  if (/[dy]/i.test(c)) return 'd';
  if (/[hs]/i.test(c)) return 't';
  if (/m/i.test(c)) return 'd';
  return '';
}
const p2 = (x) => String(x).padStart(2, '0');
export function serialDate(v, kind, date1904) { // a spreadsheet day number to "2026-12-31", "2026-12-31 14:30" or "14:30"
  if (!(v >= 0 && v < 2958466)) return null;
  const days = Math.floor(v + 1e-9), secs = Math.round((v - days) * 86400);
  const time = secs ? `${p2(Math.floor(secs / 3600) % 24)}:${p2(Math.floor(secs / 60) % 60)}${secs % 60 ? ':' + p2(secs % 60) : ''}` : '';
  if (kind === 't' && days === 0) return time || '00:00';
  const d = new Date(Date.UTC(1899, 11, 30) + (days + (date1904 ? 1462 : 0)) * 86400000);
  const date = `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  return time ? `${date} ${time}` : date;
}
export function numberText(raw, kind, date1904) {
  const v = Number(raw); if (!Number.isFinite(v)) return String(raw);
  if (kind === 'd' || kind === 't') { const s = serialDate(v, kind, date1904); if (s) return s; }
  if (kind === 'p') return String(+(v * 100).toPrecision(12)) + '%';
  return Number.isInteger(v) && Math.abs(v) < 1e15 ? String(v) : String(+v.toPrecision(12));
}
const colOf = (letters) => { let c = 0; for (let i = 0; i < letters.length; i++) c = c * 26 + (letters.charCodeAt(i) - 64); return c - 1; };
export const MAX_COLS = 80;

function sheetRows(d, strings, kinds, date1904, budget, state, stats) { // state: { chars, cap } shared by all sheets of a workbook
  const rows = []; let row = null, col = -1, type = '', style = 0, val = null, inV = false, inIS = false, inT = false, next = 0;
  const done = () => {
    if (!row || val === null) return;
    let t = val;
    if (type === 's') t = strings[Number(val)] ?? '';
    else if (type === 'b') t = val === '1' ? 'TRUE' : 'FALSE';
    else if (type === 'str' || type === 'inlineStr' || type === 'e' || type === 'd') t = cellClean(val);
    else if (val !== '') t = numberText(val, kinds[style] || '', date1904);
    if (t !== '' && col >= 0 && col < MAX_COLS) row[col] = t;
    val = null;
  };
  try {
    xmlWalk(d, {
      tag(name, closing, sc, s, e) {
        switch (local(name)) {
          case 'c': {
            if (closing) { done(); break; }
            const tag = d.toString('latin1', s, Math.min(e, s + 200));
            const r = /\sr="([A-Z]{1,3})\d{1,7}"/.exec(tag), t = /\st="([a-zA-Z]{1,12})"/.exec(tag), st = /\ss="(\d{1,6})"/.exec(tag);
            col = r ? colOf(r[1]) : next; next = col + 1; type = t ? t[1] : ''; style = st ? Number(st[1]) : 0; val = sc ? null : '';
            break;
          }
          case 'v': inV = !closing && !sc; break;
          case 'is': inIS = !closing && !sc; break;
          case 't': inT = !closing && !sc; break;
          case 'row':
            if (closing || sc) {
              if (row) {
                let n = row.length; while (n > 0 && (row[n - 1] === undefined || row[n - 1] === '')) n--;
                if (n > 0) { // every row counts towards the facts; rows are kept as text only up to the limit
                  row.length = n; let len = 0; for (let i = 0; i < n; i++) { if (row[i] === undefined) row[i] = ''; len += row[i].length + 1; }
                  stats.add(row); if (state.chars < state.cap) { rows.push(row); state.chars += len; } else state.cut = true;
                }
              }
              row = null;
            } else { row = []; next = 0; }
            break;
          default:
        }
      },
      text(a, b) { if (val !== null && (inV || (inIS && inT)) && val.length < 4000) val += xmlTextOf(d, a, b); },
    }, budget);
  } catch (e) { if (!(e instanceof DocError) || e.code !== 'too-slow' || !rows.length) throw e; state.cut = true; }
  return rows;
}
function xlsx(zip, budget, cap) {
  const strings = [], kinds = []; let date1904 = false, cut = false;
  const ss = zip.read('xl/sharedStrings.xml');
  if (ss) {
    const d = ss.data; let cur = null, inT = false, ph = 0, chars = 0; cut = cut || ss.cut;
    xmlWalk(d, {
      tag(name, closing, sc) {
        const l = local(name);
        if (l === 'si') { if (sc) strings.push(''); else if (closing) { const t = cur ? cellClean(cur.join('')) : ''; strings.push(t); chars += t.length; cur = null; } else cur = []; if (strings.length >= 400000 || chars > 6_000_000) return false; }
        else if (l === 'rPh') ph = Math.max(0, ph + (sc ? 0 : closing ? -1 : 1));
        else if (l === 't') inT = !closing && !sc;
        return undefined;
      },
      text(a, b) { if (inT && cur && !ph && cur.length < 400) cur.push(xmlTextOf(d, a, b)); },
    }, budget);
  }
  const st = zip.read('xl/styles.xml', 4_000_000);
  if (st) {
    const d = st.data, custom = new Map(); let inXfs = false;
    xmlWalk(d, { tag(name, closing, sc, s, e) {
      const l = local(name);
      if (l === 'numFmt' && !closing && custom.size < 2000) custom.set(Number(tagAttr(d, s, e, 'numFmtId')), tagAttr(d, s, e, 'formatCode') || '');
      else if (l === 'cellXfs') inXfs = !closing && !sc;
      else if (l === 'xf' && inXfs && !closing && kinds.length < 70000) { const id = Number(tagAttr(d, s, e, 'numFmtId')) || 0; kinds.push(formatKind(id, custom.get(id))); }
    } }, budget);
  }
  const sheets = []; const wb = zip.read('xl/workbook.xml', 4_000_000);
  if (wb) {
    const d = wb.data, rels = relsOf(zip, 'xl/workbook.xml', budget);
    xmlWalk(d, { tag(name, closing, sc, s, e) {
      const l = local(name); if (closing) return;
      if (l === 'workbookPr') { const v = tagAttr(d, s, e, 'date1904'); date1904 = v === '1' || v === 'true'; }
      else if (l === 'sheet' && sheets.length < 500) { const r = rels.get(tagAttr(d, s, e, 'r:id') || ''); if (r && zip.has(r.path)) sheets.push({ name: oneLine(tagAttr(d, s, e, 'name') || '').slice(0, 80), path: r.path, hidden: /hidden/i.test(tagAttr(d, s, e, 'state') || '') }); }
    } }, budget);
  }
  if (!sheets.length) { // a workbook whose list of sheets cannot be read: take the sheet parts in number order
    const found = [...zip.names.keys()].map((k) => /^xl\/worksheets\/sheet(\d{1,5})\.xml$/i.exec(k)).filter(Boolean).sort((a, b) => a[1] - b[1]).slice(0, 500);
    for (const m of found) sheets.push({ name: 'Sheet ' + m[1], path: m[0], hidden: false });
  }
  if (!sheets.length) throw new DocError('bad');
  const out = collector(cap), tables = [], state = { chars: 0, cap, cut: false }; let skipped = 0;
  for (const sh of sheets) {
    let r; try { r = zip.read(sh.path); } catch (e) { if (e instanceof DocError && e.code === 'too-large') { skipped++; cut = true; continue; } throw e; }
    if (!r) continue; cut = cut || r.cut;
    const stats = tableStats(sh.name), rows = sheetRows(r.data, strings, kinds, date1904, budget, state, stats), facts = stats.result();
    if (facts.rows || facts.cols.length) tables.push(facts);
    if (!rows.length) continue;
    out.push(`Sheet: ${sh.name}${sh.hidden ? ' (hidden sheet)' : ''}\n`);
    for (const row of rows) out.push(row.join('\t') + '\n');
    out.push('\n');
  }
  return { text: tidy(out.text()), cut: cut || state.cut || out.full || skipped > 0, kind: 'Excel workbook', tables };
}

// ---------- PowerPoint (.pptx .ppsx .potx .pptm) ----------
function slideShapes(d, budget, onlyBody) { // { title, blocks }: the text of each shape, the title shape first
  const shapes = []; let cur = null, inT = false, fld = 0, skip = 0, tbl = 0, cellNo = 0, chars = 0;
  xmlWalk(d, {
    tag(name, closing, sc, s, e) {
      switch (local(name)) {
        case 'sp': case 'graphicFrame':
          if (closing) { if (cur) { shapes.push(cur); cur = null; } } else if (!sc) cur = { title: false, drop: false, body: false, parts: [] };
          break;
        case 'ph': if (cur && !closing) { const t = tagAttr(d, s, e, 'type') || 'body'; if (t === 'title' || t === 'ctrTitle') cur.title = true; else if (t === 'sldNum' || t === 'dt' || t === 'ftr' || t === 'hdr' || t === 'sldImg') cur.drop = true; else if (t === 'body' || t === 'subTitle' || t === 'obj') cur.body = true; } break;
        case 't': inT = !closing && !sc; break;
        case 'fld': if (!sc) fld = Math.max(0, fld + (closing ? -1 : 1)); break;
        case 'Fallback': if (!sc) skip = Math.max(0, skip + (closing ? -1 : 1)); break;
        case 'p': if (cur && (closing || sc)) cur.parts.push(tbl ? ' ' : '\n'); break;
        case 'br': if (cur) cur.parts.push(tbl ? ' ' : '\n'); break;
        case 'tbl': if (!sc) tbl = Math.max(0, tbl + (closing ? -1 : 1)); break;
        case 'tr': if (cur && tbl) { if (closing) cur.parts.push('\n'); else cellNo = 0; } break;
        case 'tc': if (cur && tbl && !closing && !sc && cellNo++ > 0) cur.parts.push('\t'); break;
        default:
      }
      return chars > 400000 ? false : undefined;
    },
    text(a, b) { if (inT && cur && !fld && !skip) { const t = xmlTextOf(d, a, b); chars += t.length; cur.parts.push(t); } },
  }, budget);
  let title = ''; const blocks = [];
  for (const sh of shapes) {
    if (sh.drop || (onlyBody && !sh.body)) continue;
    const t = tidy(sh.parts.join('')); if (!t) continue;
    if (sh.title && !title) title = oneLine(t); else blocks.push(t);
  }
  return { title, blocks };
}
function drawingText(d, budget) { // every line of text in a diagram part
  const parts = []; let inT = false, chars = 0;
  xmlWalk(d, { tag(name, closing, sc) { const l = local(name); if (l === 't') inT = !closing && !sc; else if (l === 'p' && (closing || sc)) parts.push('\n'); return chars > 100000 ? false : undefined; },
    text(a, b) { if (inT) { const t = xmlTextOf(d, a, b); chars += t.length; parts.push(t); } } }, budget);
  return tidy(parts.join(''));
}
function pptx(zip, budget, cap) {
  const order = []; let cut = false;
  const pres = zip.read('ppt/presentation.xml', 4_000_000);
  if (pres) {
    const d = pres.data, rels = relsOf(zip, 'ppt/presentation.xml', budget);
    xmlWalk(d, { tag(name, closing, sc, s, e) { if (!closing && local(name) === 'sldId' && order.length < 3000) { const r = rels.get(tagAttr(d, s, e, 'r:id') || ''); if (r && zip.has(r.path)) order.push(r.path); } } }, budget);
  }
  if (!order.length) for (const m of [...zip.names.keys()].map((k) => /^ppt\/slides\/slide(\d{1,5})\.xml$/i.exec(k)).filter(Boolean).sort((a, b) => a[1] - b[1]).slice(0, 3000)) order.push(m[0]);
  if (!order.length) { if (!pres) throw new DocError('bad'); return { text: '', cut: false, kind: 'PowerPoint presentation', slides: 0 }; }
  const out = collector(cap); let read = 0;
  try {
    for (let i = 0; i < order.length && !out.full; i++) {
      const r = zip.read(order[i], 6_000_000); if (!r) continue; cut = cut || r.cut;
      const { title, blocks } = slideShapes(r.data, budget, false);
      out.push(`Slide ${i + 1}${title ? ': ' + title : ''}\n`);
      for (const b of blocks) out.push(b + '\n');
      for (const rel of relsOf(zip, order[i], budget).values()) {
        if (out.full) break;
        if (rel.type.endsWith('/chart')) { const x = zip.read(rel.path, 4_000_000), t = x ? chartTable(x.data, budget) : ''; if (t) out.push(t); }
        else if (rel.type.endsWith('/diagramData')) { const x = zip.read(rel.path, 2_000_000); const t = x ? drawingText(x.data, budget) : ''; if (t) out.push(t + '\n'); }
        else if (rel.type.endsWith('/notesSlide')) { const x = zip.read(rel.path, 2_000_000); const n = x ? slideShapes(x.data, budget, true).blocks.join('\n') : ''; if (n) out.push('Notes: ' + n + '\n'); }
      }
      out.push('\n'); read++;
    }
  } catch (e) { if (!(e instanceof DocError) || e.code === 'locked' || !read) throw e; cut = true; }
  return { text: tidy(out.text()), cut: cut || out.full || read < order.length, kind: 'PowerPoint presentation', slides: order.length };
}

// ---------- OpenDocument (.odt .ods .odp) ----------
function odf(zip, kind, budget, cap) {
  const c = zip.read('content.xml'); if (!c) throw new DocError('bad');
  const d = c.data, out = collector(cap), tables = [];
  let para = 0, skip = 0, depth = 0, row = null, cell = null, rep = 1, slide = 0, rows = null, sheet = '', chars = 0, cut = c.cut, cellValue = '', stats = null;
  let page = null, notes = null, title = null; // odp: the text of the slide being read, of its notes, and of its title box
  const w = (t) => { const to = notes || page; if (to) { if (to.length < 20000) to.push(t); } else out.push(t); };
  const put = (t) => { if (skip) return; if (cell) { if (cell.length < 400) cell.push(t); } else if (title && !notes) { if (title.length < 200) title.push(t); } else w(t); };
  const addCells = (v, n) => { if (v === '') { for (let i = 0; i < n && row.length < MAX_COLS; i++) row.push(''); } else { for (let i = 0; i < Math.min(n, 50) && row.length < MAX_COLS; i++) { row.push(v); chars += v.length + 1; } } };
  const endPage = () => {
    if (!page) return;
    const t = page.title ? oneLine(page.title.join('')) : '', body = tidy(page.join(''));
    out.push(`Slide ${slide}${t ? ': ' + t : ''}\n${body ? body + '\n' : ''}\n`); page = null; title = null;
  };
  xmlWalk(d, {
    tag(name, closing, sc, s, e) {
      if (out.full || chars > cap) { cut = true; if (kind !== 'ods') return false; } // a sheet is walked to its end so that its totals cover every row
      const l = local(name);
      switch (l) {
        case 'tracked-changes': case 'annotation': case 'forms': case 'page-number': case 'page-count': if (!sc) skip = Math.max(0, skip + (closing ? -1 : 1)); break;
        case 'date': case 'time': if (kind === 'odp' && !sc) skip = Math.max(0, skip + (closing ? -1 : 1)); break;
        case 'p': case 'h':
          if (sc) { if (!cell) put('\n'); break; }
          if (closing) { para = Math.max(0, para - 1); put(cell ? ' ' : '\n'); } else { para++; if (l === 'h') put('\n'); }
          break;
        case 's': if (para) put(' '.repeat(Math.min(Number(tagAttr(d, s, e, 'text:c')) || 1, 20))); break;
        case 'tab': if (para) put(cell ? ' ' : '\t'); break;
        case 'line-break': if (para) put(cell ? ' ' : '\n'); break;
        case 'table':
          if (closing) {
            if (depth > 0 && --depth === 0 && rows) {
              if (rows.length) { w(kind === 'ods' ? `Sheet: ${sheet}\n` : '\n'); for (const r of rows) w(r.join('\t') + '\n'); w('\n'); }
              if (stats && (kind === 'ods' || (rows.length > 1 && rows[0].length > 1))) { const facts = stats.result(); if ((facts.rows || facts.cols.length) && tables.length < 500) tables.push(facts); }
              rows = null;
            }
          } else if (!sc && depth++ === 0) { rows = []; sheet = oneLine(tagAttr(d, s, e, 'table:name') || '').slice(0, 80); stats = tableStats(sheet); }
          break;
        case 'table-row':
          if (depth !== 1) break;
          if (closing) {
            if (row) { let n = row.length; while (n > 0 && row[n - 1] === '') n--; if (n > 0) { if (kind === 'ods') row.length = n; stats.add(row); if (chars <= cap) rows.push(row); } row = null; } // a sheet row ends at its last filled cell; a table row in a text keeps all its cells
          } else if (!sc) row = [];
          break;
        case 'table-cell': case 'covered-table-cell':
          if (depth !== 1 || !row) break;
          if (!closing) {
            rep = Math.min(Number(tagAttr(d, s, e, 'table:number-columns-repeated')) || 1, 16384);
            if (sc) { addCells('', rep); break; }
            cell = []; cellValue = '';
            const type = tagAttr(d, s, e, 'office:value-type');
            if (type === 'float') { const v = tagAttr(d, s, e, 'office:value'); if (v !== null && v !== '') cellValue = numberText(v, '', false); }
            else if (type === 'date') { const v = tagAttr(d, s, e, 'office:date-value'); if (v && /^\d{4}-\d{2}-\d{2}/.test(v)) cellValue = v.slice(0, 19).replace('T', ' ').replace(/ 00:00:00$/, '').replace(/(\d\d:\d\d):00$/, '$1'); }
          } else if (cell) { const t = oneLine(cell.join('')).slice(0, 2000); cell = null; addCells(cellValue || t, rep); }
          break;
        case 'page': if (kind === 'odp') { if (closing) endPage(); else if (!sc) { endPage(); slide++; page = []; } } break;
        case 'frame': if (kind === 'odp' && page && !notes) { if (closing) { if (title) { if (!page.title) page.title = title; else page.push(title.join('') + '\n'); title = null; } } else if (!sc && tagAttr(d, s, e, 'presentation:class') === 'title') title = []; } break;
        case 'notes':
          if (kind !== 'odp' || !page) break;
          if (closing) { if (notes) { const t = tidy(notes.join('')); notes = null; if (t) w('Notes: ' + t + '\n'); } } else if (!sc) notes = [];
          break;
        default:
      }
      return undefined;
    },
    text(a, b) { if (para > 0 && !skip) put(xmlTextOf(d, a, b)); },
  }, budget);
  endPage();
  const label = kind === 'ods' ? 'OpenDocument spreadsheet' : kind === 'odp' ? 'OpenDocument presentation' : 'OpenDocument text';
  return { text: tidy(out.text()), cut: cut || out.full, kind: label, tables: tables.length ? tables : undefined };
}

// ---------- EPUB books ----------
function epub(zip, budget, cap) {
  const c = zip.read('META-INF/container.xml', 200000); let opfPath = '';
  if (c) xmlWalk(c.data, { tag(name, closing, sc, s, e) { if (!closing && !opfPath && local(name) === 'rootfile') opfPath = tagAttr(c.data, s, e, 'full-path') || ''; } }, budget);
  const opf = opfPath ? zip.read(opfPath, 4_000_000) : null; if (!opf) throw new DocError('bad');
  const d = opf.data, dir = opfPath.slice(0, opfPath.lastIndexOf('/') + 1), items = new Map(), spine = [], title = []; let inTitle = false;
  const plain = (href) => { const h = href.split('#')[0]; try { return decodeURIComponent(h); } catch { return h; } };
  xmlWalk(d, {
    tag(name, closing, sc, s, e) {
      const l = local(name);
      if (l === 'item' && !closing && items.size < 5000) { const id = tagAttr(d, s, e, 'id'), href = tagAttr(d, s, e, 'href'); if (id && href) items.set(id, resolvePath(dir, plain(href))); }
      else if (l === 'itemref' && !closing && spine.length < 5000) { const id = tagAttr(d, s, e, 'idref'); if (id) spine.push(id); }
      else if (l === 'title') inTitle = !closing && !sc;
    },
    text(a, b) { if (inTitle && title.length < 8) title.push(xmlTextOf(d, a, b)); },
  }, budget);
  const out = collector(cap); let cut = false;
  const t = oneLine(title.join('')); if (t) out.push(t + '\n\n');
  for (const id of spine) { // the chapters, in reading order
    if (out.full) { cut = true; break; }
    const path = items.get(id); if (!path) continue;
    let r; try { r = zip.read(path, 4_000_000); } catch (e) { if (e instanceof DocError && e.code === 'too-large') { cut = true; break; } throw e; }
    if (!r) continue;
    const text = htmlToText(r.data.toString('utf8'), cap - out.length); if (text) out.push(text + '\n\n');
    budget.check();
  }
  return { text: tidy(out.text()), cut: cut || out.full, kind: 'EPUB book' };
}

// Which kind of zipped document is this? Decided by what is inside, not by the name of the file.
export function zipDocument(buf, budget, cap = 400000) {
  const zip = openZip(buf, budget);
  if (zip.has('EncryptedPackage')) throw new DocError('locked');
  if (zip.has('xl/workbook.bin')) throw new DocError('xlsb');
  if (zip.has('word/document.xml') || zip.has('word/document2.xml')) return docx(zip, budget, cap);
  if (zip.has('xl/workbook.xml') || [...zip.lower.keys()].some((k) => k.startsWith('xl/worksheets/'))) return xlsx(zip, budget, cap);
  if (zip.has('ppt/presentation.xml') || [...zip.lower.keys()].some((k) => k.startsWith('ppt/slides/'))) return pptx(zip, budget, cap);
  if (zip.has('META-INF/container.xml') && !zip.has('content.xml')) return epub(zip, budget, cap);
  if (zip.has('content.xml') && zip.has('mimetype')) {
    const m = zip.read('mimetype', 200), type = m ? m.data.toString('latin1') : '';
    if (zip.has('META-INF/manifest.xml')) { const mf = zip.read('META-INF/manifest.xml', 400000); if (mf && mf.data.includes('manifest:encryption-data')) throw new DocError('locked'); }
    return odf(zip, type.includes('spreadsheet') ? 'ods' : type.includes('presentation') ? 'odp' : 'odt', budget, cap);
  }
  if (zip.locked) throw new DocError('locked');
  if (zip.has('[Content_Types].xml') || zip.has('mimetype')) throw new DocError('unknown'); // a document of a kind that is not read yet
  return null; // a plain zip: a folder of files
}

// ---------- Rich Text (.rtf) ----------
const RTF_SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'headerl', 'headerr', 'headerf', 'footer', 'footerl', 'footerr', 'footerf',
  'themedata', 'colorschememapping', 'datastore', 'latentstyles', 'generator', 'xmlnstbl', 'listtable', 'listoverridetable', 'rsidtbl', 'filetbl', 'revtbl', 'fldinst',
  'annotation', 'atnid', 'atnauthor', 'nonshppict', 'template', 'bkmkstart', 'bkmkend', 'pgdsctbl', 'mmathPr', 'defchp', 'defpap', 'listpicture', 'wgrffmtfilter', 'ftnsep', 'ftnsepc', 'aftnsep', 'aftnsepc']);
const RTF_CHAR = { par: '\n', line: '\n', sect: '\n', page: '\n', tab: '\t', nestcell: '\t', nestrow: '\n', emdash: '—', endash: '–', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', bullet: '•', emspace: ' ', enspace: ' ', qmspace: ' ' };
const CODEPAGES = { 437: 'windows-1252', 850: 'windows-1252', 874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252', 1253: 'windows-1253',
  1254: 'windows-1254', 1255: 'windows-1255', 1256: 'windows-1256', 1257: 'windows-1257', 1258: 'windows-1258', 10000: 'macintosh', 65001: 'utf-8' };
export function decoderFor(cp) { try { return new TextDecoder(CODEPAGES[cp] || 'windows-1252'); } catch { return new TextDecoder('windows-1252'); } }
export function rtfText(buf, budget, cap = 400000) {
  const s = buf.toString('latin1'), n = s.length, out = collector(cap);
  let i = 0, depth = 0, skipAt = 0, uc = 1, drop = 0, dec = decoderFor(1252), cellTab = false, steps = 0, inTable = false, listAt = 0;
  const ucs = [], bytes = [];
  const flush = () => { if (bytes.length) { const t = dec.decode(Buffer.from(bytes)); bytes.length = 0; emit(t); } };
  const emit = (t) => { if (skipAt || !t) return; if (cellTab) { out.push('\t'); cellTab = false; } out.push(t); };
  while (i < n && !out.full) {
    if ((++steps & 4095) === 0) budget.check();
    const c = s.charCodeAt(i);
    if (c === 0x7b) { flush(); depth++; if (depth <= 2000) ucs.push(uc); i++; }
    else if (c === 0x7d) { flush(); if (skipAt && depth <= skipAt) skipAt = 0; if (listAt && depth <= listAt) listAt = 0; if (depth <= 2000 && ucs.length) uc = ucs.pop(); depth = Math.max(0, depth - 1); i++; }
    else if (c === 0x5c) {
      const d = s.charCodeAt(i + 1);
      if ((d >= 0x61 && d <= 0x7a) || (d >= 0x41 && d <= 0x5a)) { // a control word: letters, then an optional number, then one optional space
        let j = i + 1; while (j < n && j - i < 34) { const x = s.charCodeAt(j); if (!((x >= 0x61 && x <= 0x7a) || (x >= 0x41 && x <= 0x5a))) break; j++; }
        const word = s.slice(i + 1, j); let k = j; if (s[k] === '-') k++; while (k < n && k - j < 12 && s.charCodeAt(k) >= 0x30 && s.charCodeAt(k) <= 0x39) k++;
        const has = k > j && s[k - 1] !== '-', param = has ? parseInt(s.slice(j, k), 10) : null; if (!has) k = j;
        if (s[k] === ' ') k++;
        i = k;
        if (word === 'u' && has) { flush(); emit(String.fromCharCode(param < 0 ? param + 65536 : param)); drop = uc; }
        else if (word === 'uc' && has) uc = Math.max(0, Math.min(param, 20));
        else if (word === 'bin' && has) i = Math.min(n, i + Math.max(0, param));
        else if (word === 'ansicpg' && has) { flush(); dec = decoderFor(param); }
        else if (word === 'cell') { flush(); if (!skipAt) { if (cellTab) out.push('\t'); cellTab = true; } }
        else if (word === 'row') { flush(); cellTab = false; inTable = false; if (!skipAt) out.push('\n'); }
        else if (word === 'intbl') inTable = true;
        else if (word === 'pard') inTable = false;
        else if (word === 'par' && inTable) { flush(); emit(' '); }
        else if (word === 'listtext' || word === 'pntext') { flush(); if (!listAt) listAt = depth; }
        else if (word === 'tab' && (listAt || inTable)) { flush(); emit(' '); }
        else if (RTF_CHAR[word] !== undefined) { flush(); emit(RTF_CHAR[word]); }
        else if (RTF_SKIP.has(word)) { flush(); if (!skipAt) skipAt = depth; }
      } else if (d === 0x27) { // \'hh: one byte in the document's code page
        const v = parseInt(s.slice(i + 2, i + 4), 16); i += 4;
        if (drop > 0) drop--; else if (!skipAt && v >= 0) bytes.push(v);
      } else if (d === 0x2a) { flush(); if (!skipAt) skipAt = depth; i += 2; } // \* : a part that readers may leave out
      else { flush(); if (d === 0x5c || d === 0x7b || d === 0x7d) emit(s[i + 1]); else if (d === 0x7e) emit(' '); else if (d === 0x5f) emit('-'); else if (d === 0x0a || d === 0x0d) emit('\n'); i += 2; }
    } else if (c === 0x0a || c === 0x0d) i++;
    else {
      let j = i + 1; while (j < n) { const x = s.charCodeAt(j); if (x === 0x7b || x === 0x7d || x === 0x5c || x === 0x0a || x === 0x0d) break; j++; }
      let a = i; if (drop > 0) { const k = Math.min(drop, j - a); a += k; drop -= k; }
      if (j > a) { flush(); emit(s.slice(a, Math.min(j, a + cap))); }
      i = j;
    }
  }
  flush();
  return { text: tidy(out.text()), cut: out.full, kind: 'Rich Text document' };
}
