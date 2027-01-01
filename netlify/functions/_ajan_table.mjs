// Ajan SNS: facts about a table of rows (a sheet, a CSV file, a table inside a document). Our own code.
// The facts are gathered in one pass, row by row, so a very long sheet costs little memory: totals cover every row
// that was read, not only the rows that are shown.
const MAX = 80; // columns looked at
const NUM = /^[-+]?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/; // 1200, -3.5, 1,234,567.89 and the Indian 12,34,567
const ISO = /^\d{4}-\d{2}-\d{2}(?:$|[ T])/;
const filled = (v) => v !== '' && v !== undefined && v !== null;
const TOTAL = /^(?:grand |sub ?|sub-)?totals?\b|^sum\b|^कुल|^योग/i;

export function toNumber(v) { // "₹ 1,200", "45%", "(300)" for minus 300: the number, or null when the cell is not a number
  let s = String(v).trim(); if (!s || s.length > 40) return null;
  let neg = false;
  if (s[0] === '(' && s[s.length - 1] === ')') { neg = true; s = s.slice(1, -1).trim(); }
  s = s.replace(/^(?:₹|Rs\.?|INR|USD|US\$|\$|AED|EUR|€|£|GBP)\s?/i, '').replace(/\s?(?:%|INR|USD|AED|EUR|GBP)$/i, '');
  if (!NUM.test(s)) return null;
  const x = Number(s.replace(/,/g, '')); return Number.isFinite(x) ? (neg ? -x : x) : null;
}

export function tableStats(name = '') {
  const head = [], cols = []; let header = null, rows = 0, width = 0, totals = 0;
  const feed = (row) => {
    const first = row.find(filled); if (typeof first === 'string' && first.length < 40 && TOTAL.test(first)) { totals++; return; } // a row that already adds the others up is not added again
    rows++; if (row.length > width) width = Math.min(MAX, row.length);
    for (let i = 0; i < row.length && i < MAX; i++) {
      const v = row[i]; if (!filled(v)) continue;
      const c = cols[i] || (cols[i] = { n: 0, nums: 0, sum: 0, min: Infinity, max: -Infinity, dates: 0, d0: '', d1: '', seen: new Map(), over: false });
      c.n++; const x = toNumber(v);
      if (x !== null) { c.nums++; c.sum += x; if (x < c.min) c.min = x; if (x > c.max) c.max = x; }
      else if (ISO.test(v)) { c.dates++; const d = v.slice(0, 10); if (!c.d0 || d < c.d0) c.d0 = d; if (d > c.d1) c.d1 = d; }
      if (!c.over) { const k = v.length > 60 ? v.slice(0, 60) : v, seen = c.seen.get(k); if (seen !== undefined) c.seen.set(k, seen + 1); else if (c.seen.size < 300) c.seen.set(k, 1); else c.over = true; }
    }
  };
  // Which of the first rows holds the column headings? The first row that is about as wide as the table and is mostly words.
  // Rows above it (a title, a date line) are not counted as data.
  const settle = () => {
    const counts = head.map((r) => r.filter(filled).length), need = Math.max(2, Math.ceil(0.6 * Math.max(0, ...counts)));
    let h = counts.findIndex((n) => n >= need); if (h < 0) h = 0;
    const cand = head[h] || [], full = cand.filter(filled), wordy = full.filter((v) => toNumber(v) === null && !ISO.test(v)).length;
    if (full.length && wordy * 2 >= full.length) { header = cand; if (cand.length > width) width = Math.min(MAX, cand.length); for (const r of head.slice(h + 1)) feed(r); } else { header = []; for (const r of head.slice(h)) feed(r); }
    head.length = 0;
  };
  return {
    name,
    add(row) { if (header) feed(row); else { head.push(row); if (head.length >= 30) settle(); } },
    result() {
      if (!header) settle();
      const out = [];
      for (let i = 0; i < width; i++) {
        const c = cols[i], title = filled(header[i]) ? String(header[i]).slice(0, 80) : `Column ${i + 1}`;
        if (!c) out.push({ name: title, type: 'empty', count: 0 });
        else if (c.nums >= 0.8 * c.n) out.push({ name: title, type: 'number', count: c.nums, sum: c.sum, mean: c.sum / c.nums, min: c.min, max: c.max });
        else if (c.dates >= 0.8 * c.n) out.push({ name: title, type: 'date', count: c.dates, from: c.d0, to: c.d1 });
        else out.push({ name: title, type: 'text', count: c.n, distinct: c.over ? null : c.seen.size, top: [...c.seen.entries()].filter((x) => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]) });
      }
      return { name, rows, cols: out, totals };
    },
  };
}

// ---------- CSV ----------
const DELIMS = [',', '\t', ';', '|'];
function countOutside(line, d) { let n = 0, q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (ch === '"') q = !q; else if (ch === d && !q) n++; } return n; }
export function sniffDelimiter(text) { // the sign that cuts the first lines into the same number of cells
  const lines = String(text).slice(0, 20000).split(/\r?\n/).filter((l) => l.trim()).slice(0, 12); if (lines.length < 2) return null;
  let best = null;
  for (const d of DELIMS) { const c = lines.map((l) => countOutside(l, d)); if (c[0] >= 1 && c.filter((x) => x === c[0]).length >= Math.ceil(lines.length * 0.8) && (!best || c[0] > best[1])) best = [d, c[0]]; }
  return best ? best[0] : null;
}
// Rows of a CSV text, one pass. Quoted cells may hold the delimiter, line breaks and doubled quotes. onRow may return false to stop.
export function csvRows(text, delim, onRow, budget) {
  const s = String(text), n = s.length, dc = delim.charCodeAt(0); let i = 0, row = [], count = 0;
  const push = (v) => { if (row.length < MAX) row.push(v.length > 2000 ? v.slice(0, 2000) : v); };
  const end = () => { const r = row; row = []; if (r.length === 1 && r[0] === '') return true; if (budget && (++count & 1023) === 0) budget.check(); return onRow(r) !== false; };
  while (i < n) {
    let cell = '';
    if (s.charCodeAt(i) === 0x22) {
      let j = i + 1; const parts = [];
      for (;;) { const k = s.indexOf('"', j); if (k < 0) { parts.push(s.slice(j)); j = n; break; } parts.push(s.slice(j, k)); if (s.charCodeAt(k + 1) === 0x22) { parts.push('"'); j = k + 2; } else { j = k + 1; break; } }
      cell = parts.join(''); i = j;
    }
    let j = i; while (j < n) { const c = s.charCodeAt(j); if (c === dc || c === 0x0a || c === 0x0d) break; j++; }
    if (j > i) cell += s.slice(i, j);
    push(cell.trim()); i = j;
    if (i >= n) break;
    const c = s.charCodeAt(i);
    if (c === dc) { i++; if (i >= n) push(''); continue; }
    if (c === 0x0d && s.charCodeAt(i + 1) === 0x0a) i++;
    i++;
    if (!end()) return;
  }
  if (row.length) end();
}

// Tables written inside running text: three or more lines in a row that have the same number of tabs (two lines when there are
// three or more cells). Returns [{ name, rows }], at most "limit" of them.
export function textTables(text, limit = 6) {
  const lines = String(text).split('\n'), found = []; let block = [], tabs = -1;
  const close = () => { if (block.length >= 3 || (block.length === 2 && tabs >= 2)) found.push({ name: '', rows: block.map((l) => l.split('\t').map((x) => x.trim())) }); block = []; tabs = -1; };
  for (const l of lines) {
    let t = 0; for (let i = 0; i < l.length; i++) if (l.charCodeAt(i) === 9) t++;
    if (t >= 1 && (tabs < 0 || t === tabs)) { block.push(l); tabs = t; } else { close(); if (found.length >= limit) break; if (t >= 1) { block.push(l); tabs = t; } }
  }
  if (found.length < limit) close();
  return found.slice(0, limit);
}

const fmt = (x) => (Number.isInteger(x) ? String(x) : String(+x.toFixed(2)));
// The Data Studio's words for one table.
export function describeTable(t) {
  const head = `${t.name ? t.name + ': ' : ''}${t.rows} ${t.rows === 1 ? 'row' : 'rows'}, ${t.cols.length} ${t.cols.length === 1 ? 'column' : 'columns'}${t.totals ? ` (${t.totals === 1 ? 'a row named Total was' : t.totals + ' rows named Total were'} left out, so nothing is counted twice)` : ''}`;
  const lines = t.cols.slice(0, 40).map((c) => {
    if (c.type === 'number') return `• ${c.name}: total ${fmt(c.sum)}, average ${fmt(c.mean)}, lowest ${fmt(c.min)}, highest ${fmt(c.max)}${c.count < t.rows ? ` (${c.count} filled)` : ''}`;
    if (c.type === 'date') return `• ${c.name}: dates from ${c.from} to ${c.to}`;
    if (c.type === 'empty') return `• ${c.name}: empty`;
    return `• ${c.name}: ${c.distinct === null ? 'more than 300' : c.distinct} different ${c.distinct === 1 ? 'value' : 'values'}${c.top.length ? '; most common: ' + c.top.join(', ') : ''}`;
  });
  return head + '\n' + lines.join('\n');
}
