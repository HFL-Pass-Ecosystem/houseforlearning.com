// Ajan SNS: readers for the older Office formats (Word .doc, Excel .xls, PowerPoint .ppt, 1997 to 2003) and saved
// Outlook messages (.msg). These files are a small file system of their own (a "compound file"). Our own code, no outside
// service. Same rule as the other readers: every loop has a hard limit and one budget caps bytes, text and time.
import { DocError, collector, tidy, oneLine } from './_ajan_scan.mjs';
import { formatKind, numberText, MAX_COLS } from './_ajan_office.mjs';
import { tableStats } from './_ajan_table.mjs';

const u16 = (b, o) => (o >= 0 && o + 2 <= b.length ? b.readUInt16LE(o) : 0);
const u32 = (b, o) => (o >= 0 && o + 4 <= b.length ? b.readUInt32LE(o) : 0);
const END = 0xfffffffa; // sector numbers from here up mean "none" or "end"
const latin = new TextDecoder('windows-1252');

// ---------- the compound file ----------
export function openCfb(buf, budget) {
  if (buf.length < 512 || buf.readUInt32BE(0) !== 0xd0cf11e0 || buf.readUInt32BE(4) !== 0xa1b11ae1) throw new DocError('bad');
  const ssz = 1 << u16(buf, 30); if (ssz !== 512 && ssz !== 4096) throw new DocError('bad');
  const dirStart = u32(buf, 48), cutoff = 4096, miniFatStart = u32(buf, 60), difStart = u32(buf, 68); // the format fixes the small-stream limit at 4096; a file may not choose its own
  const secOff = (sid) => (sid + 1) * ssz, maxSec = Math.floor(buf.length / ssz), per = ssz / 4;
  const fatSecs = [];
  for (let i = 0; i < 109; i++) { const s = u32(buf, 76 + 4 * i); if (s < END) fatSecs.push(s); }
  for (let ds = difStart, guard = 0; ds < END && ds < maxSec && guard < 20000; guard++) { // the list of table sectors continues in a chain
    const o = secOff(ds); for (let k = 0; k < per - 1; k++) { const s = u32(buf, o + 4 * k); if (s < END) fatSecs.push(s); }
    ds = u32(buf, o + ssz - 4); budget.tick();
  }
  const next = (sid) => { const f = fatSecs[Math.floor(sid / per)]; return f === undefined ? 0xfffffffe : u32(buf, secOff(f) + (sid % per) * 4); };
  // the sectors of one chain, in order; never longer than the file has sectors, so a chain that loops stops
  const chainOf = (start, bytes) => { const list = []; const want = Math.min(maxSec, Math.ceil(bytes / ssz)); for (let sid = start; sid < maxSec && list.length < want; sid = next(sid)) { list.push(sid); if ((list.length & 1023) === 0) budget.check(); } return list; };
  const readChain = (list, a, b) => { // bytes a..b of a chain
    const out = Buffer.alloc(Math.max(0, b - a)); let done = 0;
    for (let pos = a; pos < b;) { const sid = list[Math.floor(pos / ssz)]; if (sid === undefined) break; const within = pos % ssz, take = Math.min(ssz - within, b - pos); buf.copy(out, done, secOff(sid) + within, secOff(sid) + within + take); done += take; pos += take; }
    return done === out.length ? out : out.subarray(0, done);
  };
  // directory: every stream with its name, first sector and size
  const dirList = chainOf(dirStart, 128 * 20000), entries = [];
  for (let i = 0; i < dirList.length * (ssz / 128) && entries.length < 20000; i++) {
    const o = secOff(dirList[Math.floor(i / (ssz / 128))]) + (i % (ssz / 128)) * 128, nl = u16(buf, o + 64), type = buf[o + 66];
    entries.push({ name: nl >= 2 && nl <= 64 ? buf.toString('utf16le', o, o + nl - 2) : '', type, left: u32(buf, o + 68), right: u32(buf, o + 72), child: u32(buf, o + 76), start: u32(buf, o + 116), size: u32(buf, o + 120) });
  }
  if (!entries.length || entries[0].type !== 5) throw new DocError('bad');
  // streams of the top folder first (a file can carry other documents inside it under the same names)
  const byName = new Map(), seen = new Set(), stack = [entries[0].child];
  while (stack.length && seen.size < 20000) { const id = stack.pop(); if (id >= entries.length || seen.has(id)) continue; seen.add(id); const en = entries[id]; if (!byName.has(en.name)) byName.set(en.name, en); stack.push(en.left, en.right); }
  for (const en of entries) if (en.type === 2 && !byName.has(en.name)) byName.set(en.name, en);
  let mini = null; // small streams live inside one shared stream, in 64-byte pieces
  const miniOf = () => {
    if (mini) return mini;
    const root = entries[0], fatList = chainOf(miniFatStart, 4 * 2_000_000), holder = chainOf(root.start, root.size);
    const table = readChain(fatList, 0, fatList.length * ssz);
    mini = { next: (m) => (m * 4 + 4 <= table.length ? table.readUInt32LE(m * 4) : 0xfffffffe), holder, size: root.size, count: Math.floor(table.length / 4) };
    return mini;
  };
  function stream(name) {
    const en = byName.get(name); if (!en || en.type !== 2) return null;
    if (en.size < cutoff) {
      const m = miniOf(), list = []; for (let s = en.start; s < END && list.length <= m.count && list.length * 64 < en.size; s = m.next(s)) list.push(s);
      const data = Buffer.alloc(en.size); let done = 0;
      for (const s of list) { const part = readChain(m.holder, s * 64, Math.min(m.size, s * 64 + 64)); part.copy(data, done, 0, Math.min(part.length, en.size - done)); done += Math.min(part.length, en.size - done); }
      return { size: en.size, read: (a, b) => data.subarray(Math.max(0, a), Math.min(en.size, b)) };
    }
    let list = null;
    return { size: en.size, read(a, b) { // only the bytes asked for are copied, and they are charged to the budget
      a = Math.max(0, a); b = Math.min(en.size, b); if (b <= a) return Buffer.alloc(0);
      if (b - a > budget.room()) b = a + budget.room();
      if (b <= a) throw new DocError('too-large');
      budget.check(); if (!list) list = chainOf(en.start, en.size);
      const out = readChain(list, a, b); budget.spend(out.length); return out;
    } };
  }
  return { stream, has: (n) => byName.has(n), names: () => [...byName.keys()] };
}

// ---------- Word 97 to 2003 (.doc) ----------
// The text of a table arrives as cells that end with a mark, and a row ends with one more mark. Where every row has the same
// number of cells the rows are found exactly; otherwise a mark straight after another mark is taken as the end of a row.
function wordChars(raw, out) {
  let vis = ''; const parts = []; const stack = []; let hidden = 0, from = 0;
  for (let i = 0; i < raw.length; i++) { // field codes (the instructions behind a link or a contents list) are left out; what they show is kept
    const c = raw.charCodeAt(i); if (c !== 0x13 && c !== 0x14 && c !== 0x15) continue;
    if (!hidden && i > from) parts.push(raw.slice(from, i)); from = i + 1;
    if (c === 0x13) { if (stack.length < 60) { stack.push(true); hidden++; } }
    else if (c === 0x14) { if (stack.length && stack[stack.length - 1]) { stack[stack.length - 1] = false; hidden--; } }
    else if (stack.length) { if (stack.pop()) hidden--; }
  }
  if (!hidden && from < raw.length) parts.push(raw.slice(from));
  vis = parts.join('').replace(WORD_JUNK, '');
  const emitRows = (cells) => {
    const M = cells.length; if (!M) return; let step = 0;
    for (let p = 2; p <= 64 && p <= M && !step; p++) { if (M % p) continue; let ok = true; for (let k = p; k <= M && ok; k += p) ok = cells[k - 1] === ''; if (ok) step = p; }
    let row = [];
    cells.forEach((t, i) => { const end = step ? (i + 1) % step === 0 : (t === '' && row.length > 0); if (end) { out.push(row.join('\t') + '\n'); row = []; } else row.push(t); });
    if (row.length) out.push(row.join('\t') + '\n');
    out.push('\n');
  };
  let cells = [], pos = 0;
  while (pos < vis.length && !out.full) {
    const m = vis.indexOf('\u0007', pos);
    if (m < 0) { emitRows(cells); cells = []; out.push(vis.slice(pos).replace(/\r/g, '\n')); pos = vis.length; break; }
    let seg = vis.slice(pos, m); pos = m + 1;
    const atRowStart = !cells.length || cells[cells.length - 1] === '';
    if (atRowStart) { const br = seg.lastIndexOf('\r'); if (br >= 0) { emitRows(cells); cells = []; out.push(seg.slice(0, br + 1).replace(/\r/g, '\n')); seg = seg.slice(br + 1); } }
    cells.push(oneLine(seg));
    if (cells.length > 200000) { emitRows(cells); cells = []; }
  }
  emitRows(cells);
}
// With the paragraph facts of the file (is this paragraph inside a table, is this mark the end of a row) the rows are exact.
function wordTable(raw, segs, facts, out) {
  const stack = []; let hidden = 0, cur = [], from = 0, row = [], si = 0, inRows = false;
  const fcOf = (i) => { while (si + 1 < segs.length && segs[si + 1].at <= i) si++; const g = segs[si]; return g.fc + (i - g.at) * (g.wide ? 2 : 1); };
  const cellText = () => { const t = oneLine(cur.join('')); cur = []; return t; };
  const endTable = () => { if (row.length) { out.push(row.join('\t') + '\n'); row = []; } if (inRows) { out.push('\n'); inRows = false; } };
  for (let i = 0; i < raw.length && !out.full; i++) {
    const c = raw.charCodeAt(i);
    if (c > 0x15 || (c !== 0x07 && c !== 0x0d && c !== 0x13 && c !== 0x14 && c !== 0x15)) continue;
    if (!hidden && i > from) cur.push(raw.slice(from, i)); from = i + 1;
    if (c === 0x13) { if (stack.length < 60) { stack.push(true); hidden++; } }
    else if (c === 0x14) { if (stack.length && stack[stack.length - 1]) { stack[stack.length - 1] = false; hidden--; } }
    else if (c === 0x15) { if (stack.length && stack.pop()) hidden--; }
    else if (hidden) continue;
    else {
      const f = facts(fcOf(i));
      if (c === 0x07) { if (f & 2) { cur = []; out.push(row.join('\t') + '\n'); row = []; inRows = true; } else row.push(cellText()); }
      else if (f & 13) cur.push(' '); // a paragraph inside a cell, or a table inside a cell: kept in the cell
      else { endTable(); out.push(cur.join('') + '\n'); cur = []; }
    }
  }
  if (!hidden && from < raw.length) cur.push(raw.slice(from));
  endTable(); out.push(cur.join(''));
}
const WORD_JUNK = /[\u0001-\u0006\u0008\u001f]/g;
function docText(cfb, budget, cap) {
  const wd = cfb.stream('WordDocument'); if (!wd) throw new DocError('bad');
  const fib = wd.read(0, 2048), ident = u16(fib, 0), nFib = u16(fib, 2), flags = u16(fib, 10);
  if (flags & 0x0100) throw new DocError('locked');
  const out = collector(cap), limit = cap * 2 + 65536, segs = []; let raw = '', cut = false;
  const take = (off, bytes, wide) => { // text from the main stream: one byte a letter, or two
    if (raw.length >= limit) { cut = true; return; }
    const n = Math.min(bytes, (limit - raw.length) * (wide ? 2 : 1)), d = wd.read(off, off + n); if (d.length < (wide ? 2 : 1)) return;
    segs.push({ at: raw.length, fc: off, wide });
    raw += wide ? d.toString('utf16le', 0, d.length - (d.length % 2)) : latin.decode(d);
  };
  const old = ident === 0xa5dc || nFib < 101;
  let pieces = null, table = null;
  if (!old) {
    table = cfb.stream(flags & 0x0200 ? '1Table' : '0Table') || cfb.stream('1Table') || cfb.stream('0Table');
    const fcClx = u32(fib, 418), lcbClx = u32(fib, 422);
    if (table && lcbClx > 0) {
      const clx = table.read(fcClx, fcClx + Math.min(lcbClx, 4_000_000)); let p = 0, plc = null;
      for (let guard = 0; p < clx.length && guard < 100000; guard++) { if (clx[p] === 1) p += 3 + u16(clx, p + 1); else { if (clx[p] === 2) plc = clx.subarray(p + 5, p + 5 + u32(clx, p + 1)); break; } }
      if (plc && plc.length >= 16) {
        const n = Math.floor((plc.length - 4) / 12); pieces = [];
        for (let i = 0; i < n && i < 400000; i++) { const fc = u32(plc, 4 * (n + 1) + 8 * i + 2), small = (fc & 0x40000000) !== 0; pieces.push({ a: u32(plc, 4 * i), b: u32(plc, 4 * i + 4), off: small ? (fc & 0x3fffffff) >>> 1 : fc & 0x3fffffff, wide: !small }); }
      }
    }
  }
  if (pieces && pieces.length) {
    // character counts: main text, footnotes, headers, comments, endnotes, text boxes. Headers and comments are left out.
    const ccp = [76, 80, 84, 92, 96, 100, 104].map((o) => u32(fib, o)), want = []; let at = 0;
    ccp.forEach((len, i) => { if (len > 0 && i !== 2 && i !== 3 && i !== 6) want.push([at, at + len]); at += len; });
    if (!want.length) want.push([0, pieces[pieces.length - 1].b]);
    for (const [wa, wb] of want) {
      for (const pc of pieces) {
        const a = Math.max(wa, pc.a), b = Math.min(wb, pc.b); if (b <= a) continue;
        take(pc.off + (a - pc.a) * (pc.wide ? 2 : 1), (b - a) * (pc.wide ? 2 : 1), pc.wide); budget.tick();
      }
    }
  } else { const fcMin = u32(fib, 24), fcMac = u32(fib, 28); if (fcMac > fcMin) take(fcMin, fcMac - fcMin, false); else throw new DocError('bad'); }
  raw = raw.replace(/[\u000b\u000c\u000e]/g, '\r').replace(/\u001e/g, '-'); // one letter for one letter, so positions stay true
  // paragraph facts: 1 = inside a table, 2 = the mark that ends a row, 4 and 8 = the same for a table inside a cell
  let facts = null;
  const fcBte = u32(fib, 258), lcbBte = u32(fib, 262);
  if (table && !old && lcbBte >= 12) {
    const bte = table.read(fcBte, fcBte + Math.min(lcbBte, 2_000_000)), nb = Math.floor((bte.length - 4) / 8), pages = new Map();
    const pageOf = (pn) => {
      let pg = pages.get(pn); if (pg !== undefined) return pg;
      const d = wd.read(pn * 512, pn * 512 + 512); pg = null;
      if (d.length === 512) {
        const n = d[511], fcs = [], fl = [];
        for (let i = 0; i <= n; i++) fcs.push(u32(d, 4 * i));
        for (let i = 0; i < n; i++) {
          let off = d[4 * (n + 1) + 13 * i] * 2, f = 0;
          if (off > 0 && off < 510) {
            let cb = d[off], gs = off + 1; if (cb === 0) { cb = d[off + 1]; gs = off + 2; cb = cb * 2; } else cb = cb * 2 - 1;
            const end = Math.min(511, gs + cb);
            for (let q = gs + 2, guard = 0; q + 2 <= end && guard < 200; guard++) { // the list of settings: each has a code and a value of known length
              const sprm = u16(d, q), kind = sprm >> 13; q += 2;
              if (sprm === 0x2416 && d[q]) f |= 1; else if (sprm === 0x2417 && d[q]) f |= 2; else if (sprm === 0x244b && d[q]) f |= 4; else if (sprm === 0x244c && d[q]) f |= 8; else if (sprm === 0x6649 && u32(d, q) > 0) f |= 1;
              if (kind === 6) { if (sprm === 0xd608 || sprm === 0xd606) q += u16(d, q) + 1; else if (sprm === 0xc615 && d[q] === 255) { const del = d[q + 1], add = d[q + 2 + del * 4]; q += 3 + del * 4 + add * 3; } else q += d[q] + 1; }
              else q += kind <= 1 ? 1 : kind === 3 ? 4 : kind === 7 ? 3 : 2;
            }
          }
          fl.push(f);
        }
        pg = { fcs, fl };
      }
      if (pages.size < 4000) pages.set(pn, pg);
      return pg;
    };
    const find = (count, at, fc) => { let lo = 0, hi = count - 1, ans = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (at(mid) <= fc) { ans = mid; lo = mid + 1; } else hi = mid - 1; } return ans; };
    if (nb > 0) facts = (fc) => {
      const i = find(nb, (k) => u32(bte, 4 * k), fc); if (i < 0) return 0;
      const pg = pageOf(u32(bte, 4 * (nb + 1) + 4 * i)); if (!pg) return 0;
      const j = find(pg.fl.length, (k) => pg.fcs[k], fc); return j < 0 || fc >= pg.fcs[j + 1] ? 0 : pg.fl[j];
    };
  }
  if (facts) { const o = collector(cap * 2); wordTable(raw, segs, facts, o); out.push(o.text().replace(WORD_JUNK, '')); } else wordChars(raw, out);
  return { text: tidy(out.text()), cut: cut || out.full, kind: 'Word document (older format)' };
}

// ---------- Excel 97 to 2003 (.xls), and Excel 5 and 95 ----------
const MAX_SHEETS = 500;
function xlsText(cfb, budget, cap) {
  const st = cfb.stream('Workbook') || cfb.stream('Book'); if (!st) throw new DocError('bad');
  const d = st.read(0, st.size); let cut = d.length < st.size;
  const strings = [], xfs = [], formats = new Map(), sheetAt = new Map(), order = [];
  let biff5 = false, date1904 = false, cur = null, chars = 0, pendingStr = null, pos = 0, guard = 0;
  const str8 = (a, lenBytes) => { // a text field outside the shared list: returns [text, end]
    if (biff5) { const n = lenBytes === 1 ? d[a] : u16(d, a), s = a + lenBytes; return [latin.decode(d.subarray(s, Math.min(d.length, s + n))), s + n]; }
    const n = lenBytes === 1 ? d[a] : u16(d, a), fl = d[a + lenBytes], s = a + lenBytes + 1 + (fl & 8 ? 2 : 0) + (fl & 4 ? 4 : 0);
    return fl & 1 ? [d.toString('utf16le', s, Math.min(d.length, s + 2 * n)), s + 2 * n] : [d.toString('latin1', s, Math.min(d.length, s + n)), s + n];
  };
  // Cells arrive row by row. A finished row counts towards the facts of its sheet; rows are kept as text only up to the limit.
  const flushRow = () => {
    if (!cur || !cur.live) return; const row = Array.from(cur.live.cells, (v) => v ?? ''); cur.live = null;
    let n = row.length; while (n > 0 && row[n - 1] === '') n--; if (!n) return; row.length = n;
    cur.stats.add(row); if (chars < cap) { cur.rows.push(row); for (const v of row) chars += v.length + 1; } else cut = true;
  };
  const put = (r, c, t) => { if (!cur || t === '' || c >= MAX_COLS) return; if (!cur.live || cur.live.r !== r) { flushRow(); cur.live = { r, cells: [] }; } cur.live.cells[c] = t; };
  const num = (r, c, xf, v) => put(r, c, numberText(v, xfs[xf] !== undefined ? formatKind(xfs[xf], formats.get(xfs[xf])) : '', date1904));
  const rk = (v) => { const x = v & 2 ? v >> 2 : (() => { const b = Buffer.alloc(8); b.writeUInt32LE((v & 0xfffffffc) >>> 0, 4); return b.readDoubleLE(0); })(); return v & 1 ? x / 100 : x; };
  while (pos + 4 <= d.length && guard++ < 8_000_000) {
    const id = u16(d, pos), len = u16(d, pos + 2), a = pos + 4, b = a + len; if (b > d.length) { cut = true; break; }
    if ((guard & 1023) === 0) { if (Date.now() > budget.until) { if (!order.length) throw new DocError('too-slow'); cut = true; break; } budget.pace(); } // out of time: what was read so far is given
    switch (id) {
      case 0x0809: { // start of a part: the workbook itself, or one sheet
        if (u16(d, a) === 0x0500) biff5 = true;
        flushRow(); const info = sheetAt.get(pos); if (info && info.type === 0 && order.length >= MAX_SHEETS) cut = true;
        cur = info && info.type === 0 && order.length < MAX_SHEETS ? { name: info.name, hidden: info.hidden, rows: [], live: null, stats: tableStats(info.name) } : null; if (cur) order.push(cur);
        break;
      }
      case 0x002f: throw new DocError('locked');
      case 0x0022: date1904 = u16(d, a) === 1; break;
      case 0x0085: { if (sheetAt.size < 4 * MAX_SHEETS) { const [name] = str8(a + 6, 1); sheetAt.set(u32(d, a), { name: oneLine(name).slice(0, 80), hidden: (d[a + 4] & 3) !== 0, type: d[a + 5] & 0x0f }); } break; }
      case 0x041e: case 0x001e: { if (formats.size < 4000) { const [code] = id === 0x001e ? str8(a, 1) : str8(a + 2, biff5 ? 1 : 2); formats.set(id === 0x001e ? formats.size : u16(d, a), code.slice(0, 200)); } break; }
      case 0x00e0: if (xfs.length < 70000) xfs.push(u16(d, a + 2)); break;
      case 0x00fc: { // the shared list of texts; it may run on through "continue" records
        const chunks = [[a + 8, b]]; let q = b;
        while (q + 4 <= d.length && u16(d, q) === 0x003c && chunks.length < 100000) { const l = u16(d, q + 2); chunks.push([q + 4, Math.min(d.length, q + 4 + l)]); q += 4 + l; }
        let ci = 0, o = chunks[0][0], total = 0;
        const more = () => { while (ci < chunks.length && o >= chunks[ci][1]) { ci++; if (ci < chunks.length) o = chunks[ci][0]; } return ci < chunks.length; };
        const skip = (n) => { while (n > 0 && more()) { const t = Math.min(n, chunks[ci][1] - o); o += t; n -= t; } };
        while (more() && strings.length < 400000 && total < 6_000_000) {
          if (chunks[ci][1] - o < 3) { skip(chunks[ci][1] - o); continue; }
          let left = u16(d, o); const fl = d[o + 2]; o += 3; let wide = fl & 1, runs = 0, ext = 0; const parts = [];
          if (fl & 8) { runs = u16(d, o); o += 2; } if (fl & 4) { ext = u32(d, o); o += 4; }
          while (left > 0) {
            if (o >= chunks[ci][1]) { ci++; if (ci >= chunks.length) break; o = chunks[ci][0]; wide = d[o] & 1; o++; continue; } // the text goes on in the next record, which says again how it is stored
            const avail = chunks[ci][1] - o, t = Math.min(left, wide ? Math.floor(avail / 2) : avail);
            if (t <= 0) { o = chunks[ci][1]; continue; }
            if (parts.length < 64) parts.push(wide ? d.toString('utf16le', o, o + 2 * t) : d.toString('latin1', o, o + t));
            o += wide ? 2 * t : t; left -= t;
          }
          skip(4 * runs + ext);
          const s = oneLine(parts.join('')).slice(0, 2000); strings.push(s); total += s.length;
          if ((strings.length & 1023) === 0) budget.check();
        }
        pos = q; continue;
      }
      case 0x00fd: put(u16(d, a), u16(d, a + 2), strings[u32(d, a + 6)] ?? ''); break;
      case 0x0204: case 0x00d6: put(u16(d, a), u16(d, a + 2), oneLine(str8(a + 6, 2)[0]).slice(0, 2000)); break;
      case 0x0203: num(u16(d, a), u16(d, a + 2), u16(d, a + 4), d.readDoubleLE(a + 6 <= d.length - 8 ? a + 6 : 0)); break;
      case 0x027e: num(u16(d, a), u16(d, a + 2), u16(d, a + 4), rk(u32(d, a + 6))); break;
      case 0x00bd: { const r = u16(d, a); let c = u16(d, a + 2); for (let q = a + 4; q + 6 <= b - 2; q += 6, c++) num(r, c, u16(d, q), rk(u32(d, q + 2))); break; }
      case 0x0205: put(u16(d, a), u16(d, a + 2), d[a + 7] ? '#ERROR' : d[a + 6] ? 'TRUE' : 'FALSE'); break;
      case 0x0006: case 0x0206: case 0x0406: { // a formula: the value last worked out is stored with it
        const r = u16(d, a), c = u16(d, a + 2), xf = u16(d, a + 4);
        if (u16(d, a + 12) === 0xffff) { const k = d[a + 6]; if (k === 0) pendingStr = [r, c]; else if (k === 1) put(r, c, d[a + 8] ? 'TRUE' : 'FALSE'); else if (k === 2) put(r, c, '#ERROR'); }
        else if (a + 14 <= d.length) num(r, c, xf, d.readDoubleLE(a + 6));
        break;
      }
      case 0x0207: if (pendingStr) { put(pendingStr[0], pendingStr[1], oneLine(str8(a, 2)[0]).slice(0, 2000)); pendingStr = null; } break;
      default:
    }
    pos = b;
  }
  flushRow();
  const out = collector(cap), tables = [];
  for (const sh of order) {
    const facts = sh.stats.result(); if (facts.rows || facts.cols.length) tables.push(facts);
    if (!sh.rows.length || out.full) continue;
    out.push(`Sheet: ${sh.name}${sh.hidden ? ' (hidden sheet)' : ''}\n`); for (const r of sh.rows) out.push(r.join('\t') + '\n'); out.push('\n');
  }
  return { text: tidy(out.text()), cut: cut || out.full, kind: 'Excel workbook (older format)', tables };
}

// ---------- PowerPoint 97 to 2003 (.ppt) ----------
function pptText(cfb, budget, cap) {
  const st = cfb.stream('PowerPoint Document'); if (!st) throw new DocError('bad');
  if (cfb.has('EncryptedSummary')) throw new DocError('locked');
  const d = st.read(0, st.size); let cut = d.length < st.size, count = 0;
  const clean = (t) => t.replace(/[\r\u000b]/g, '\n').replace(/[\u0000-\u0008\u000c\u000e-\u001f]/g, '');
  // One allowance of text for the whole file: parts of a file can point at the same place again and again, and each text
  // would otherwise be copied every time. One text is never longer than the limit for the file.
  let allowance = cap * 4;
  const grab = (s, e, wide) => {
    if (allowance <= 0 || e <= s) { if (e > s) cut = true; return ''; }
    const end = Math.min(e, s + cap * (wide ? 2 : 1)); if (end < e) cut = true;
    const t = clean(wide ? d.toString('utf16le', s, end - ((end - s) % 2)) : d.toString('latin1', s, end)); allowance -= t.length + 32; return t;
  };
  const keep = (list, kind, s, e, wide) => { const text = grab(s, e, wide); if (text) list.push({ kind, text }); };
  // every text inside one container, each with the kind of box it sits in (0 and 6 are titles, 2 is the notes box)
  const texts = (a, b, list, depth = 0) => {
    let kind = 4;
    for (let p = a; p + 8 <= b && count++ < 3_000_000;) {
      const ver = d[p] & 15, type = u16(d, p + 2), len = u32(d, p + 4), s = p + 8, e = Math.min(b, s + len);
      if ((count & 1023) === 0) budget.check();
      if (type === 3999) kind = u32(d, s);
      else if (type === 4000) keep(list, kind, s, e, true);
      else if (type === 4008) keep(list, kind, s, e, false);
      else if (ver === 15 && depth < 24 && type !== 1016 && type !== 4041) texts(s, e, list, depth + 1); // master slides and handouts hold no content of their own
      p = s + len;
    }
    return list;
  };
  const top = (a, b, want) => { const found = []; for (let p = a; p + 8 <= b && found.length < 100000 && count++ < 3_000_000;) { if ((count & 1023) === 0) budget.check(); const type = u16(d, p + 2), len = u32(d, p + 4); if (type === want) found.push([p, p + 8, Math.min(b, p + 8 + len), u16(d, p) >> 4]); p += 8 + len; } return found; };
  // which copy of each numbered part is the live one: the newest edit is read first
  const live = new Map(); let docRef = 0, locked = false, scanned = 0;
  const cu = cfb.stream('Current User');
  if (cu) {
    const c = cu.read(0, 64);
    for (let off = u32(c, 16), guard = 0; off > 0 && off + 36 <= d.length && guard < 2000; guard++) {
      if (u16(d, off + 2) !== 4085) break;
      const lastEdit = u32(d, off + 16), dirOff = u32(d, off + 20); if (!docRef) docRef = u32(d, off + 24);
      if (u32(d, off + 4) >= 32) locked = true; // a longer record carries the reference to a lock
      if (u16(d, dirOff + 2) === 6002) { const end = Math.min(d.length, dirOff + 8 + u32(d, dirOff + 4)); for (let p = dirOff + 8; p + 4 <= end && scanned < 2_000_000;) { const v = u32(d, p), id = v & 0xfffff, n = v >>> 20; p += 4; scanned++; budget.tick(); for (let k = 0; k < n && p + 4 <= end; k++, p += 4, scanned++) if (!live.has(id + k) && live.size < 200000) live.set(id + k, u32(d, p)); } }
      if (!(lastEdit > 0 && lastEdit < off)) break; off = lastEdit;
    }
  }
  if (locked) throw new DocError('locked');
  const out = collector(cap), slides = [], notesOf = new Map();
  const box = (off) => (off >= 0 && off + 8 <= d.length ? [off + 8, Math.min(d.length, off + 8 + u32(d, off + 4))] : null);
  const docAt = live.get(docRef), doc = docAt !== undefined && u16(d, docAt + 2) === 1000 ? box(docAt) : (top(0, d.length, 1000).map((x) => [x[1], x[2]]).pop() || null);
  if (!doc) throw new DocError('bad');
  for (const [, s, e, inst] of top(doc[0], doc[1], 4080)) { // the outline: slide by slide, the text of the title and body boxes
    if (inst === 1) continue;
    let curr = null;
    for (let p = s; p + 8 <= e && count++ < 3_000_000;) {
      const type = u16(d, p + 2), len = u32(d, p + 4), a = p + 8, b = Math.min(e, a + len);
      if (type === 1011) { curr = { ref: u32(d, a), id: u32(d, a + 12), list: [], kind: 4 }; if (inst === 0) { if (slides.length < 5000) slides.push(curr); else cut = true; } else if (notesOf.size < 5000) notesOf.set(curr.ref, curr); }
      else if (curr && type === 3999) curr.kind = u32(d, a);
      else if (curr && type === 4000) keep(curr.list, curr.kind, a, b, true);
      else if (curr && type === 4008) keep(curr.list, curr.kind, a, b, false);
      p = a + len;
    }
  }
  const notesBySlide = new Map(); // a notes page names the slide it belongs to
  for (const [ref, n] of notesOf) { const at = live.get(ref), bx = at !== undefined && u16(d, at + 2) === 1008 ? box(at) : null; if (!bx) continue; const atom = top(bx[0], bx[1], 1009)[0]; if (atom) notesBySlide.set(u32(d, atom[1]), [...n.list, ...texts(bx[0], bx[1], [])]); }
  if (!slides.length) { // no outline: take the slides in the order they are stored
    for (const [, s, e] of top(0, d.length, 1006)) slides.push({ ref: -1, id: -1, list: texts(s, e, []), kind: 4 });
  } else for (const sl of slides) { const at = live.get(sl.ref), bx = at !== undefined && u16(d, at + 2) === 1006 ? box(at) : null; if (bx) sl.list.push(...texts(bx[0], bx[1], [])); }
  slides.forEach((sl, i) => {
    if (out.full) return;
    const seen = new Set(), keep = sl.list.filter((x) => { const t = x.text.trim(); if (!t || seen.has(t)) return false; seen.add(t); return true; });
    const ti = keep.findIndex((x) => x.kind === 0 || x.kind === 6), title = ti >= 0 ? oneLine(keep[ti].text) : '';
    out.push(`Slide ${i + 1}${title ? ': ' + title : ''}\n`);
    keep.forEach((x, k) => { if (k !== ti) out.push(x.text.trim() + '\n'); });
    const notes = (notesBySlide.get(sl.id) || []).filter((x) => x.kind === 2 && x.text.trim()).map((x) => x.text.trim());
    if (notes.length) out.push('Notes: ' + [...new Set(notes)].join('\n') + '\n');
    out.push('\n');
  });
  return { text: tidy(out.text()), cut: cut || out.full, kind: 'PowerPoint presentation (older format)', slides: slides.length };
}

// ---------- a saved Outlook message (.msg) ----------
function msgText(cfb, budget, cap) {
  const get = (id) => { const w = cfb.stream(`__substg1.0_${id}001F`); if (w) { const d = w.read(0, Math.min(w.size, cap * 2)); return d.toString('utf16le', 0, d.length - (d.length % 2)); } const n = cfb.stream(`__substg1.0_${id}001E`); return n ? latin.decode(n.read(0, Math.min(n.size, cap))) : ''; };
  const lines = [['Subject', get('0037')], ['From', get('0C1A')], ['To', get('0E04')], ['Copy to', get('0E03')]].filter((x) => x[1].trim()).map((x) => `${x[0]}: ${oneLine(x[1])}`);
  const body = get('1000');
  return { text: tidy(lines.join('\n') + '\n\n' + body.replace(/\r\n?/g, '\n')).slice(0, cap), cut: body.length > cap, kind: 'Outlook message' };
}

// Which kind of older Office file is this? Decided by what is inside, not by the name of the file.
export function oleDocument(buf, budget, cap = 400000) {
  const cfb = openCfb(buf, budget);
  if (cfb.has('EncryptedPackage') || cfb.has('EncryptionInfo')) throw new DocError('locked'); // a newer Office file with a password
  if (cfb.has('WordDocument')) return docText(cfb, budget, cap);
  if (cfb.has('Workbook') || cfb.has('Book')) return xlsText(cfb, budget, cap);
  if (cfb.has('PowerPoint Document')) return pptText(cfb, budget, cap);
  if (cfb.has('__substg1.0_1000001F') || cfb.has('__substg1.0_1000001E') || cfb.has('__substg1.0_0037001F')) return msgText(cfb, budget, cap);
  return null;
}
