// Ajan SNS: scanners for text, HTML and XML. Our own code, no outside service.
// Rule for this file: time taken is in proportion to the size of the input, whatever the input holds.
// Every loop moves forward on each step, a search that fails once is never repeated, and no regular
// expression here can re-read long text. A file made to be slow or huge is stopped by the budget below.

export class DocError extends Error {
  constructor(code) { super(code); this.code = code; } // code: 'bad' | 'too-large' | 'too-slow' | 'locked' | 'empty'
}

// Keeps a worker thread to a share of one processor. Call the function it returns every now and then: after each stretch of
// work it rests long enough to keep to the share. A share of 0, or of 1 and more, means no resting at all.
// Never use it on the thread that serves the pages: a rest there would stop them.
// Its "settle" is for the end of a piece of work: it rests for whatever is still owed, so that the share also holds for
// work that never paused on the way (one long step, or many short requests one after the other).
export function makePacer(share) {
  const on = share > 0 && share < 1, cell = on ? new Int32Array(new SharedArrayBuffer(4)) : null;
  let from = performance.now(), start = from, rested = 0;
  const sleep = (ms) => { if (ms >= 1) { const t = performance.now(); Atomics.wait(cell, 0, 0, ms); rested += performance.now() - t; } };
  const pace = () => { if (!on) return; const ran = performance.now() - from; if (ran < 5) return; sleep(Math.min(400, (ran * (1 - share)) / share)); from = performance.now(); };
  pace.settle = (most = 1000) => { if (!on) return 0; const owed = ((performance.now() - start - rested) * (1 - share)) / share - rested; sleep(Math.min(most, owed)); from = start = performance.now(); rested = 0; return Math.max(0, owed); };
  return pace;
}

// One budget per request: how much unpacked data, how much text and how much time all documents together may use.
// "pace" (optional) is the share of one processor the work may take, see makePacer; the time limit counts the rests too.
// A pacer that is already running can be given instead, as "pacer".
export function makeBudget(o = {}) {
  const pace = o.pacer || makePacer(o.pace);
  const b = {
    unpackLeft: o.unpack ?? 24_000_000, // bytes of unpacked (inflated) data, all files together
    perEntry: o.perEntry ?? 12_000_000, // bytes of one unpacked part
    textLeft: o.text ?? 1_200_000, // characters of text kept, all files together
    perDoc: o.perDoc ?? 400_000, // characters of text kept from one file
    until: Date.now() + (o.ms ?? 2500), // the moment the work must be finished
    ticks: 0,
    spend(n) { b.unpackLeft -= n; if (b.unpackLeft < 0) throw new DocError('too-large'); },
    room() { return Math.max(0, Math.min(b.perEntry, b.unpackLeft)); },
    check() { if (Date.now() > b.until) throw new DocError('too-slow'); pace(); },
    pace, // for a loop that keeps its own eye on the time: the rest without the check
    tick() { if ((++b.ticks & 1023) === 0) b.check(); },
  };
  return b;
}

const NAMED = new Map(Object.entries({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™', deg: '°', euro: '€', pound: '£', times: '×' }));
export function decodeEntities(s) {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]{2,8});/g, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 8 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ';
    }
    const v = NAMED.get(e); return v === undefined ? m : v;
  });
}

// Whitespace tidy-up. Tabs are kept, because a tab separates the cells of a table row. Each pattern is one character class
// (or has a fixed length), so none can re-read a long run.
export function tidy(s) {
  return String(s).replace(/[ \f\v\r\u00a0\u200b]+/g, ' ').replace(/ ?([\n\t]) ?/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
}
export function oneLine(s) { return String(s).replace(/[\s\u00a0\u200b]+/g, ' ').trim(); }

// A collector that stops taking text once it is full.
export function collector(cap) {
  const parts = []; let len = 0;
  return { push(t) { if (!t || len >= cap) return; if (len + t.length > cap) t = t.slice(0, cap - len); parts.push(t); len += t.length; },
    get full() { return len >= cap; }, get length() { return len; }, text() { return parts.join(''); } };
}

const BLOCK = new Set(['p', 'div', 'br', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'header', 'footer', 'main', 'aside', 'nav',
  'table', 'ul', 'ol', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'hr', 'title', 'option', 'form', 'fieldset', 'figure', 'figcaption', 'caption', 'address', 'details', 'summary']);
const CELL = new Set(['td', 'th']);
const DROP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head']); // their content is not shown to a reader

// HTML (or loose XML) to plain text, in one pass. Table cells become tabs and rows become lines, so a table stays a table.
export function htmlToText(html, cap = 400000) {
  const s = String(html), n = s.length, out = collector(cap);
  let pos = 0, nextGt = -1, cells = 0;
  const findGt = (from) => { if (nextGt < from) nextGt = s.indexOf('>', from); return nextGt; };
  // text between tags: only as much as can still be kept is decoded, and line breaks in the source count as spaces
  const put = (a, b) => { if (b > a) out.push(decodeEntities(s.slice(a, Math.min(b, a + (cap - out.length) * 10 + 16))).replace(/[\s\u00a0]+/g, ' ')); };
  while (pos < n && !out.full) {
    const lt = s.indexOf('<', pos);
    if (lt < 0) { put(pos, n); break; }
    put(pos, lt);
    if (s.startsWith('<!--', lt)) { const e = s.indexOf('-->', lt + 4); if (e < 0) break; pos = e + 3; continue; }
    const gt = findGt(lt + 1);
    if (gt < 0) { put(lt, n); break; } // no tag can close any more: the rest is plain text
    const m = /^\/?([a-zA-Z][a-zA-Z0-9:-]{0,30})/.exec(s.slice(lt + 1, Math.min(gt, lt + 40)));
    if (!m) { // "<" used as a sign, as in "a < b", or a declaration
      if (s[lt + 1] === '!' || s[lt + 1] === '?') { pos = gt + 1; continue; }
      out.push('<'); pos = lt + 1; continue;
    }
    const name = m[1].toLowerCase(), closing = s[lt + 1] === '/';
    pos = gt + 1;
    if (!closing && DROP.has(name) && s[gt - 1] !== '/') { // jump to the matching close tag, moving forward only
      let from = pos, found = -1;
      for (;;) {
        const c = s.indexOf('</', from); if (c < 0) break;
        if (s.slice(c + 2, c + 2 + name.length).toLowerCase() === name) { found = c; break; }
        from = c + 2;
      }
      if (found < 0) break; // never closed: nothing after it is shown
      const e = findGt(found); if (e < 0) break; pos = e + 1; out.push(' ');
    } else if (CELL.has(name)) { if (!closing && cells++ > 0) out.push('\t'); }
    else if (BLOCK.has(name)) { if (name === 'tr') cells = 0; out.push('\n'); }
  }
  return tidy(out.text());
}

// Walk the tags of an XML part held as bytes. h.tag(name, closing, selfClosing, start, end) and h.text(start, end, raw).
// A handler may return false to stop early. Works on UTF-8: the bytes "<" and ">" never occur inside another character.
export function xmlWalk(buf, h, budget) {
  const n = buf.length; let pos = 0;
  while (pos < n) {
    const lt = buf.indexOf(0x3c, pos);
    if (lt < 0) { if (h.text) h.text(pos, n, false); return; }
    if (lt > pos && h.text && h.text(pos, lt, false) === false) return;
    const c = buf[lt + 1];
    if (c === 0x21) { // "<!": comment, CDATA or DOCTYPE
      if (buf[lt + 2] === 0x2d && buf[lt + 3] === 0x2d) { const e = buf.indexOf('-->', lt + 4, 'latin1'); if (e < 0) return; pos = e + 3; continue; }
      if (buf[lt + 2] === 0x5b && buf.toString('latin1', lt, Math.min(n, lt + 9)) === '<![CDATA[') {
        const e = buf.indexOf(']]>', lt + 9, 'latin1'), end = e < 0 ? n : e;
        if (h.text && h.text(lt + 9, end, true) === false) return;
        if (e < 0) return; pos = e + 3; continue;
      }
    }
    const gt = buf.indexOf(0x3e, lt + 1);
    if (gt < 0) return;
    pos = gt + 1;
    if (c === 0x3f || c === 0x21) continue; // "<?...?>" and "<!DOCTYPE ...>"
    const closing = c === 0x2f; const a = lt + (closing ? 2 : 1); let b = a;
    while (b < gt && b - a < 80) { const ch = buf[b]; if (ch === 0x20 || ch === 0x2f || ch === 0x09 || ch === 0x0a || ch === 0x0d) break; b++; }
    if (h.tag && h.tag(buf.latin1Slice(a, b), closing, buf[gt - 1] === 0x2f, lt, gt + 1) === false) return;
    if (budget) budget.tick();
  }
}

// One attribute of a tag, found in one forward pass over at most 4,096 bytes of the tag (so a huge tag costs no more than a small one).
const SP = (c) => c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d;
export function tagAttr(buf, start, end, name) {
  const lim = Math.min(end, start + 4096); let i = start + 1;
  while (i < lim && !SP(buf[i]) && buf[i] !== 0x3e && buf[i] !== 0x2f) i++; // the tag's own name
  for (let guard = 0; i < lim && guard < 200; guard++) {
    while (i < lim && (SP(buf[i]) || buf[i] === 0x2f)) i++;
    if (i >= lim || buf[i] === 0x3e) return null;
    const a = i; while (i < lim && buf[i] !== 0x3d && !SP(buf[i]) && buf[i] !== 0x3e) i++;
    const b = i; while (i < lim && SP(buf[i])) i++;
    if (buf[i] !== 0x3d) { if (i === a) i++; continue; } // a name with no value
    i++; while (i < lim && SP(buf[i])) i++;
    const q = buf[i]; let vs, ve;
    if (q === 0x22 || q === 0x27) { vs = i + 1; const rel = buf.subarray(vs, lim).indexOf(q); ve = rel < 0 ? lim : vs + rel; i = ve + 1; }
    else { vs = i; while (i < lim && !SP(buf[i]) && buf[i] !== 0x3e) i++; ve = i; }
    if (b - a === name.length && buf.latin1Slice(a, b) === name) return decodeEntities(buf.toString('utf8', vs, ve));
  }
  return null;
}
export const xmlTextOf = (buf, a, b, raw) => { const t = buf.toString('utf8', a, b); return raw ? t : decodeEntities(t); };
