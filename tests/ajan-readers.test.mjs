// The Ajan SNS readers: every kind of file the desk reads, the notes it gives for what it cannot read, and files made to be
// huge, endless or damaged. Every file is built here from plain words (see helpers/ajan-fixtures.mjs).
import test from 'node:test'; import assert from 'node:assert';
import zlib from 'node:zlib';
import { readDocument, NOTES, READS } from '../netlify/functions/_ajan_docs.mjs';
import { makeBudget } from '../netlify/functions/_ajan_scan.mjs';
import { zip, docx, xlsx, pptx, odf, epub, cfb, xls, ppt, doc, pdf, rtf } from './helpers/ajan-fixtures.mjs';

const read = (name, bytes, budget) => readDocument({ name, bytes: Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes) }, budget);
const rows = [['Item', 'Region', 'Amount'], ['Desks', 'North', 1200], ['Chairs', 'South', 300.5], ['Total', '', 1500.5]];
const quick = (name, fn, limit = 2500) => { const t = performance.now(), r = fn(); const ms = performance.now() - t; assert.ok(ms < limit, `${name} took ${Math.round(ms)} ms`); assert.equal(typeof r.text, 'string'); assert.ok(r.text.length <= 400000, name); return r; };

test('Word (.docx): headings, paragraphs and a table kept as rows', () => {
  const r = read('visit.docx', docx([{ heading: 'Site visit report' }, 'The team visited the Pune campus on 3 March 2026.', { table: [['Room', 'Seats'], ['Lab 1', '40'], ['Lab 2', '36']] }, 'Please send the signed copy by Friday.']));
  assert.equal(r.kind, 'Word document'); assert.equal(r.text, 'Site visit report\nThe team visited the Pune campus on 3 March 2026.\n\nRoom\tSeats\nLab 1\t40\nLab 2\t36\n\nPlease send the signed copy by Friday.'); assert.equal(r.note, undefined); });
test('Excel (.xlsx): every sheet, numbers as written, and facts that do not count a Total row twice', () => {
  const r = read('orders.xlsx', xlsx([{ name: 'Orders', rows }, { name: 'Notes', rows: [['Note'], ['Checked by the store team']] }]));
  assert.equal(r.kind, 'Excel workbook'); assert.match(r.text, /^Sheet: Orders\nItem\tRegion\tAmount\nDesks\tNorth\t1200\nChairs\tSouth\t300\.5\nTotal\t\t1500\.5\n\nSheet: Notes/);
  const t = r.tables[0]; assert.equal(t.name, 'Orders'); assert.equal(t.rows, 2); assert.equal(t.totals, 1); assert.equal(t.cols[2].name, 'Amount'); assert.equal(t.cols[2].sum, 1500.5); assert.equal(t.cols[1].type, 'text'); });
test('PowerPoint (.pptx): slide titles, lines and speaker notes', () => {
  const r = read('course.pptx', pptx([{ title: 'Welcome to the course', lines: ['Safety first', 'Tools you will use'], notes: 'Greet the class.' }, { title: 'Week one', lines: ['Measure twice, cut once'] }]));
  assert.equal(r.kind, 'PowerPoint presentation'); assert.equal(r.text, 'Slide 1: Welcome to the course\nSafety first\nTools you will use\nNotes: Greet the class.\n\nSlide 2: Week one\nMeasure twice, cut once'); });
test('OpenDocument text and spreadsheet, and an EPUB book', () => {
  assert.equal(read('m.odt', odf('text', [{ heading: 'Minutes' }, 'The meeting opened at ten.', { table: [['Name', 'Role'], ['Asha', 'Chair']] }])).text, 'Minutes\nThe meeting opened at ten.\n\nName\tRole\nAsha\tChair');
  const s = read('o.ods', odf('spreadsheet', [{ name: 'Orders', rows }])); assert.equal(s.kind, 'OpenDocument spreadsheet'); assert.equal(s.tables[0].cols[2].sum, 1500.5);
  const b = read('b.epub', epub([{ title: 'Chapter one', html: '<p>It was a bright morning in the workshop.</p>' }, { title: 'Chapter two', html: '<p>The second day began with a test.</p>' }]));
  assert.equal(b.kind, 'EPUB book'); assert.match(b.text, /Chapter one\n\nIt was a bright morning in the workshop\.\n\nChapter two/); });
test('Rich Text: words, letters outside English and brackets that are part of the text', () => {
  const r = read('a.rtf', rtf(['Site visit report', 'Costs were ₹ 1,200 for {desks}.'])); assert.equal(r.kind, 'Rich Text document'); assert.equal(r.text, 'Site visit report\nCosts were ₹ 1,200 for {desks}.'); });
test('PDF: text page by page, packed or not; a PDF with no text gets a plain note', () => {
  const a = read('a.pdf', pdf([['Site visit report', 'The team visited the Pune campus on 3 March 2026.'], ['Page two has (brackets) and a back\\slash.']]));
  assert.equal(a.kind, 'PDF document'); assert.equal(a.pages, 2); assert.equal(a.text, 'Site visit report\nThe team visited the Pune campus on 3 March 2026.\n\nPage two has (brackets) and a back\\slash.');
  assert.equal(read('b.pdf', pdf([['Packed page text that says how it is packed.']], { pack: true })).text, 'Packed page text that says how it is packed.');
  const c = read('c.pdf', pdf([['Packed page text that does not say so.']], { silent: true })); assert.equal(c.text, ''); assert.match(c.note, /No text was found in this PDF/);
  const junk = Buffer.concat([Buffer.from('some bytes a mail program put in front\r\n'), pdf([['Still a PDF.']])]); assert.equal(read('late.pdf', junk).text, 'Still a PDF.'); });
test('older Word, Excel and PowerPoint (.doc, .xls, .ppt)', () => {
  const d = read('a.doc', doc('Site visit report\nThe team visited the Pune campus on 3 March 2026.\nPlease send the signed copy by Friday.\n'));
  assert.equal(d.kind, 'Word document (older format)'); assert.equal(d.text, 'Site visit report\nThe team visited the Pune campus on 3 March 2026.\nPlease send the signed copy by Friday.');
  const x = read('a.xls', xls([{ name: 'Orders', rows: [...rows.slice(0, 3), ['Opened', '', { date: 45000 }]] }, { name: 'Second', rows: [['Name', 'Ünïcode ✓'], ['Rate', 0.25]] }]));
  assert.equal(x.kind, 'Excel workbook (older format)'); assert.equal(x.text, 'Sheet: Orders\nItem\tRegion\tAmount\nDesks\tNorth\t1200\nChairs\tSouth\t300.5\nOpened\t\t2023-03-15\n\nSheet: Second\nName\tÜnïcode ✓\nRate\t0.25'); assert.equal(x.tables[0].rows, 3);
  const slides = [{ title: 'Welcome to the course', lines: ['Safety first', 'Tools you will use'] }, { title: 'Week one — überblick', lines: ['Measure twice'] }], want = 'Slide 1: Welcome to the course\nSafety first\nTools you will use\n\nSlide 2: Week one — überblick\nMeasure twice';
  assert.equal(read('a.ppt', ppt(slides)).text, want); assert.equal(read('b.ppt', ppt(slides, { boxes: true })).text, want); // the words in the outline, or in a part of its own for each slide
  const wide = (t) => Buffer.from(t, 'utf16le'), m = read('a.msg', cfb([{ name: '__substg1.0_0037001F', data: wide('Visit on Monday') }, { name: '__substg1.0_0C1A001F', data: wide('Asha Rao') }, { name: '__substg1.0_1000001F', data: wide('Dear team,\r\nThe visit is on Monday.') }]));
  assert.equal(m.kind, 'Outlook message'); assert.equal(m.text, 'Subject: Visit on Monday\nFrom: Asha Rao\n\nDear team,\nThe visit is on Monday.'); });
test('web pages, XML, CSV, text tables and plain text', () => {
  const h = read('p.html', '<!doctype html><html><head><title>T</title><style>p{color:red}</style><script>alert("x")</script></head><body><h1>Fees &amp; dates</h1><p>The fee is &#8377;500.</p><!-- hidden --><table><tr><td>A</td><td>B</td></tr></table></body></html>');
  assert.equal(h.kind, 'Web page'); assert.match(h.text, /Fees & dates/); assert.match(h.text, /The fee is ₹500\./); assert.match(h.text, /A\tB/); assert.ok(!/alert|color:red|hidden/.test(h.text));
  assert.equal(read('d.xml', '<?xml version="1.0"?><order><item>Bolt</item><qty>10</qty><![CDATA[ a < b ]]></order>').kind, 'XML file');
  const c = read('s.csv', 'item,qty,price\n"bolt, long",10,2.5\nnut,20,1\n'); assert.equal(c.kind, 'CSV table'); assert.equal(c.text, 'item\tqty\tprice\nbolt, long\t10\t2.5\nnut\t20\t1'); assert.equal(c.tables[0].cols[1].sum, 30);
  assert.equal(read('s.csv', 'item;qty\nbolt;10\nnut;20\n').tables[0].cols[1].sum, 30); assert.equal(read('t.txt', 'a\tb\n1\t2\n3\t4\n').kind, 'Text table');
  assert.equal(read('n.txt', 'Just a note.\r\nSecond line.').text, 'Just a note.\nSecond line.'); assert.equal(read('n.md', '# Title').kind, 'Markdown text'); assert.equal(read('n.json', '{"a":1}').kind, 'JSON file');
  assert.equal(read('u.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('नमस्ते दुनिया', 'utf16le')])).text, 'नमस्ते दुनिया'); assert.equal(read('w.txt', Buffer.from('caf\xe9 au lait', 'latin1')).text, 'café au lait'); });
test('a long table: every row is counted, the first part is shown', () => {
  const big = 'id,amount\n' + Array.from({ length: 60000 }, (_, i) => `${i},${i % 7}`).join('\n'), r = read('big.csv', big);
  assert.equal(r.tables[0].rows, 60000); assert.equal(r.tables[0].cols[1].sum, 179994); assert.ok(r.cut); assert.match(r.note, /every row was counted/); assert.ok(r.text.length <= 400000); });
test('the kind of a file is decided by what is inside it, not by its name', () => {
  assert.equal(read('really-word.pdf', docx(['Hello from Word.'])).kind, 'Word document'); assert.equal(read('really-pdf.txt', pdf([['Hello from a PDF.']])).kind, 'PDF document');
  assert.equal(read('no-ending', xlsx([{ name: 'S', rows: [['a', 'b'], [1, 2]] }])).kind, 'Excel workbook'); assert.equal(read('<b>x</b>\u0000.txt', 'hi').name, 'b x /b .txt'); });

test('what cannot be read gets a plain note that says what to send instead', () => {
  const note = (name, bytes) => { const r = read(name, bytes); assert.equal(r.text, '', name); return r.note; };
  assert.equal(note('locked.doc', doc('secret', { locked: true })), NOTES.locked);
  assert.equal(note('locked.docx', cfb([{ name: 'EncryptedPackage', data: Buffer.alloc(5000, 7) }, { name: 'EncryptionInfo', data: Buffer.alloc(100, 1) }])), NOTES.locked);
  assert.equal(note('locked.xls', xls([{ name: 'S', rows: [['a']] }], { tail: Buffer.from([0x2f, 0, 2, 0, 0, 0]) })), NOTES.locked);
  assert.equal(note('photo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), NOTES.picture);
  assert.equal(note('song.mp3', Buffer.concat([Buffer.from('ID3'), Buffer.alloc(40)])), NOTES.media);
  assert.equal(note('things.zip', zip([{ name: 'a.txt', data: 'hello' }, { name: 'b/c.txt', data: 'there' }])), NOTES.archive);
  assert.equal(note('fast.xlsb', zip([{ name: '[Content_Types].xml', data: '<Types/>' }, { name: 'xl/workbook.bin', data: Buffer.alloc(64) }])), NOTES.xlsb);
  assert.equal(note('drawing.xps', zip([{ name: '[Content_Types].xml', data: '<Types/>' }, { name: 'Documents/1/Pages/1.fpage', data: '<FixedPage/>' }])), NOTES.unknown);
  assert.equal(note('mystery.bin', Buffer.from([0, 1, 2, 3, 0, 0, 7, 8, 0, 0, 0, 1])), NOTES.unknown);
  assert.equal(note('empty.txt', ''), NOTES.empty); assert.equal(note('broken.docx', Buffer.concat([Buffer.from('PK\u0003\u0004'), Buffer.alloc(40, 9)])), NOTES.bad);
  assert.equal(readDocument({ name: 'nothing' }).note, NOTES.empty); assert.equal(readDocument(null).note, NOTES.empty); assert.ok(READS.length >= 10); });

test('files made to be huge are stopped by the limits', () => {
  const W = (inner) => `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${inner}</w:body></w:document>`;
  const flood = zlib.deflateRawSync(Buffer.concat([Buffer.from(W('<w:p><w:r><w:t>').slice(0, -30)), Buffer.alloc(150e6, 0x41)])); // 150 MB of one letter in 150 KB
  const a = quick('one part that unpacks to 150 MB', () => read('a.docx', docx([], { more: [{ name: 'word/footnotes.xml', raw: flood, size: 100 }], body: W('<w:p><w:r><w:t>kept</w:t></w:r></w:p>') }))); assert.equal(a.kind, 'Word document');
  const part = zlib.deflateRawSync(Buffer.alloc(12e6, 0x20)), many = [{ name: '[Content_Types].xml', data: '<Types/>' }, { name: 'word/document.xml', data: W('<w:p><w:r><w:t>hi</w:t></w:r></w:p>') }];
  for (let i = 0; i < 400; i++) many.push({ name: `word/header${i}.xml`, raw: part, size: 12e6 });
  quick('400 parts of 12 MB each', () => read('b.docx', zip(many)));
  const same = [{ name: 'word/document.xml', data: Buffer.concat([Buffer.from('<w:document><w:body><w:p><w:r><w:t>'), Buffer.alloc(8e6, 0x61)]) }, { name: '[Content_Types].xml', data: '<Types/>' }];
  for (let i = 0; i < 300; i++) same.push({ name: `word/footer${i}.xml`, sameAs: 0, data: '' });
  quick('300 parts that all point at the same 8 MB', () => read('c.docx', zip(same)));
  assert.equal(quick('a file that says it holds 65,535 parts', () => read('d.docx', docx(['small'], { count: 65535 }))).text, 'small');
  const cells = '<row><c t="inlineStr"><is><t>abcdefghij</t></is></c><c><v>12</v></c></row>'.repeat(20000);
  const sheets = Array.from({ length: 600 }, (_, i) => `<sheet name="S${i}" sheetId="${i + 1}" r:id="rId1"/>`).join('');
  const book = zip([{ name: '[Content_Types].xml', data: '<Types/>' }, { name: 'xl/workbook.xml', data: `<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets}</sheets></workbook>` }, { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>' }, { name: 'xl/worksheets/sheet1.xml', data: `<worksheet><sheetData>${cells}</sheetData></worksheet>` }]);
  const e = quick('600 sheets that are all the same sheet', () => read('e.xlsx', book)); assert.ok(e.cut); assert.equal(e.text.length, 400000);
  const ods = '<table:table-row table:number-rows-repeated="1000000000"><table:table-cell table:number-columns-repeated="1000000000" office:value-type="float" office:value="7"><text:p>7</text:p></table:table-cell></table:table-row>'.repeat(500);
  quick('a sheet that repeats one cell a billion times a billion', () => read('f.ods', zip([{ name: 'mimetype', data: 'application/vnd.oasis.opendocument.spreadsheet', store: true }, { name: 'content.xml', data: `<office:document-content xmlns:office="o" xmlns:table="t" xmlns:text="x"><office:body><office:spreadsheet><table:table table:name="S">${ods}</table:table></office:spreadsheet></office:body></office:document-content>` }])));
});
test('files made to be endless are stopped: circles, false sizes, parts that point at each other', () => {
  const many = Array.from({ length: 3000 }, (_, i) => ['row ' + i, i]);
  quick('an older Excel file whose every chain runs in a circle', () => read('a.xls', xls([{ name: 'S', rows: many }], { loop: true })));
  quick('a small stream that claims 4 GB, in a file that sets its own small-stream limit', () => read('b.xls', xls([{ name: 'S', rows }], { cutoff: 0xffffffff, claim: { Workbook: 0xfffffff0 } })));
  assert.match(quick('a large stream that claims 4 GB', () => read('c.xls', xls([{ name: 'S', rows: many }], { claim: { Workbook: 0xfffffff0 } }))).text, /^Sheet: S\nrow 0\t0\nrow 1\t1/);
  assert.equal(quick('an older Word file that says it holds 4 billion letters', () => read('d.doc', doc('Hello there.\n', { chars: 0xfffffff0 }))).text, 'Hello there.');
  quick('an older Word file whose every chain runs in a circle', () => read('e.doc', doc('Hello there. '.repeat(1000), { loop: true })));
  const big = Array.from({ length: 5000 }, (_, i) => ({ title: i ? 't' : 'x'.repeat(1_000_000), lines: [] })), p = quick('5,000 slides that all point at one text of a million letters', () => read('f.ppt', ppt(big, { boxes: true, samePlace: true })), 1500);
  assert.equal(p.text.length, 400000); assert.ok(p.cut); assert.equal(p.note, NOTES.cut);
  const deep = Buffer.alloc(8 * 50000); for (let i = 0; i < 50000; i++) { deep.writeUInt16LE(15, 8 * i); deep.writeUInt16LE(1006, 8 * i + 2); deep.writeUInt32LE(8 * (50000 - i - 1), 8 * i + 4); }
  quick('an older PowerPoint file with parts nested 50,000 deep', () => read('g.ppt', ppt([], { tail: deep })));
  const big4 = Buffer.alloc(11); big4.writeUInt16LE(15, 0); big4.writeUInt16LE(1006, 2); big4.writeUInt32LE(0xfffffff0, 4);
  assert.equal(quick('a part that claims to be 4 GB long', () => read('h.ppt', ppt([{ title: 'a', lines: [] }], { tail: big4 }))).text, 'Slide 1: a');
  quick('rich text with 2,000,000 open brackets', () => read('i.rtf', Buffer.concat([Buffer.from('{\\rtf1 '), Buffer.alloc(2e6, 0x7b)])));
  assert.equal(quick('rich text that skips a billion letters', () => read('j.rtf', '{\\rtf1 hello \\bin1000000000 ' + 'x'.repeat(1000) + '}')).text, 'hello');
  quick('a web page with a comment that never ends', () => read('k.html', Buffer.concat([Buffer.from('<html><body>a<!--'), Buffer.alloc(4e6, 0x2d)])));
  quick('a web page of 4 MB of "<"', () => read('l.html', Buffer.alloc(4e6, 0x3c)));
  quick('a table with one cell that never ends', () => read('m.csv', Buffer.concat([Buffer.from('a,b\n1,"'), Buffer.alloc(4e6, 0x78)])));
  quick('a PDF whose pages point back at themselves', () => read('n.pdf', '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [2 0 R 2 0 R 3 0 R] /Count 3 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 3 0 R >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF'));
});
test('one request has one allowance of text and of time for all its files', () => {
  const budget = makeBudget(), long = 'The quick brown fox jumps over the lazy dog. '.repeat(12000); // 540,000 letters
  const got = [1, 2, 3, 4].map((i) => readDocument({ name: `f${i}.txt`, text: long }, budget));
  assert.deepEqual(got.map((r) => r.text.length > 0), [true, true, true, false]); assert.ok(got.slice(0, 3).every((r) => r.cut && r.note === NOTES.cut)); assert.equal(got[3].note, NOTES.full);
  assert.ok(got.reduce((n, r) => n + r.text.length, 0) <= 1_200_000);
  const late = readDocument({ name: 'late.docx', bytes: docx(['too late']) }, makeBudget({ ms: -1 })); assert.equal(late.error, 'too-slow'); assert.equal(late.note, NOTES['too-slow']);
  const tight = readDocument({ name: 'big.docx', bytes: docx(['word '.repeat(40000)]) }, makeBudget({ unpack: 50000 })); assert.equal(tight.error, 'too-large'); assert.equal(tight.note, NOTES['too-large']); });
test('damaged copies of every kind of file never make a reader fail or run on', () => {
  const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const WORDS = [0, 1, 2, 0xffffffff, 0xfffffffe, 0x7fffffff, 0x80000000];
  const made = { 'a.docx': docx([{ heading: 'Report' }, 'Some words here.', { table: [['a', 'b'], ['1', '2']] }]), 'a.xlsx': xlsx([{ name: 'S', rows }]), 'a.pptx': pptx([{ title: 'T', lines: ['one', 'two'], notes: 'n' }]),
    'a.doc': doc('Some words here.\nAnd more.\n'), 'a.xls': xls([{ name: 'S', rows }]), 'a.ppt': ppt([{ title: 'T', lines: ['one'] }], { boxes: true }), 'a.pdf': pdf([['Some words here.']], { pack: true }), 'a.rtf': rtf(['Some words here.']), 'a.ods': odf('spreadsheet', [{ name: 'S', rows }]) };
  let count = 0;
  for (const [name, src] of Object.entries(made)) for (let seed = 1; seed <= 250; seed++) {
    const r = rng(seed * 2654435761), b = Buffer.from(src), pick = (m) => Math.floor(r() * m), kind = pick(6);
    for (let k = 1 + pick(4); k > 0; k--) { const at = pick(b.length); if (kind === 0) b[at] = pick(256); else if (kind === 1 && at + 4 <= b.length) b.writeUInt32LE(WORDS[pick(WORDS.length)], at); else if (kind === 2 && at + 4 <= b.length) b.writeUInt32LE(pick(64), at); else if (kind === 3) b.fill(pick(2) ? 0 : 0xff, at, Math.min(b.length, at + 1 + pick(48))); else if (kind === 4) b.copy(b, at, pick(b.length)); }
    const cut = kind === 5 ? b.subarray(0, Math.max(8, pick(b.length))) : b, t = performance.now(), out = readDocument({ name, bytes: cut }, makeBudget({ ms: 1000 }));
    assert.equal(typeof out.text, 'string', `${name} ${seed}`); assert.ok(performance.now() - t < 1500, `${name} ${seed} ran on`); count++;
  }
  assert.equal(count, 9 * 250); });
