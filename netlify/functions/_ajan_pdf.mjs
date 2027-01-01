// Ajan SNS: our own PDF text reader. No outside service and no library.
// It reads the text a PDF carries (not pictures of text): objects and object streams, the page tree, fonts with their
// letter tables and widths, and the text operators of each page. Scans and files locked by their author give no text
// and the caller is told so. Rules kept in this file: every search moves forward only, no pattern can re-read long
// text, all unpacking is capped by the request budget, and every cache has a size limit.
import zlib from 'node:zlib';
import { DocError, collector, tidy } from './_ajan_scan.mjs';

const WS = (c) => c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09 || c === 0x0c || c === 0x00;
const DIG = (c) => c >= 0x30 && c <= 0x39;
const DELIM = (c) => c === 0x28 || c === 0x29 || c === 0x3c || c === 0x3e || c === 0x5b || c === 0x5d || c === 0x7b || c === 0x7d || c === 0x2f || c === 0x25;
const END = (c) => WS(c) || DELIM(c) || c !== c; // c !== c: past the end of the text (NaN)

// ---------- letter tables ----------
const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const MAC = 'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»…\u00a0ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ\uf8ffÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';
const STD = { 0x27: '’', 0x60: '‘', 0xa1: '¡', 0xa2: '¢', 0xa3: '£', 0xa4: '/', 0xa5: '¥', 0xa6: 'ƒ', 0xa7: '§', 0xa8: '¤', 0xa9: "'", 0xaa: '“', 0xab: '«', 0xac: '‹', 0xad: '›', 0xae: 'fi', 0xaf: 'fl',
  0xb1: '–', 0xb2: '†', 0xb3: '‡', 0xb4: '·', 0xb6: '¶', 0xb7: '•', 0xb8: '‚', 0xb9: '„', 0xba: '”', 0xbb: '»', 0xbc: '…', 0xbd: '‰', 0xbf: '¿', 0xc1: '`', 0xc2: '´', 0xc3: 'ˆ', 0xc4: '˜', 0xc5: '¯', 0xc6: '˘', 0xc7: '˙',
  0xc8: '¨', 0xca: '˚', 0xcb: '¸', 0xcd: '˝', 0xce: '˛', 0xcf: 'ˇ', 0xd0: '—', 0xe1: 'Æ', 0xe3: 'ª', 0xe8: 'Ł', 0xe9: 'Ø', 0xea: 'Œ', 0xeb: 'º', 0xf1: 'æ', 0xf5: 'ı', 0xf8: 'ł', 0xf9: 'ø', 0xfa: 'œ', 0xfb: 'ß' };
const TABLES = {};
function baseTable(kind) { // 'win' | 'mac' | 'std': the 256 letters of a simple font
  if (TABLES[kind]) return TABLES[kind];
  const t = new Array(256).fill('');
  for (let b = 32; b < 127; b++) t[b] = String.fromCharCode(b);
  t[9] = t[10] = t[13] = ' ';
  if (kind === 'std') { for (const k of Object.keys(STD)) t[k] = STD[k]; }
  else if (kind === 'mac') { const m = [...MAC]; for (let b = 128; b < 256; b++) t[b] = m[b - 128] === 'ﬁ' ? 'fi' : m[b - 128] === 'ﬂ' ? 'fl' : m[b - 128]; }
  else { for (let b = 160; b < 256; b++) t[b] = String.fromCharCode(b); for (let b = 128; b < 160; b++) { const ch = CP1252[b - 128]; t[b] = ch.charCodeAt(0) < 160 ? '' : ch; } t[160] = ' '; t[173] = '-'; }
  return (TABLES[kind] = t);
}
// Names of the glyphs most often found in a /Differences list. Accented letters are built from "letter + accent".
const GLYPH = new Map(Object.entries({ space: ' ', exclam: '!', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', quotesingle: "'", parenleft: '(', parenright: ')',
  asterisk: '*', plus: '+', comma: ',', hyphen: '-', minus: '-', period: '.', slash: '/', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>', question: '?', at: '@', bracketleft: '[', backslash: '\\', bracketright: ']', asciicircum: '^', underscore: '_', grave: '`',
  braceleft: '{', bar: '|', braceright: '}', asciitilde: '~', quoteleft: '‘', quoteright: '’', quotedblleft: '“', quotedblright: '”', quotesinglbase: '‚', quotedblbase: '„', endash: '–', emdash: '—',
  bullet: '•', ellipsis: '…', periodcentered: '·', fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', copyright: '©', registered: '®', trademark: '™', degree: '°', section: '§', paragraph: '¶',
  sterling: '£', yen: '¥', Euro: '€', cent: '¢', multiply: '×', divide: '÷', plusminus: '±', germandbls: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', oslash: 'ø', Oslash: 'Ø', dotlessi: 'ı',
  guillemotleft: '«', guillemotright: '»', guilsinglleft: '‹', guilsinglright: '›', exclamdown: '¡', questiondown: '¿', nbspace: ' ', sfthyphen: '-', dagger: '†', daggerdbl: '‡', fraction: '/', mu: 'µ' }));
const ACCENT = new Map(Object.entries({ acute: '\u0301', grave: '\u0300', circumflex: '\u0302', dieresis: '\u0308', tilde: '\u0303', cedilla: '\u0327', ring: '\u030a', caron: '\u030c', macron: '\u0304' }));
function glyphChar(name) {
  const g = GLYPH.get(name); if (g !== undefined) return g;
  if (name.length === 1) return /[A-Za-z]/.test(name) ? name : '';
  if (name.length > 24) return '';
  let m = /^uni([0-9A-Fa-f]{4})/.exec(name) || /^u([0-9A-Fa-f]{4,6})$/.exec(name);
  if (m) { const n = parseInt(m[1], 16); return n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ''; }
  m = /^([A-Za-z])([a-z]{4,10})$/.exec(name);
  if (m && ACCENT.has(m[2])) return (m[1] + ACCENT.get(m[2])).normalize('NFC');
  return '';
}
// Letter widths of the two most common built-in fonts (codes 32 to 126), used only when a file gives no widths.
const HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const TIMES = [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921,
  722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333,
  444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541];

// ---------- reading the text of a dictionary (each helper makes one forward pass) ----------
function strEnd(d, i) { // end of the "(...)" string that starts at i
  let depth = 0, j = i; const n = d.length;
  while (j < n) { const x = d.charCodeAt(j); if (x === 0x5c) { j += 2; continue; } if (x === 0x28) depth++; else if (x === 0x29 && --depth <= 0) return j + 1; j++; }
  return n;
}
let REF_END = 0; // where the last reference read by refAt ended
function refAt(d, i) { // the object number when the text at i is "n g R", else -1
  const n = d.length; let j = i, v = 0, k = 0;
  while (j < n && k < 10 && DIG(d.charCodeAt(j))) { v = v * 10 + d.charCodeAt(j) - 48; j++; k++; }
  if (!k || !WS(d.charCodeAt(j))) return -1;
  while (j < n && WS(d.charCodeAt(j))) j++;
  k = 0; while (j < n && k < 6 && DIG(d.charCodeAt(j))) { j++; k++; }
  if (!k || !WS(d.charCodeAt(j))) return -1;
  while (j < n && WS(d.charCodeAt(j))) j++;
  if (d.charCodeAt(j) !== 0x52 || !END(d.charCodeAt(j + 1))) return -1;
  REF_END = j + 1; return v;
}
function valueEnd(d, i) { // end of the value (name, number, reference, string, array or dictionary) that starts at i
  const n = d.length, c = d.charCodeAt(i);
  if (c === 0x2f) { let j = i + 1; while (j < n && !END(d.charCodeAt(j))) j++; return j; }
  if (c === 0x28) return strEnd(d, i);
  if (c === 0x3c && d.charCodeAt(i + 1) !== 0x3c) { const e = d.indexOf('>', i + 1); return e < 0 ? n : e + 1; }
  if (c === 0x3c || c === 0x5b) {
    let depth = 0, j = i;
    while (j < n) {
      const x = d.charCodeAt(j);
      if (x === 0x28) { j = strEnd(d, j); continue; }
      if (x === 0x3c) { if (d.charCodeAt(j + 1) === 0x3c) { depth++; j += 2; } else { const e = d.indexOf('>', j + 1); j = e < 0 ? n : e + 1; } continue; }
      if (x === 0x3e) { if (d.charCodeAt(j + 1) === 0x3e) { j += 2; if (--depth <= 0) return j; } else j++; continue; }
      if (x === 0x5b) { depth++; j++; continue; }
      if (x === 0x5d) { j++; if (--depth <= 0) return j; continue; }
      j++;
    }
    return n;
  }
  if (refAt(d, i) >= 0) return REF_END;
  let j = i; while (j < n && !END(d.charCodeAt(j))) j++;
  return j > i ? j : i + 1;
}
function entries(d) { // the top-level keys of the first dictionary in d: key -> [where its value starts, where it ends]
  const m = new Map(), n = d.length; let i = d.indexOf('<<'); if (i < 0) return m; i += 2;
  while (i < n) {
    const c = d.charCodeAt(i);
    if (WS(c)) { i++; continue; }
    if (c === 0x3e) break;
    if (c !== 0x2f) { i = valueEnd(d, i); continue; }
    let j = i + 1; while (j < n && !END(d.charCodeAt(j))) j++;
    const key = d.slice(i + 1, j); i = j;
    while (i < n && WS(d.charCodeAt(i))) i++;
    if (i >= n) break;
    const e = valueEnd(d, i); if (!m.has(key)) m.set(key, [i, e]); i = e;
  }
  return m;
}
const view = (d) => ({ d, m: entries(d) });
function refsIn(t, max = 30000) { // every "n g R" in a text, in order
  const out = [], n = t.length; let i = 0;
  while (i < n && out.length < max) {
    if (DIG(t.charCodeAt(i))) { const r = refAt(t, i); if (r >= 0) { out.push(r); i = REF_END; } else { while (i < n && DIG(t.charCodeAt(i))) i++; } } else i++;
  }
  return out;
}
function numbersIn(t, max) { // every number in a text, in order ("[" and "]" are kept when brackets is asked for)
  const out = [], n = t.length; let i = 0;
  while (i < n && out.length < max) {
    const c = t.charCodeAt(i);
    if (DIG(c) || c === 0x2d || c === 0x2e || c === 0x2b) { let j = i + 1; while (j < n && j - i < 24 && (DIG(t.charCodeAt(j)) || t.charCodeAt(j) === 0x2e)) j++; const v = parseFloat(t.slice(i, j)); out.push(Number.isFinite(v) ? v : 0); i = j; }
    else { if (c === 0x5b || c === 0x5d) out.push(c === 0x5b ? '[' : ']'); i++; }
  }
  return out;
}

// ---------- unpacking ----------
function ascii85(d, max) {
  let out = Buffer.allocUnsafe(Math.min(max, Math.max(4096, d.length))), len = 0, t = 0, k = 0;
  const need = (n) => {
    if (len + n > max) throw new DocError('too-large');
    if (len + n > out.length) { const bigger = Buffer.allocUnsafe(Math.min(max, Math.max(out.length * 2, len + n))); out.copy(bigger, 0, 0, len); out = bigger; }
  };
  for (let i = 0; i < d.length; i++) {
    const c = d[i];
    if (c === 0x7e) break; // "~>" ends the data
    if (c === 0x7a && k === 0) { need(4); out[len++] = 0; out[len++] = 0; out[len++] = 0; out[len++] = 0; continue; }
    if (c < 0x21 || c > 0x75) continue;
    t = t * 85 + (c - 0x21); k++;
    if (k === 5) { need(4); out[len++] = (t >>> 24) & 255; out[len++] = (t >>> 16) & 255; out[len++] = (t >>> 8) & 255; out[len++] = t & 255; t = 0; k = 0; }
  }
  if (k > 1) { for (let j = k; j < 5; j++) t = t * 85 + 84; need(k - 1); for (let j = 0; j < k - 1; j++) out[len++] = (t >>> (24 - 8 * j)) & 255; }
  return out.subarray(0, len);
}
function lzw(d, max) { // the older packing used by PDFs from the 1990s and early 2000s
  let out = Buffer.allocUnsafe(Math.min(max, Math.max(4096, d.length * 4))), len = 0;
  const prefix = new Int32Array(4096), suffix = new Uint8Array(4096), size = new Int32Array(4096), stack = new Uint8Array(4096);
  for (let i = 0; i < 256; i++) { prefix[i] = -1; suffix[i] = i; size[i] = 1; }
  let next = 258, width = 9, prev = -1, acc = 0, bits = 0;
  for (let i = 0; i < d.length; i++) {
    acc = ((acc << 8) | d[i]) >>> 0; bits += 8;
    while (bits >= width) {
      const code = (acc >>> (bits - width)) & ((1 << width) - 1); bits -= width; acc &= (1 << bits) - 1;
      if (code === 257) return out.subarray(0, len);
      if (code === 256) { next = 258; width = 9; prev = -1; continue; }
      let cur = code, sp = 0;
      if (code >= next) { if (prev < 0 || code > next) return out.subarray(0, len); cur = prev; } // the one code that may not be in the table yet
      const n = size[cur] + (code >= next ? 1 : 0);
      if (len + n > max) throw new DocError('too-large');
      if (len + n > out.length) { const bigger = Buffer.allocUnsafe(Math.min(max, Math.max(out.length * 2, len + n))); out.copy(bigger, 0, 0, len); out = bigger; }
      while (cur >= 0 && sp < 4096) { stack[sp++] = suffix[cur]; cur = prefix[cur]; }
      const first = stack[sp - 1];
      while (sp > 0) out[len++] = stack[--sp];
      if (code >= next) out[len++] = first;
      if (prev >= 0 && next < 4096) { prefix[next] = prev; suffix[next] = first; size[next] = size[prev] + 1; next++; if (next + 1 >= (1 << width) && width < 12) width++; }
      prev = code;
    }
  }
  return out.subarray(0, len);
}
function unPredict(data, cols) { // undo the row filter some writers put on packed data (the PNG kind), one byte a sample
  const row = cols + 1, rows = Math.floor(data.length / row), out = Buffer.alloc(rows * cols);
  for (let r = 0; r < rows; r++) {
    const f = data[r * row], o = r * cols;
    for (let c = 0; c < cols; c++) {
      const x = data[r * row + 1 + c], left = c ? out[o + c - 1] : 0, up = r ? out[o - cols + c] : 0, ul = r && c ? out[o - cols + c - 1] : 0;
      let v = x;
      if (f === 1) v = x + left; else if (f === 2) v = x + up; else if (f === 3) v = x + ((left + up) >> 1);
      else if (f === 4) { const p = left + up - ul, pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - ul); v = x + (pa <= pb && pa <= pc ? left : pb <= pc ? up : ul); }
      out[o + c] = v & 255;
    }
  }
  return out;
}

// ---------- letter tables kept inside the file (ToUnicode) and widths ----------
function parseCMap(text, budget) {
  const map = new Map(); let pos = 0, work = 0; const MAXE = 200000, MAXW = 1500000; // MAXW: how many entries may be written in all, so repeated ranges cannot spin
  const u16 = (h) => { // "0041" or "D83DDE00" to a string
    if (h.length <= 2) { const v = parseInt(h, 16); return v > 0 ? String.fromCharCode(v) : ''; }
    let s = ''; for (let j = 0; j + 4 <= h.length && j < 96; j += 4) s += String.fromCharCode(parseInt(h.substr(j, 4), 16)); return s;
  };
  for (;;) {
    const a = text.indexOf('beginbf', pos); if (a < 0) break;
    const range = text.startsWith('range', a + 7), endTok = range ? 'endbfrange' : 'endbfchar';
    const b = text.indexOf(endTok, a), stop = b < 0 ? text.length : b;
    const toks = []; let i = a + (range ? 12 : 11);
    while (i < stop && toks.length < 400000) { // "<hex>", "[" and "]"
      const c = text.charCodeAt(i);
      if (c === 0x3c) { const e = text.indexOf('>', i + 1); if (e < 0 || e > stop) break; toks.push(text.slice(i + 1, Math.min(e, i + 200)).replace(/[^0-9a-fA-F]/g, '')); i = e + 1; }
      else if (c === 0x5b) { toks.push('['); i++; } else if (c === 0x5d) { toks.push(']'); i++; } else i++;
    }
    for (let k = 0; k < toks.length && map.size < MAXE && work < MAXW;) {
      budget.tick(); work++;
      if (!range) { const src = toks[k], dst = toks[k + 1]; if (dst === undefined || dst === '[' || dst === ']' || src === '[' || src === ']') { k++; continue; } map.set(parseInt(src, 16), u16(dst)); k += 2; continue; }
      const lo = parseInt(toks[k], 16), hi = parseInt(toks[k + 1], 16), d = toks[k + 2];
      if (d === undefined || !(lo >= 0) || !(hi >= lo)) { k++; continue; }
      if (d === '[') { let x = k + 3, code = lo; while (x < toks.length && toks[x] !== ']') { if (code <= hi && map.size < MAXE) map.set(code, u16(toks[x])); code++; x++; work++; } k = x + 1; continue; }
      const base = u16(d), head = base.slice(0, -1), last = base.charCodeAt(base.length - 1);
      for (let code = lo; code <= hi && code - lo < 65536 && map.size < MAXE && work < MAXW; code++, work++) map.set(code, head + String.fromCharCode((last + code - lo) & 0xffff));
      k += 3;
    }
    if (b < 0) break;
    pos = stop + endTok.length;
  }
  return map;
}
function parseW(t) { // the "/W" list of a font with two-byte codes: "c [w w w]" or "c1 c2 w"
  const map = new Map(), toks = numbersIn(t, 200000); let k = toks[0] === '[' ? 1 : 0, work = 0;
  while (k < toks.length && map.size < 70000 && work < 400000) {
    work++;
    const c1 = toks[k]; if (typeof c1 !== 'number') { k++; continue; }
    if (toks[k + 1] === '[') { let x = k + 2, code = c1; while (x < toks.length && toks[x] !== ']') { if (typeof toks[x] === 'number' && map.size < 70000) map.set(code, toks[x]); code++; x++; } k = x + 1; }
    else if (typeof toks[k + 1] === 'number' && typeof toks[k + 2] === 'number') { const c2 = toks[k + 1], w = toks[k + 2]; for (let code = c1; code <= c2 && code - c1 < 70000 && map.size < 70000 && work < 400000; code++, work++) map.set(code, w); k += 3; }
    else k++;
  }
  return map;
}

// Headings are often set with wide letter spacing ("C O N T E N T S"). A narrow gap is first written as a mark; here a run of four
// or more single letters joined only by such marks becomes one word again, and every other mark becomes a space. One forward pass.
const THIN = '\u0001';
const LETTER = /[\p{L}\p{N}]/u, isWs = (ch) => ch === ' ' || ch === '\n' || ch === '\t';
function joinSpaced(t) {
  if (t.indexOf(THIN) < 0) return t;
  const p = t.split(THIN), last = p.length - 1, sep = new Array(last).fill(' ');
  const tail = (x) => x.length > 0 && LETTER.test(x[x.length - 1]) && (x.length === 1 || isWs(x[x.length - 2]));
  const head = (x) => x.length > 0 && LETTER.test(x[0]) && (x.length === 1 || isWs(x[1]));
  const ok = (j) => tail(p[j]) && head(p[j + 1]);
  for (let j = 0; j < last;) {
    if (!ok(j)) { j++; continue; }
    let k = j; while (k + 1 < last && p[k + 1].length === 1 && ok(k + 1)) k++;
    if (k - j + 2 >= 4) for (let x = j; x <= k; x++) sep[x] = '';
    j = k + 1;
  }
  const out = [p[0]]; for (let j = 0; j < last; j++) out.push(sep[j], p[j + 1]);
  return out.join('');
}

// In Hindi, Bengali, Tamil and their sister scripts some vowel signs are drawn before the consonant they are read after. Text
// taken glyph by glyph therefore has them one place early; this moves each one back behind its consonant (with any joined
// consonants). Text a file states outright for a span is already in reading order, so its signs are hidden from this step.
const PRE = /[\u093f\u09bf\u09c7\u09c8\u0a3f\u0abf\u0b47\u0bc6-\u0bc8\u0d46-\u0d48\u0dd9\u0ddb]/, PRE_G = new RegExp(PRE.source, 'g');
const PRE_SWAP = /([\u093f\u09bf\u09c7\u09c8\u0a3f\u0abf\u0b47\u0bc6-\u0bc8\u0d46-\u0d48\u0dd9\u0ddb])(\p{Lo}[\u093c\u09bc\u0a3c\u0abc\u0b3c]?(?:[\u094d\u09cd\u0a4d\u0acd\u0b4d\u0bcd\u0d4d\u0dca]\p{Lo}[\u093c\u09bc\u0a3c\u0abc\u0b3c]?){0,3})/gu;
const HIDDEN = /[\ue000-\ue4ff]/, HIDDEN_G = /[\ue000-\ue4ff]/g;
const hide = (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x0900 + 0xe000), unhide = (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xe000 + 0x0900);

// Arabic and Hebrew are drawn from right to left, so a line read from left to right comes out backwards. This puts such a line
// back into reading order: right-to-left runs are turned round, and words in Latin letters and numbers inside them keep their own order.
const RTLCH = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, LTRCH = /[A-Za-z\u00c0-\u024f\u0370-\u052f\u0900-\u0dff\u3040-\u9fff]/, MARKCH = /\p{M}/u;
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' };
function logical(units) {
  const cells = [], fixed = []; let open = false; // a cell is one letter with the marks that follow it, or a group of letters that already has its own order
  for (const u of units) {
    if (u.whole) { cells.push(u.t); fixed.push(true); open = false; continue; }
    const t = u.t, at = u.atoms; let k = 0, i = 0;
    while (i < t.length) {
      if (at && k < at.length && at[k] === i) { cells.push(t.substr(i, at[k + 1])); fixed.push(true); i += at[k + 1]; k += 2; open = false; continue; }
      const cp = t.codePointAt(i), ch = String.fromCodePoint(cp); i += ch.length;
      if (open && MARKCH.test(ch)) cells[cells.length - 1] += ch; else { cells.push(ch); fixed.push(false); open = true; }
    }
  }
  const n = cells.length; let r = 0, l = 0;
  const kinds = cells.map((c) => { if (RTLCH.test(c)) { r += c.length; return 'R'; } if (c >= '0' && c <= '9') return 'D'; if (LTRCH.test(c)) { l += c.length; return 'L'; } return 'N'; });
  const OPEN = '([{<«', CLOSE = ')]}>»';
  const sound = (list, flip) => { let d = 0; for (const c of list) { const x = flip ? MIRROR[c] : c; if (OPEN.includes(x)) d++; else if (--d < 0) return false; } return true; };
  const turn = (from, to, res) => { // the cells from..to (inclusive), read from right to left
    let i = to; const at = [];
    while (i >= from) {
      if (kinds[i] === 'L' || kinds[i] === 'D') { // a left-to-right run keeps its own order: it reaches back to its first such cell, with the signs between
        let j = i, first = i; while (j >= from && kinds[j] !== 'R') { if (kinds[j] === 'L' || kinds[j] === 'D') first = j; j--; }
        for (let x = first; x <= i; x++) res.push(cells[x]);
        i = first - 1;
      } else { if (kinds[i] === 'N' && !fixed[i] && MIRROR[cells[i]]) at.push(res.length); res.push(cells[i]); i--; }
    }
    // Brackets: some writers record the sign as typed, others the shape as drawn. A closing bracket that comes before its
    // opening one shows the second kind, so the brackets of this run are swapped back.
    if (at.length) { const list = at.map((x) => res[x]); if (!sound(list, false) && sound(list, true)) for (const x of at) res[x] = MIRROR[res[x]]; }
  };
  const res = [], stop = (c) => c.length === 1 && '.!?:;،؛؟'.includes(c);
  let lo = 0, hi = n - 1; while (lo < n && !cells[lo].trim()) lo++; while (hi > lo && !cells[hi].trim()) hi--;
  // A paragraph written from right to left ends its sentences at the left edge. A full stop at the right edge instead means the
  // paragraph itself runs from left to right and only holds right-to-left words.
  if (r >= l && !(lo < n && stop(cells[hi]) && !stop(cells[lo]))) turn(0, n - 1, res);
  else {
    const own = r >= l; // in such a paragraph a number beside right-to-left words belongs to them
    const next = new Array(n + 1); next[n] = 'L'; for (let i = n - 1; i >= 0; i--) next[i] = kinds[i] === 'R' || kinds[i] === 'L' ? kinds[i] : next[i + 1];
    let i = 0;
    while (i < n) {
      if (!(kinds[i] === 'R' || (own && kinds[i] === 'D' && next[i] === 'R'))) { res.push(cells[i]); i++; continue; }
      let j = i, end = i; while (j < n && kinds[j] !== 'L') { if (kinds[j] === 'R' || (own && kinds[j] === 'D')) end = j; j++; }
      turn(i, end, res); i = end + 1;
    }
  }
  return res.join('').replace(/[\ufb50-\ufdff\ufe70-\ufefc]+/g, (m) => m.normalize('NFKC'));
}
function pdfString(b) { // the bytes of a text string: two-byte letters when it starts with FE FF, else one byte a letter
  let s = '';
  if (b[0] === 0xfe && b[1] === 0xff) { for (let i = 2; i + 1 < b.length && i < 8192; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1]); return s; }
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return Buffer.from(b.slice(3, 8192)).toString('utf8');
  const t = baseTable('win'); for (let i = 0; i < b.length && i < 8192; i++) s += t[b[i]]; return s;
}
const LEN = /\/Length\s{1,8}(\d{1,10})\b(?!\s{1,8}\d{1,6}\s{1,8}R)/, TYPE = /\/Type\s{0,8}\/(\w{1,20})/;
const OBJ_TEXT = 262144; // how much of one object's text is looked at
const MARK = {}; // marks where an array starts on the stack of values
const IDENT = [1, 0, 0, 1, 0, 0];
const mul = (m, c) => [m[0] * c[0] + m[1] * c[2], m[0] * c[1] + m[1] * c[3], m[2] * c[0] + m[3] * c[2], m[2] * c[1] + m[3] * c[3], m[4] * c[0] + m[5] * c[2] + c[4], m[4] * c[1] + m[5] * c[3] + c[5]];

export function pdfText(buf, budget, cap = 400000) {
  const n = buf.length; if (n < 16) throw new DocError('bad');
  const S = (a, b) => buf.toString('latin1', a < 0 ? 0 : a, b > n ? n : b);
  const objs = new Map(); // object number -> { a, b: its dictionary text; s, e: its stream data; t: a hint of its /Type; m: when it sits inside an object stream }

  // ---- 1. find every object, moving forward only
  {
    let pos = 0, nextStream = -2;
    const findStream = (from) => { if (nextStream === -1) return -1; if (nextStream < from) nextStream = buf.indexOf('stream', from, 'latin1'); return nextStream; };
    while (pos < n) {
      const k = buf.indexOf(' obj', pos, 'latin1'); if (k < 0) break;
      budget.tick();
      let g = k - 1; while (g >= 0 && k - g <= 6 && DIG(buf[g])) g--;
      if (g === k - 1 || g < 0 || !WS(buf[g])) { pos = k + 4; continue; }
      let o = g - 1; while (o >= 0 && g - o <= 11 && DIG(buf[o])) o--;
      const body = k + 4;
      if (o === g - 1 || (o >= 0 && !WS(buf[o]) && !DELIM(buf[o])) || (body < n && !WS(buf[body]) && !DELIM(buf[body]))) { pos = body; continue; }
      const num = parseInt(S(o + 1, g), 10);
      let end = buf.indexOf('endobj', body, 'latin1'); if (end < 0) end = n;
      const rec = { a: body, b: end, s: -1, e: -1, t: '' };
      let st = findStream(body);
      while (st >= 0 && st < end) { // the real "stream" keyword follows ">>"
        let q = st - 1; while (q > body && WS(buf[q])) q--;
        if (buf[q] === 0x3e && buf[q - 1] === 0x3e) break;
        nextStream = buf.indexOf('stream', st + 6, 'latin1'); st = nextStream;
      }
      if (st >= 0 && st < end) {
        let ds = st + 6; if (buf[ds] === 0x0d) ds++; if (buf[ds] === 0x0a) ds++;
        rec.b = st;
        const m = LEN.exec(S(body, Math.min(st, body + 65536)));
        let de = -1;
        if (m) { const t = ds + Number(m[1]); if (t <= n) { let u = t; while (u < n && u - t < 4 && WS(buf[u])) u++; if (S(u, u + 9) === 'endstream') de = t; } }
        if (de < 0) { const es = buf.indexOf('endstream', ds, 'latin1'); de = es < 0 ? n : es; }
        rec.s = ds; rec.e = de;
        const eo = buf.indexOf('endobj', de, 'latin1'); pos = eo < 0 ? n : eo + 6;
      } else pos = end >= n ? n : end + 6;
      const tm = TYPE.exec(S(rec.a, Math.min(rec.b, rec.a + 2048))); if (tm) rec.t = tm[1];
      objs.set(num, rec);
      if (objs.size > 400000) break;
    }
  }
  if (!objs.size) throw new DocError('bad');

  // ---- the text of an object's dictionary, kept in a cache with a size limit
  const dcache = new Map(); let dchars = 0;
  function dictOf(num) {
    const hit = dcache.get(num); if (hit !== undefined) return hit;
    const r = objs.get(num); let d = '';
    if (r) d = r.m ? r.m.data.toString('latin1', r.m.off, Math.min(r.m.end, r.m.off + OBJ_TEXT)) : S(r.a, Math.min(r.b, r.a + OBJ_TEXT));
    if (dchars + d.length <= 6_000_000) { dcache.set(num, d); dchars += d.length; }
    return d;
  }
  const vcache = new Map();
  function viewOf(num) {
    let v = vcache.get(num); if (v) return v;
    v = view(dictOf(num)); if (vcache.size < 30000 && dcache.has(num)) vcache.set(num, v);
    return v;
  }
  const raw = (v, k) => { const e = v.m.get(k); return e ? v.d.slice(e[0], e[1]) : ''; };
  const ref = (v, k) => { const e = v.m.get(k); return e ? refAt(v.d, e[0]) : -1; };
  const nam = (v, k) => { const e = v.m.get(k); return e && v.d.charCodeAt(e[0]) === 0x2f ? v.d.slice(e[0] + 1, e[1]) : ''; };
  const val = (v, k) => { const e = v.m.get(k); if (!e) return ''; const r = refAt(v.d, e[0]); return r >= 0 ? dictOf(r) : v.d.slice(e[0], e[1]); }; // the value itself, following one reference
  const num = (v, k) => parseFloat(val(v, k));

  // ---- unpack a stream. The budget is charged once for each stream; a small cache serves repeated use (a letterhead on every page).
  let partial = false; const scache = new Map(); let sbytes = 0;
  function streamData(id) {
    const hit = scache.get(id); if (hit !== undefined) return hit;
    const r = objs.get(id); if (!r || r.s < 0) return null;
    budget.check();
    let data = buf.subarray(r.s, r.e); const v = viewOf(id);
    const ft = val(v, 'Filter'), filters = ft ? (ft.trimStart()[0] === '/' ? [ft.trim().slice(1)] : ft.split('/').slice(1, 9).map((x) => x.replace(/[^A-Za-z0-9]/g, ''))) : [];
    for (const name of filters) {
      const room = budget.room(); if (room <= 0) throw new DocError('too-large');
      try {
        if (name === 'FlateDecode' || name === 'Fl') data = zlib.inflateSync(data, { maxOutputLength: room, finishFlush: zlib.constants.Z_SYNC_FLUSH });
        else if (name === 'LZWDecode' || name === 'LZW') data = lzw(data, room);
        else if (name === 'ASCIIHexDecode' || name === 'AHx') data = Buffer.from(data.toString('latin1').replace(/[^0-9a-fA-F]/g, ''), 'hex');
        else if (name === 'ASCII85Decode' || name === 'A85') data = ascii85(data, room);
        else { if (scache.size < 20000) scache.set(id, null); return null; } // pictures and other packed data: no text there
      } catch (e) { if (e instanceof DocError || (e && e.code === 'ERR_BUFFER_TOO_LARGE')) partial = true; if (scache.size < 20000) scache.set(id, null); return null; }
      budget.spend(data.length);
    }
    const dp = val(v, 'DecodeParms');
    if (dp && filters.length) { const pv = view(dp), pred = num(pv, 'Predictor'), cols = num(pv, 'Columns') || 1; if (pred >= 10 && cols > 0 && cols < 100000 && data.length < budget.room()) { data = unPredict(data, cols); budget.spend(data.length); } }
    if (sbytes + data.length <= 8_000_000 && scache.size < 20000) { scache.set(id, data); sbytes += data.length; }
    return data;
  }

  // ---- 2. is the file locked, and where does the page tree start?
  let root = -1, locked = false;
  const trailer = (d) => { const m = entries(d); if (m.has('Encrypt')) locked = true; const e = m.get('Root'); if (e) { const r = refAt(d, e[0]); if (r >= 0) root = r; } };
  for (let p = buf.indexOf('trailer', 0, 'latin1'); p >= 0; p = buf.indexOf('trailer', p + 7, 'latin1')) { trailer(S(p + 7, p + 7 + 8192)); budget.tick(); }
  for (const [id, r] of objs) if (r.t === 'XRef') trailer(dictOf(id));
  if (locked) return { text: '', note: 'This PDF is locked by its author, so its text cannot be read here. Send an unlocked copy, or paste the text.', pages: 0, read: 0, locked: true };

  // ---- 3. open object streams (newer PDFs keep pages, fonts and resources inside them)
  for (const [id, r] of [...objs].filter((x) => x[1].t === 'ObjStm' && x[1].s >= 0).sort((x, y) => x[1].a - y[1].a)) {
    budget.check();
    const v = viewOf(id), count = Math.min(num(v, 'N') || 0, 200000), first = num(v, 'First') || 0; if (!count || !first) continue;
    const data = streamData(id); if (!data || first > data.length) continue;
    const head = numbersIn(data.toString('latin1', 0, Math.min(first, 3_000_000)), count * 2);
    for (let i = 0; i + 1 < head.length; i += 2) {
      const on = head[i], off = first + head[i + 1], nx = i + 3 < head.length ? first + head[i + 3] : data.length;
      if (typeof on !== 'number' || typeof head[i + 1] !== 'number' || !(on >= 0) || !(off >= first) || off >= data.length) continue;
      const old = objs.get(on); if (old && !old.m && old.a > r.a) continue; // a later plain copy of the object wins
      objs.set(on, { a: r.a, b: r.a, s: -1, e: -1, t: undefined, m: { data, off, end: nx > off ? Math.min(nx, data.length) : data.length } });
      dcache.delete(on); vcache.delete(on); budget.tick();
    }
  }
  const typeOf = (id) => { const r = objs.get(id); if (!r) return ''; if (r.t === undefined) { budget.tick(); const m = TYPE.exec(dictOf(id).slice(0, 2048)); r.t = m ? m[1] : ''; } return r.t; };

  // ---- 4. fonts
  const fonts = new Map();
  function fontOf(spec) {
    const id = typeof spec === 'number' ? spec : -1;
    if (id >= 0) { const f = fonts.get(id); if (f) return f; }
    budget.check();
    const v = id >= 0 ? viewOf(id) : view(spec), sub = nam(v, 'Subtype'), bf = nam(v, 'BaseFont');
    const f = { two: sub === 'Type0', map: null, table: null, w: null, wmap: null, dw: 1000, known: true };
    const tu = ref(v, 'ToUnicode');
    if (tu >= 0) { const data = streamData(tu); if (data) { const cm = parseCMap(data.toString('latin1', 0, 3_000_000), budget); if (cm.size) f.map = cm; } }
    if (f.two) {
      const dref = refsIn(val(v, 'DescendantFonts'), 1)[0], dv = dref !== undefined ? viewOf(dref) : view(val(v, 'DescendantFonts'));
      const dw = num(dv, 'DW'); if (dw >= 0) f.dw = dw;
      const wt = val(dv, 'W'); if (wt) f.wmap = parseW(wt);
      if (!f.map) f.known = false; // two-byte codes with no letter table in the file
    } else {
      let base = sub === 'Type1' || sub === 'MMType1' ? 'std' : 'win', diff = '';
      const enc = (x) => (x === 'MacRomanEncoding' ? 'mac' : x === 'StandardEncoding' ? 'std' : x === 'WinAnsiEncoding' ? 'win' : base);
      const et = val(v, 'Encoding').trim();
      if (et[0] === '/') base = enc(et.slice(1));
      else if (et) { const ev = view(et), be = nam(ev, 'BaseEncoding'); if (be) base = enc(be); diff = val(ev, 'Differences'); }
      if (/Symbol|Dingbat|Wingding|Webding/i.test(bf.slice(0, 80)) && !diff) { if (!f.map) f.known = false; }
      f.table = baseTable(base);
      if (diff) {
        f.table = f.table.slice(); let code = 0, i = diff.indexOf('[') + 1; const dn = Math.min(diff.length, 60000);
        while (i < dn) { // numbers set the next code, names fill codes one after another
          const c = diff.charCodeAt(i);
          if (c === 0x2f) { let j = i + 1; while (j < dn && !END(diff.charCodeAt(j))) j++; if (code < 256) f.table[code] = glyphChar(diff.slice(i + 1, j)); code++; i = j; }
          else if (DIG(c)) { let j = i, x = 0; while (j < dn && j - i < 6 && DIG(diff.charCodeAt(j))) { x = x * 10 + diff.charCodeAt(j) - 48; j++; } code = x; i = j; }
          else if (c === 0x5d) break; else i++;
        }
      }
      f.w = new Float64Array(256).fill(500);
      const std = /Times|Serif|Roman|Georgia|Garamond|Cambria/i.test(bf.slice(0, 80)) ? TIMES : HELV, mono = /Courier|Mono|Consolas/i.test(bf.slice(0, 80));
      for (let b = 32; b < 127; b++) f.w[b] = mono ? 600 : std[b - 32];
      const wt = val(v, 'Widths'), fc = num(v, 'FirstChar');
      if (wt && fc >= 0) {
        let scale = 1; if (sub === 'Type3') { const fm = numbersIn(val(v, 'FontMatrix'), 8).filter((x) => typeof x === 'number'); if (fm[0] > 0) scale = fm[0] * 1000; }
        const ws = numbersIn(wt, 300); let c = fc;
        for (const x of ws) { if (typeof x !== 'number') continue; if (c < 256 && x > 0) f.w[c] = x * scale; c++; }
      }
    }
    if (id >= 0 && fonts.size < 4000) fonts.set(id, f);
    return f;
  }

  // ---- 5. pages in reading order, each with the fonts and forms it may use
  const rcache = new Map();
  function resView(t) {
    const v = view(t), out = { fonts: new Map(), xobj: new Map() };
    for (const [k, target] of [['Font', out.fonts], ['XObject', out.xobj]]) {
      const ft = val(v, k); if (!ft) continue; const fv = view(ft);
      for (const [name, e] of fv.m) {
        const r = refAt(fv.d, e[0]);
        if (r >= 0) target.set(name, r); else if (k === 'Font' && fv.d.charCodeAt(e[0]) === 0x3c) target.set(name, fv.d.slice(e[0], e[1]));
        if (target.size >= 6000) break;
      }
    }
    return out;
  }
  function resOf(v, inherited) {
    const e = v.m.get('Resources'); if (!e) return inherited;
    const r = refAt(v.d, e[0]);
    if (r < 0) return resView(v.d.slice(e[0], e[1]));
    let x = rcache.get(r); if (!x) { x = resView(dictOf(r)); if (rcache.size < 4000) rcache.set(r, x); } return x;
  }
  const NONE = { fonts: new Map(), xobj: new Map() }, MAXP = 4000, pages = [];
  {
    if (root < 0) { let at = -1; for (const [id, r] of objs) if (typeOf(id) === 'Catalog' && r.a >= at) { const p = ref(viewOf(id), 'Pages'); if (p >= 0) { root = id; at = r.a; } } }
    const top = root >= 0 ? ref(viewOf(root), 'Pages') : -1;
    const seen = new Set(), todo = top >= 0 ? [[top, NONE]] : [];
    while (todo.length && pages.length < MAXP && seen.size < 80000) {
      const [id, inh] = todo.pop(); if (seen.has(id)) continue; seen.add(id); budget.tick();
      const v = viewOf(id); if (!v.m.size) continue;
      const res = resOf(v, inh), kt = val(v, 'Kids');
      if (kt) { const kids = refsIn(kt); for (let i = kids.length - 1; i >= 0; i--) todo.push([kids[i], res]); }
      else if (v.m.has('Contents')) pages.push({ id, res });
    }
    if (!pages.length) { // a damaged page tree: take every page object in the order of its number
      const ids = []; for (const id of objs.keys()) { if (typeOf(id) === 'Page') ids.push(id); if (ids.length >= MAXP) break; }
      for (const id of ids.sort((x, y) => x - y)) { const v = viewOf(id); pages.push({ id, res: resOf(v, NONE) || NONE }); }
    }
    if (!pages.length) { // no page list at all (a file cut short): every stream that holds drawn text is taken, in file order
      for (const [id, r] of objs) { if (pages.length >= 2000) break; if (r.s >= 0 && !typeOf(id) && !viewOf(id).m.has('Subtype') && !viewOf(id).m.has('Length1')) pages.push({ id, res: NONE, loose: true }); }
    }
  }
  function contentsOf(v) {
    const e = v.m.get('Contents'); if (!e) return [];
    const r = refAt(v.d, e[0]);
    if (r < 0) return refsIn(v.d.slice(e[0], e[1]), 400);
    const o = objs.get(r); return o && o.s >= 0 ? [r] : refsIn(dictOf(r), 400);
  }

  // ---- 6. read the text operators of each page
  // Text is gathered piece by piece. Pieces that follow one another on the same baseline form a line; a line is put in order from
  // left to right before it is written, because some writers draw the spaces or the small raised figures of a line separately.
  const out = collector(cap); let shown = 0, missed = 0, formRuns = 0, wrote = false, gapBefore = false;
  let line = [], lu = 1, lv = 0, lc = 0, lh = 12, last = null; // the line being gathered; "last" is the line written before it
  const flush = () => {
    if (!line.length) return;
    const ux = lu, uy = lv, H0 = lh, across = lc; let rtl = false;
    line.sort((p, q) => p.a - q.a);
    const units = []; let prev = null, maxE = -Infinity, tail = '';
    for (const p of line) {
      if (prev) {
        const H = Math.max(p.h, prev.h), gap = p.a - maxE;
        if (p.s === prev.s && Math.abs(p.a - prev.a) < 0.2 * H && p.s.trim()) continue; // the same text drawn twice (a bold or shadow effect)
        if (gap > H) units.push({ t: '\t' });
        else if (tail !== ' ' && p.s[0] !== ' ') { if (gap > 0.6 * H) units.push({ t: ' ' }); else if (gap > 0.16 * Math.min(p.h, prev.h)) units.push({ t: THIN }); }
      }
      units.push(p.whole ? { t: p.s, whole: true } : { t: p.s, atoms: p.atoms }); tail = p.s[p.s.length - 1];
      if (!rtl && RTLCH.test(p.s)) rtl = true;
      prev = p; if (p.e > maxE) maxE = p.e;
    }
    line = [];
    let text = rtl ? logical(units) : units.map((u) => (u.whole && PRE.test(u.t) ? u.t.replace(PRE_G, hide) : u.t)).join('');
    if (!rtl && PRE.test(text)) text = text.replace(PRE_SWAP, '$2$1').normalize('NFC');
    if (!rtl && HIDDEN.test(text)) text = text.replace(HIDDEN_G, unhide);
    if (!text.trim()) return;
    let sep = '';
    if (wrote) sep = gapBefore || !last || ux * last.ux + uy * last.uy < 0.9 || Math.abs(across - last.c) > 1.7 * Math.max(H0, last.h) ? (gapBefore || (last && ux * last.ux + uy * last.uy >= 0.9) ? '\n\n' : '\n') : '\n';
    out.push(sep + text); wrote = true; gapBefore = false; shown += text.length; last = { ux, uy, c: across, h: H0 };
  };
  const piece = (s, X, Y, ux, uy, h, adv, whole, atoms) => { // one run of letters: where it starts, which way it runs, how tall it is and how far it goes
    const c = -X * uy + Y * ux;
    if (line.length && (ux * lu + uy * lv < 0.9 || Math.abs(c - lc) > 0.5 * Math.max(h, lh) || line.length >= 20000)) flush();
    if (!line.length) { lu = ux; lv = uy; lc = c; lh = h; } else if (h > lh) lh = h;
    const a = X * lu + Y * lv; line.push({ s, a, e: a + adv, h, whole, atoms });
  };
  function run(data, res, depth, g0) {
    const d = data, len = d.length; let i = 0; const st = [], saved = [];
    let g = g0; // { ctm, font, size, tc, tw, hs, tl }
    let tm = IDENT.slice(), tlm = IDENT.slice();
    const marks = []; let actual = null; // a span may carry the real text for the glyphs drawn inside it (used for Indian and other joined scripts)
    const show = (bytes) => {
      const f = g.font, k = (g.size * g.hs) / 1000; let s = '', tx = 0, atoms = null;
      if (f && f.two) {
        for (let x = 0; x + 1 < bytes.length; x += 2) {
          const c = (bytes[x] << 8) | bytes[x + 1], u = f.map ? f.map.get(c) : undefined;
          if (u !== undefined) { if (u.length > 1 && RTLCH.test(u)) (atoms || (atoms = [])).push(s.length, u.length); s += u; } else missed++;
          const w = f.wmap ? f.wmap.get(c) : undefined; tx += (w === undefined ? f.dw : w) * k + g.tc * g.hs;
        }
      } else {
        const table = f && f.table ? f.table : baseTable('win'), w = f && f.w, known = !f || f.known;
        for (let x = 0; x < bytes.length; x++) {
          const b = bytes[x]; let u = f && f.map ? f.map.get(b) : undefined;
          if (u === undefined) { if (known) u = table[b]; else { missed++; u = ''; } }
          else if (u.length > 1 && RTLCH.test(u)) (atoms || (atoms = [])).push(s.length, u.length);
          s += u; tx += (w ? w[b] : 500) * k + g.tc * g.hs + (b === 32 ? g.tw * g.hs : 0);
        }
      }
      let whole = false; if (actual !== null) { s = actual; actual = ''; whole = true; atoms = null; }
      const c = g.ctm, a = tm[0] * c[0] + tm[1] * c[2], b = tm[0] * c[1] + tm[1] * c[3], sx = Math.hypot(a, b) || 1;
      const sy = Math.hypot(tm[2] * c[0] + tm[3] * c[2], tm[2] * c[1] + tm[3] * c[3]) || 1;
      const X = tm[4] * c[0] + tm[5] * c[2] + c[4], Y = tm[4] * c[1] + tm[5] * c[3] + c[5], h = Math.max(0.5, g.size * sy);
      if (s) piece(s, X, Y, a / sx, b / sx, h, tx * sx, whole, atoms);
      else if (line.length && (a / sx) * lu + (b / sx) * lv >= 0.9 && Math.abs(-X * lv + Y * lu - lc) <= 0.5 * Math.max(h, lh)) { // glyphs that add no letters of their own still take up room on the line
        const p = line[line.length - 1], e = X * lu + Y * lv + tx * sx; if (e > p.e) p.e = e;
      }
      tm[4] += tx * tm[0]; tm[5] += tx * tm[1];
    };
    const td = (x, y) => { tlm[4] += x * tlm[0] + y * tlm[2]; tlm[5] += x * tlm[1] + y * tlm[3]; tm = tlm.slice(); };
    let steps = 0; budget.check();
    while (i < len && !out.full) {
      const c = d[i];
      if ((++steps & 4095) === 0) { budget.check(); if (st.length > 40000) st.length = 0; }
      if (WS(c)) { i++; continue; }
      if (c === 0x25) { while (i < len && d[i] !== 0x0a && d[i] !== 0x0d) i++; continue; }
      if (c === 0x28) { // (text)
        const b = []; let depthP = 1; i++;
        while (i < len) {
          let x = d[i++];
          if (x === 0x5c) {
            x = d[i++];
            if (x === 0x6e) x = 10; else if (x === 0x72) x = 13; else if (x === 0x74) x = 9; else if (x === 0x62) x = 8; else if (x === 0x66) x = 12;
            else if (x >= 0x30 && x <= 0x37) { let v = x - 0x30; if (d[i] >= 0x30 && d[i] <= 0x37) { v = v * 8 + d[i++] - 0x30; if (d[i] >= 0x30 && d[i] <= 0x37) v = v * 8 + d[i++] - 0x30; } x = v & 255; }
            else if (x === 0x0d) { if (d[i] === 0x0a) i++; continue; } else if (x === 0x0a || x === undefined) continue;
          } else if (x === 0x28) depthP++;
          else if (x === 0x29 && --depthP === 0) break;
          if (b.length < 65536) b.push(x);
        }
        st.push(b); continue;
      }
      if (c === 0x3c) {
        if (d[i + 1] === 0x3c) { i += 2; continue; }
        const b = []; let hi = -1; i++;
        while (i < len && d[i] !== 0x3e) { const x = d[i++], v = x >= 0x30 && x <= 0x39 ? x - 0x30 : x >= 0x41 && x <= 0x46 ? x - 55 : x >= 0x61 && x <= 0x66 ? x - 87 : -1; if (v < 0) continue; if (hi < 0) hi = v; else { if (b.length < 65536) b.push(hi * 16 + v); hi = -1; } }
        if (hi >= 0) b.push(hi * 16); i++; st.push(b); continue;
      }
      if (c === 0x3e) { i += d[i + 1] === 0x3e ? 2 : 1; continue; }
      if (c === 0x5b) { st.push(MARK); i++; continue; }
      if (c === 0x5d) { const a = []; while (st.length && st[st.length - 1] !== MARK) a.push(st.pop()); st.pop(); a.reverse(); st.push({ arr: a }); i++; continue; }
      if (c === 0x2f) { let j = i + 1; while (j < len && j - i < 128 && !WS(d[j]) && !DELIM(d[j])) j++; st.push({ name: d.toString('latin1', i + 1, j) }); i = j; continue; }
      if (DIG(c) || c === 0x2d || c === 0x2b || c === 0x2e) { let j = i + 1; while (j < len && j - i < 40 && (DIG(d[j]) || d[j] === 0x2e || d[j] === 0x2d)) j++; const v = parseFloat(d.toString('latin1', i, j)); st.push(Number.isFinite(v) ? v : 0); i = j; continue; }
      let j = i; while (j < len && j - i < 40 && !WS(d[j]) && !DELIM(d[j])) j++;
      if (j === i) { i++; continue; }
      const op = d.toString('latin1', i, j); i = j;
      const top = st.length, N = (k) => { const v = st[top - k]; return typeof v === 'number' ? v : 0; };
      switch (op) {
        case 'BT': tm = IDENT.slice(); tlm = IDENT.slice(); break;
        case 'Tf': { const nm = st[top - 2], fn = nm && nm.name !== undefined ? res.fonts.get(nm.name) : undefined; g.font = fn !== undefined ? fontOf(fn) : null; g.size = Math.abs(N(1)) || 1; break; }
        case 'Td': td(N(2), N(1)); break;
        case 'TD': g.tl = -N(1); td(N(2), N(1)); break;
        case 'Tm': tlm = [N(6), N(5), N(4), N(3), N(2), N(1)]; tm = tlm.slice(); break;
        case 'T*': td(0, -g.tl); break;
        case 'TL': g.tl = N(1); break;
        case 'Tc': g.tc = N(1); break;
        case 'Tw': g.tw = N(1); break;
        case 'Tz': g.hs = (N(1) || 100) / 100; break;
        case 'Tj': { const s = st[top - 1]; if (Array.isArray(s)) show(s); break; }
        case "'": { td(0, -g.tl); const s = st[top - 1]; if (Array.isArray(s)) show(s); break; }
        case '"': { g.tw = N(3); g.tc = N(2); td(0, -g.tl); const s = st[top - 1]; if (Array.isArray(s)) show(s); break; }
        case 'TJ': { const a = st[top - 1]; if (a && a.arr) for (const x of a.arr) { if (Array.isArray(x)) show(x); else if (typeof x === 'number') { const t = (-x / 1000) * g.size * g.hs; tm[4] += t * tm[0]; tm[5] += t * tm[1]; } } break; }
        case 'BDC': case 'BMC': {
          let text = null;
          if (op === 'BDC' && actual === null) for (let k = 0; k + 1 < top; k++) if (st[k] && st[k].name === 'ActualText' && Array.isArray(st[k + 1])) { text = pdfString(st[k + 1]); break; }
          if (marks.length < 256) { marks.push(text !== null); if (text !== null) actual = text; }
          break;
        }
        case 'EMC': if (marks.pop() === true) actual = null; break;
        case 'cm': g.ctm = mul([N(6), N(5), N(4), N(3), N(2), N(1)], g.ctm); break;
        case 'q': if (saved.length < 64) saved.push({ ...g }); break;
        case 'Q': if (saved.length) g = saved.pop(); break;
        case 'Do': {
          const nm = st[top - 1], xn = nm && nm.name !== undefined ? res.xobj.get(nm.name) : undefined;
          if (xn === undefined || depth >= 4 || formRuns >= 3000) break;
          const xv = viewOf(xn); if (nam(xv, 'Subtype') !== 'Form') break;
          formRuns++; const data2 = streamData(xn); if (!data2) break;
          const fm = numbersIn(val(xv, 'Matrix'), 8).filter((x) => typeof x === 'number');
          run(data2, resOf(xv, res) || res, depth + 1, { ...g, ctm: fm.length === 6 ? mul(fm, g.ctm) : g.ctm });
          break;
        }
        case 'ID': { let p = i; for (;;) { p = d.indexOf('EI', p, 'latin1'); if (p < 0) { i = len; break; } if (WS(d[p - 1]) && (p + 2 >= len || WS(d[p + 2]))) { i = p + 2; break; } p += 2; } break; }
        default: break;
      }
      st.length = 0;
      budget.tick();
    }
  }
  let read = 0;
  try {
    for (const p of pages) {
      if (out.full) { partial = true; break; }
      budget.check();
      const list = p.loose ? [p.id] : contentsOf(viewOf(p.id)), parts = [];
      for (const cn of list) { const data = streamData(cn); if (data) parts.push(data, Buffer.from('\n')); }
      if (!parts.length) continue;
      if (p.loose && !(parts[0].includes('BT') && (parts[0].includes('Tj') || parts[0].includes('TJ')))) continue;
      last = null; gapBefore = true;
      run(parts.length === 2 ? parts[0] : Buffer.concat(parts), p.res || NONE, 0, { ctm: IDENT, font: null, size: 12, tc: 0, tw: 0, hs: 1, tl: 0 });
      flush();
      read++;
    }
  } catch (e) { if (!(e instanceof DocError) || !shown) throw e; partial = true; line = []; }
  const text = tidy(joinSpaced(out.text()).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''));
  let note = '';
  if (!text) note = missed > 20 ? 'This PDF does not carry the letters needed to read its text. Send a Word or text copy.' : 'No text was found in this PDF. It may be pictures of pages (a scan). Send a Word or text copy.';
  else if (partial || read < pages.length) note = 'This PDF is long, so only the first part was read.';
  else if (missed > shown) note = 'Some of the text in this PDF could not be turned into letters.';
  return { text, note, pages: pages.length, read };
}
