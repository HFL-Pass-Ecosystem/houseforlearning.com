// The desk's page (site/ajan-sns/core/core.js), run as a browser would run it: the real script, with a small stand-in for
// the browser around it. The other tests only call the desk; they cannot see a slip in the page itself. One such slip
// (a word used without being declared) once made every answer show as "I could not reach the desk" in a real browser,
// while all other tests passed. This file is there so that cannot happen again unseen.
// Run: node --test tests/ajan-page.test.mjs
import test from 'node:test'; import assert from 'node:assert';
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), pageDir = path.join(here, '..', 'site', 'ajan-sns', 'core');
const CODE = fs.readFileSync(path.join(pageDir, 'core.js'), 'utf8');

// ---------- a stand-in browser: just enough of a page for the script ----------
class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase(); this.children = []; this.own = ''; this.attrs = {}; this.style = {}; this.className = ''; this.value = ''; this.checked = true; this.parent = null; this.scrollTop = 0; this.scrollHeight = 0;
    const names = () => this.className.split(' ').filter(Boolean);
    this.classList = { add: (c) => { if (!names().includes(c)) this.className = [...names(), c].join(' '); }, remove: (c) => { this.className = names().filter((x) => x !== c).join(' '); }, contains: (c) => names().includes(c) };
  }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { for (const c of this.children) c.parent = null; this.children = []; this.own = String(v); }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; } }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  click() { if (this.onclick) this.onclick({}); }
  focus() { this.focused = (this.focused || 0) + 1; }
  select() { this.selected = true; }
  scrollIntoView(how) { this.shown = (this.shown || 0) + 1; this.shownHow = how; }
  all(tag) { const out = []; const walk = (e) => { for (const c of e.children) { if (c.tagName === tag.toUpperCase()) out.push(c); walk(c); } }; walk(this); return out; }
}
// "answers" is what the desk says to each request, in order: { status, json } or { status, text } or 'drop' (the line fails)
// "env" is the kind of browser: speech: false (it cannot read aloud), copy: 'new' | 'old' | 'refused' (how copying goes; left out, the browser has no way to copy), mic: true (it can listen),
// at: the address the page is shown under (left out: the site itself), base: the base address the document reports (a copy made by an outside service reports the page's own),
// frame: 'open' (the page is shown inside a frame of another page, and may open an address in the whole tab) | 'shut' (inside a frame it may not leave); left out, it fills the tab
const ABOUT = { studios: [{ id: 'summary', name: 'Summary Studio', blurb: 'The main points.' }, { id: 'actions', name: 'Action Plan Studio', blurb: 'Who does what.' }], limits: { files: 5, bytes: 10_000_000 } };
function openPage(answers = [], about = ABOUT, env = {}) {
  const byId = new Map(), calls = [], copied = [], timers = [], loaded = [], at = new URL(env.at || 'https://houseforlearning.com/ajan-sns/core/');
  const location = { href: at.href, hostname: at.hostname, pathname: at.pathname, search: at.search, origin: at.origin };
  const document = { getElementById: (id) => { if (!byId.has(id)) { const e = new El('div'); e.id = id; byId.set(id, e); } return byId.get(id); }, createElement: (t) => new El(t), addEventListener() {}, body: new El('body') };
  if (env.base) document.baseURI = env.base;
  if (env.copy === 'old') document.execCommand = (what) => { const box = document.body.children.find((c) => c.tagName === 'TEXTAREA' && c.selected); if (what !== 'copy' || !box) return false; copied.push(box.value); return true; };
  const navigator = env.copy === 'new' ? { clipboard: { writeText: async (t) => { copied.push(t); } } } : env.copy === 'refused' || env.copy === 'old' ? { clipboard: { writeText: async () => { throw new Error('NotAllowedError'); } } } : {};
  const speech = { spoken: [], stops: 0, speak(u) { this.spoken.push(u); }, cancel() { this.stops++; } }; // a voice that records what it is asked to read; the test plays its start, end and failure
  class Utterance { constructor(t) { this.text = t; this.lang = ''; } }
  class Listener { start() { Listener.last = this; Listener.opened = (Listener.opened || 0) + 1; if (this.onstart) this.onstart(); } stop() { if (this.onend) this.onend(); } }
  const reply = (a) => ({ ok: a.status >= 200 && a.status < 300, status: a.status, json: async () => a.json, text: async () => (a.text !== undefined ? a.text : JSON.stringify(a.json)) });
  const fetch = (url, opts) => { calls.push({ url, opts: opts || null }); if (!opts || !opts.method || opts.method === 'GET') return Promise.resolve(reply({ status: 200, json: about })); const a = answers.shift(); return !a || a === 'drop' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(reply(a)); };
  const box = { document, navigator, location, fetch, FormData, Blob, URL, setTimeout: (fn) => timers.push(fn), clearTimeout() {} };
  if (env.speech !== false) { box.speechSynthesis = speech; box.SpeechSynthesisUtterance = Utterance; }
  if (env.mic) box.SpeechRecognition = Listener;
  const tab = { href: 'https://service.example/view', tried: 0 }; // the address of the whole tab, when the page is only a frame in it
  box.window = box; box.addEventListener = (what, fn) => { if (what === 'load') loaded.push(fn); };
  box.top = !env.frame ? box : { location: env.frame === 'open' ? tab : { get href() { throw new Error('SecurityError'); }, set href(v) { tab.tried++; throw new Error('SecurityError'); } } };
  vm.runInNewContext(CODE, box, { filename: 'core.js' });
  const $ = document.getElementById, settle = async () => { for (let i = 0; i < 6; i++) await new Promise((ok) => setImmediate(ok)); };
  return { $, calls, settle, speech, copied, document, location, tab, Listener, load: () => { for (const fn of loaded.splice(0)) fn(); }, later: () => { for (const fn of timers.splice(0)) fn(); }, // later(): the waiting clocks ring
    log: () => $('log').children, last: () => $('log').children[$('log').children.length - 1],
    say: async (text) => { $('msg').value = text; $('f').onsubmit({ preventDefault() {} }); await settle(); },
    pick: (files) => $('pick').onchange({ target: { files, value: 'x' } }) };
}
const file = (name, size) => new File([new Uint8Array(size)], name); // a real file object, as a browser hands it over
const buttons = (e) => e.all('button').map((b) => b.textContent);

test('the page starts: a greeting, and the studios the desk offers', async () => {
  const p = openPage(); await p.settle();
  assert.match(p.log()[0].own, /^Hello, I am the Ajan SNS desk\./); assert.deepEqual(buttons(p.log()[0]), []); // a note of the page itself has no Copy or Download
  const studios = p.$('studios').children; assert.deepEqual(studios.map((b) => b.textContent), ['Summary Studio', 'Action Plan Studio']); assert.equal(studios[0].getAttribute('role'), 'radio');
  studios[1].click(); assert.equal(studios[1].getAttribute('aria-checked'), 'true'); assert.equal(studios[0].getAttribute('aria-checked'), 'false'); studios[1].click(); assert.equal(studios[1].getAttribute('aria-checked'), 'false'); // chosen, and given back to the desk
  assert.equal(p.calls.length, 1); assert.equal(p.calls[0].url, '/api/ajan'); });

test('an answer from the desk is shown, with its buttons and only safe links', async () => {
  const links = [{ title: 'Welding pathway', url: 'https://hfl-phygital-markets.com/pathways-hfl.html#W1' }, { title: 'Our courses', url: '/courses/' }, { title: 'Script', url: 'javascript:alert(1)' }, { title: 'Not secure', url: 'http://plain.example/' }, { title: 'Two slashes', url: '//other.example/' }, { title: '', url: 'https://no-title.example/' }];
  const p = openPage([{ status: 200, json: { reply: 'Front Door used the Pathway Studio:\n\nWelding leads to three careers.', output: 'x', links, sources: [{ title: 'Hidden when a studio answered', url: '/a' }], read: [], notes: [] } },
    { status: 200, json: { reply: 'These pages fit your question best:', output: null, links: [], sources: [{ title: 'About us', url: '/about/' }], read: [{ name: 'plan.docx', kind: 'Word document', text: 120, pages: 2 }], notes: ['Only the first part was read.'] } }]);
  await p.say('Where does the welding course lead?');
  const mine = p.log()[1], answer = p.last();
  assert.equal(mine.className, 'm me'); assert.equal(mine.own, 'Where does the welding course lead?');
  assert.equal(answer.className, 'm bot'); assert.match(answer.own, /^Front Door used the Pathway Studio:/); // the answer itself, not "I could not reach the desk"
  assert.deepEqual(buttons(answer), ['Copy', 'Download', 'Read aloud']);
  const shown = answer.all('a'); assert.deepEqual(shown.map((a) => a.textContent), ['Welding pathway', 'Our courses']); // nothing but https and our own pages becomes a link
  assert.equal(shown[0].href, 'https://hfl-phygital-markets.com/pathways-hfl.html#W1'); assert.equal(shown[1].href, '/courses/');
  for (const a of shown) { assert.equal(a.target, '_blank'); assert.equal(a.rel, 'noopener'); } // every link opens in a new tab, so the conversation stays on the page
  assert.deepEqual(answer.all('p').map((x) => x.textContent), ['Each link opens in a new tab, so your conversation stays here.']); // and the visitor is told so, once, before the links
  assert.equal(mine.all('p').length, 0);
  assert.ok(!p.log().some((m) => /could not reach|went wrong/i.test(m.own)));
  const sent = p.calls[1]; assert.equal(sent.opts.method, 'POST'); assert.equal(sent.opts.headers['Content-Type'], 'application/json'); assert.deepEqual(Object.keys(JSON.parse(sent.opts.body)).sort(), ['history', 'message', 'studio']);
  await p.say('and a second question');
  const second = p.last(); assert.deepEqual(second.all('a').map((a) => a.textContent), ['About us']); assert.equal(second.all('small')[0].textContent, 'Read: plan.docx (Word document, 2 pages). Only the first part was read.');
  assert.equal(JSON.parse(p.calls[2].opts.body).history.length, 3); }); // what was said before goes along

test('text from the desk is always shown as text', async () => {
  const p = openPage([{ status: 200, json: { reply: '<img src=x onerror=alert(1)><script>alert(2)</script>', links: [], sources: [] } }]); await p.say('<b>bold</b>');
  assert.equal(p.log()[1].own, '<b>bold</b>'); assert.equal(p.last().own, '<img src=x onerror=alert(1)><script>alert(2)</script>'); assert.equal(p.last().all('img').length + p.last().all('script').length, 0); });

test('when the desk says no, the visitor reads why', async () => {
  const p = openPage([{ status: 429, json: { error: 'Please wait a moment and try again.' } }, { status: 503, json: { error: 'The desk is busy just now. Please try again in a moment.' } }, { status: 413, text: '<html>too large</html>' }, { status: 502, text: 'Bad gateway' }, 'drop']);
  await p.say('one'); assert.equal(p.last().own, 'Please wait a moment and try again.'); assert.deepEqual(buttons(p.last()), []);
  await p.say('two'); assert.equal(p.last().own, 'The desk is busy just now. Please try again in a moment.');
  await p.say('three'); assert.equal(p.last().own, 'That is too large for one message. Please send a smaller file, or the pages that matter.'); // an answer that is not the desk's own (from a host in between)
  await p.say('four'); assert.equal(p.last().own, 'Something went wrong. Please try again.');
  await p.say('five'); assert.equal(p.last().own, 'I could not reach the desk. Please check your connection and try again.');
  await p.say('six'); assert.equal(p.calls.length, 7); }); // and the page is ready for the next message each time

test('a press that can do nothing says why, so no button is ever dead', async () => {
  const NOTHING = 'Nothing to send yet. Type a question, speak, or add a document.', STILL = 'One moment. The desk is still working on your last message.';
  const p = openPage([{ status: 200, json: { reply: 'First answer.', links: [], sources: [] } }, { status: 200, json: { reply: 'Second answer.', links: [], sources: [] } }]); await p.settle();
  const hint = p.$('hint'), msg = p.$('msg'), press = () => p.$('f').onsubmit({ preventDefault() {} });
  assert.equal(hint.textContent, '');
  await p.say(''); assert.equal(hint.textContent, NOTHING); assert.equal(msg.focused, 1); // Send with an empty box: the visitor is told, and the cursor is put in the box
  assert.equal(hint.shown, 1); assert.equal(p.$('f').shown, 1); assert.deepEqual({ ...hint.shownHow }, { block: 'nearest' }); // on a very short screen the line and the message box are brought into view, moving as little as can be
  assert.equal(p.calls.length, 1); assert.equal(p.log().length, 1); // nothing was sent, and nothing was added to the conversation
  await p.say('   \n '); assert.equal(hint.textContent, NOTHING); assert.equal(msg.focused, 2); assert.equal(p.calls.length, 1); // spaces alone are nothing
  msg.value = 'h'; msg.oninput(); assert.equal(hint.textContent, ''); assert.equal(hint.shown, 2); // typing takes the line away, and an empty line moves nothing (2: the two presses above)
  msg.value = ''; press(); assert.equal(hint.textContent, NOTHING); p.pick([file('a.txt', 10)]); assert.equal(hint.textContent, ''); // and so does a document
  p.$('files').children[0].all('button')[0].click(); assert.equal(p.$('files').children.length, 0);
  msg.value = 'first'; press(); // not waited for: the desk is still answering
  msg.value = 'second'; press(); assert.equal(hint.textContent, STILL); assert.equal(msg.value, 'second'); // a second press says so and leaves the words in the box
  await p.settle(); assert.equal(p.calls.length, 2); assert.equal(p.last().own, 'First answer.'); assert.equal(hint.textContent, ''); // the line goes when the answer is there
  press(); await p.settle(); assert.equal(p.calls.length, 3); assert.equal(p.last().own, 'Second answer.'); assert.equal(hint.textContent, ''); });

test('an answer that is not the desk\'s own is never shown as empty or as "undefined"', async () => {
  const p = openPage([{ status: 200, json: { ok: true, id: 'TEST' } }, { status: 200, json: { reply: null } }, { status: 500, json: { error: { code: 7 } } }, { status: 200, json: { reply: 'Fine.', links: [], sources: [] } }]);
  await p.say('one'); assert.equal(p.last().own, 'Something went wrong. Please try again.'); // a host in between can answer 200 with words of its own
  await p.say('two'); assert.equal(p.last().own, 'Something went wrong. Please try again.');
  await p.say('two and a half'); assert.equal(p.last().own, 'Something went wrong. Please try again.'); // an error that is not a sentence is not shown as "[object Object]"
  await p.say('three'); assert.equal(p.last().own, 'Fine.');
  assert.ok(!p.log().some((m) => m.textContent === '' || /undefined|null|\[object/.test(m.textContent))); });

test('the voice language chooser says what it does, and what it does not do', async () => {
  const p = openPage(); await p.settle();
  const lang = p.$('lang'); lang.options = [{ textContent: 'English' }, { textContent: 'हिन्दी' }];
  lang.selectedIndex = 1; lang.value = 'hi-IN'; lang.onchange(); assert.equal(p.$('status').textContent, 'Voice language: हिन्दी. The microphone and read-aloud use it. It does not translate the answers.');
  lang.selectedIndex = 0; lang.value = 'en-IN'; lang.onchange(); assert.equal(p.$('status').textContent, 'Voice language: English. The microphone and read-aloud use it.'); });

// ---------- the three buttons under an answer, and "Read answers aloud": each press shows what it did ----------
const NOSAY = 'This device could not read that aloud.', SAYOFF = '"Read answers aloud" is now off.', NOCOPY = 'Copying is not allowed here. Select the text, or use Download.';
const three = (n) => Array.from({ length: n }, (_, i) => ({ status: 200, json: { reply: ['First answer, see https://example.org/page for more.', 'Second answer.', 'Third answer.'][i], links: [], sources: [] } }));

test('reading aloud: a new answer is read while the box is ticked, and the answer being read shows "Stop reading"', async () => {
  const p = openPage(three(2)); await p.settle(); const voice = p.speech; p.$('lang').value = 'hi-IN';
  assert.notEqual(p.$('speak').disabled, true); assert.equal(p.$('speak-no').textContent, '');
  await p.say('one');
  assert.deepEqual(voice.spoken.map((u) => u.text), ['', 'First answer, see link for more.']); // the first Send speaks once without a sound (some phones need that), then the answer is read, an address as the word "link"
  assert.equal(voice.spoken[1].lang, 'hi-IN'); // in the voice language chosen at the top
  const first = p.last(), read1 = first.all('button')[2]; assert.equal(read1.textContent, 'Read aloud'); // nothing is claimed before the voice really starts
  voice.spoken[1].onstart(); assert.equal(read1.textContent, 'Stop reading');
  let n = voice.stops; read1.click(); assert.equal(voice.stops, n + 1); assert.equal(read1.textContent, 'Read aloud'); // pressed while it reads: it stops
  voice.spoken[1].onend(); assert.equal(read1.textContent, 'Read aloud'); // a late word from the stopped voice changes nothing
  read1.click(); assert.equal(voice.spoken.length, 3); assert.equal(voice.spoken[2].text, 'First answer, see link for more.'); assert.equal(read1.textContent, 'Stop reading'); // pressed again: it reads, and shows so at once
  voice.spoken[2].onend(); assert.equal(read1.textContent, 'Read aloud'); // read to the end
  read1.click(); assert.equal(read1.textContent, 'Stop reading');
  n = voice.stops; p.$('msg').value = 'two'; p.$('f').onsubmit({ preventDefault() {} }); // a new message while the first answer is still being read
  assert.equal(voice.stops, n + 1); assert.equal(read1.textContent, 'Read aloud'); // the old reading stops the moment the visitor sends, not only when the next answer comes
  await p.settle();
  assert.deepEqual(voice.spoken.map((u) => u.text).slice(4), ['Second answer.']); // no second silent start, and the new answer is read
  const read2 = p.last().all('button')[2]; voice.spoken[4].onstart(); assert.equal(read2.textContent, 'Stop reading');
  read1.click(); assert.equal(read2.textContent, 'Read aloud'); assert.equal(read1.textContent, 'Stop reading'); // only one answer is read at a time, and only that one offers "Stop reading"
  voice.spoken[4].onend(); voice.spoken[4].onerror({ error: 'interrupted' }); assert.equal(read1.textContent, 'Stop reading'); assert.equal(p.$('hint').textContent, ''); }); // the last word of the voice that was stopped does not touch the answer now being read

test('unticking "Read answers aloud" stops the reading at once, and the page says what will happen', async () => {
  const p = openPage(three(3)); await p.settle(); const voice = p.speech, box = p.$('speak'), status = p.$('status');
  await p.say('one'); const read1 = p.last().all('button')[2]; voice.spoken[1].onstart(); assert.equal(read1.textContent, 'Stop reading');
  let n = voice.stops; box.checked = false; box.onchange(); assert.equal(voice.stops, n + 1); assert.equal(read1.textContent, 'Read aloud'); assert.equal(status.textContent, 'Answers will not be read aloud.');
  await p.say('two'); assert.equal(voice.spoken.length, 2); assert.deepEqual(buttons(p.last()), ['Copy', 'Download', 'Read aloud']); // not read, and it can still be read on request
  box.checked = true; box.onchange(); assert.equal(status.textContent, 'Answers will be read aloud.'); assert.equal(voice.spoken.length, 2); // ticking starts nothing by itself
  await p.say('three'); assert.equal(voice.spoken.length, 3); assert.equal(voice.spoken[2].text, 'Third answer.');
  const q = openPage(three(1)); await q.settle(); q.$('speak').checked = false; q.$('speak').onchange(); await q.say('one'); assert.equal(q.speech.spoken.length, 0); }); // unticked from the start: the page never speaks, not even the silent start

test('the microphone stops a reading before it listens, so the desk never hears itself', async () => {
  const p = openPage(three(1), ABOUT, { mic: true }); await p.settle(); const voice = p.speech;
  await p.say('one'); const read1 = p.last().all('button')[2]; voice.spoken[1].onstart(); assert.equal(read1.textContent, 'Stop reading');
  const n = voice.stops; p.$('mic').onclick(); assert.equal(voice.stops, n + 1); assert.equal(read1.textContent, 'Read aloud'); assert.equal(p.$('status').textContent, 'Listening…'); assert.equal(p.$('mic').getAttribute('aria-pressed'), 'true'); });

test('a device that cannot read aloud says so: once for new answers, with the box then off, and each time "Read aloud" is pressed', async () => {
  const p = openPage(three(2)); await p.settle(); const voice = p.speech, box = p.$('speak'), hint = p.$('hint');
  await p.say('one'); voice.spoken[1].onerror({ error: 'synthesis-failed' }); // the device has no voice
  assert.equal(box.checked, false); assert.equal(hint.textContent, NOSAY + ' ' + SAYOFF); assert.equal(hint.shown, 1); assert.equal(p.$('f').shown, 1); // and the line is brought into view, as every such line is
  await p.say('two'); assert.equal(voice.spoken.length, 2); assert.equal(hint.textContent, ''); // said once: the next answer is not tried, and the line went when the visitor sent
  const read2 = p.last().all('button')[2]; read2.click(); assert.equal(read2.textContent, 'Stop reading'); voice.spoken[2].onerror({ error: 'voice-unavailable' });
  assert.equal(read2.textContent, 'Read aloud'); assert.equal(hint.textContent, NOSAY); // asked for, it is tried, and the visitor is told why nothing is heard
  p.$('msg').value = 'x'; p.$('msg').oninput(); assert.equal(hint.textContent, '');
  read2.click(); voice.spoken[3].onerror({ error: 'interrupted' }); assert.equal(read2.textContent, 'Read aloud'); assert.equal(hint.textContent, ''); }); // a reading that something else stopped is not called a failure

test('a browser that cannot speak at all is not offered reading aloud', async () => {
  const p = openPage(three(1), ABOUT, { speech: false }); await p.settle();
  assert.equal(p.$('speak').checked, false); assert.equal(p.$('speak').disabled, true); assert.equal(p.$('speak-no').textContent, ' (not offered by this browser)');
  await p.say('one'); assert.equal(p.last().own, 'First answer, see https://example.org/page for more.'); assert.deepEqual(buttons(p.last()), ['Copy', 'Download']); });

test('Copy says "Copied" and copies the answer with its links written out; a browser that refuses is told to the visitor', async () => {
  const answer = [{ status: 200, json: { reply: 'The answer.', links: [{ title: 'Our courses', url: '/courses/' }], sources: [] } }], want = 'The answer.\n\nLinks\nOur courses: https://houseforlearning.com/courses/';
  const a = openPage(answer.slice(), ABOUT, { copy: 'new' }); await a.say('one'); const copyA = a.last().all('button')[0]; assert.equal(copyA.textContent, 'Copy');
  copyA.click(); await a.settle(); assert.deepEqual(a.copied, [want]); assert.equal(copyA.textContent, 'Copied'); assert.equal(a.$('hint').textContent, '');
  a.later(); assert.equal(copyA.textContent, 'Copy'); // after two seconds the button is ready again
  const b = openPage(answer.slice(), ABOUT, { copy: 'old' }); await b.say('one'); const copyB = b.last().all('button')[0]; // the newer way is refused, the older way works
  copyB.click(); await b.settle(); assert.deepEqual(b.copied, [want]); assert.equal(copyB.textContent, 'Copied'); assert.equal(copyB.focused, 1); assert.equal(b.document.body.children.length, 0); // the helper box is gone and the cursor is back on the button
  for (const env of [{ copy: 'refused' }, {}]) { // refused, or no way to copy at all
    const c = openPage(answer.slice(), ABOUT, env); await c.say('one'); const copyC = c.last().all('button')[0];
    copyC.click(); await c.settle(); assert.deepEqual(c.copied, []); assert.equal(copyC.textContent, 'Copy'); assert.equal(c.$('hint').textContent, NOCOPY); assert.equal(c.document.body.children.length, 0); } });

test('documents: the limits are explained before anything is sent', async () => {
  const p = openPage([{ status: 200, json: { reply: 'Read.', links: [], sources: [], read: [{ name: 'a.pdf', kind: 'PDF document', text: 50, pages: 1 }], notes: [] } }]); await p.settle();
  p.pick([file('big.pdf', 11_000_000)]); assert.equal(p.last().own, 'big.pdf is larger than 10 MB. Please send a smaller copy, or the pages that matter.'); assert.equal(p.$('files').children.length, 0);
  p.pick([file('empty.txt', 0)]); assert.equal(p.last().own, 'empty.txt is empty.');
  p.pick([file('a.pdf', 6_000_000), file('b.pdf', 5_000_000)]); assert.equal(p.last().own, 'b.pdf would take this message over 10 MB. Send it in a message of its own.'); assert.equal(p.$('files').children.length, 1);
  p.pick([1, 2, 3, 4, 5].map((i) => file(`n${i}.txt`, 100))); assert.equal(p.last().own, 'Up to 5 documents can go in one message. Send n5.txt in your next message.'); assert.equal(p.$('files').children.length, 5);
  p.$('files').children[4].all('button')[0].click(); assert.equal(p.$('files').children.length, 4); // a document can be taken out again
  assert.equal(p.calls.length, 1); // nothing has been sent so far
  await p.say('');
  const sent = p.calls[1]; assert.ok(sent.opts.body instanceof FormData); assert.equal(sent.opts.headers, undefined); assert.equal(sent.opts.body.getAll('files').length, 4); // sent as a form, as they are
  assert.equal(p.log()[p.log().length - 2].own, '4 documents'); assert.equal(p.last().all('small')[0].textContent, 'Read: a.pdf (PDF document, 1 page). '); assert.equal(p.$('files').children.length, 0); });

test('the size limit the page states is the one the desk gives (the site\'s second home takes less for one message)', async () => {
  const p = openPage([], { ...ABOUT, limits: { files: 5, bytes: 4_000_000 } }); await p.settle();
  p.pick([file('big.pdf', 5_000_000)]); assert.equal(p.last().own, 'big.pdf is larger than 4 MB. Please send a smaller copy, or the pages that matter.'); assert.equal(p.$('files').children.length, 0);
  p.pick([file('a.pdf', 3_000_000), file('b.pdf', 2_000_000)]); assert.equal(p.last().own, 'b.pdf would take this message over 4 MB. Send it in a message of its own.'); assert.equal(p.$('files').children.length, 1);
  assert.equal(p.calls.length, 1); }); // nothing has been sent

test('the page leaves room for the privacy bar, and stays a draft that loads nothing from outside', () => {
  const css = fs.readFileSync(path.join(pageDir, 'core.css'), 'utf8'), html = fs.readFileSync(path.join(pageDir, 'index.html'), 'utf8');
  assert.match(css, /padding-bottom:calc\(env\(safe-area-inset-bottom,0px\) \+ var\(--sc-bottom,0px\)\)/); // the site's privacy bar tells its height in --sc-bottom while it asks
  assert.match(html, /<meta name="robots" content="noindex">/); assert.match(html, /INTERNAL DRAFT: not public until the founder certifies it/);
  assert.match(html, /<label><input type="checkbox" id="speak" checked> Read answers aloud<span id="speak-no"><\/span><\/label>/); // the place where a browser that cannot speak is told so
  const hint = /<textarea id="msg"[^>]* placeholder="([^"]*)"/.exec(html)[1]; assert.ok(hint.length > 0 && hint.length <= 14, `the hint in the message box must fit a phone on one line (a longer one was cut off there): "${hint}"`);
  assert.match(css, /textarea::placeholder\{white-space:nowrap;overflow:hidden;text-overflow:ellipsis\}/);
  assert.match(html, /<p id="hint" class="hint" role="status"><\/p>\n<form id="f"/); // the line for "nothing to send yet" sits just above the message box, where a phone's keyboard does not cover it
  assert.match(css, /\.hint:empty\{margin:0;padding:0;border:0\}/); assert.ok(!/\.hint[^}]*display:none/.test(css)); // empty, it takes no room but stays on the page, so a screen reader hears it fill
  assert.match(css, /\nmain\{[^}]*min-height:0;overflow-y:auto\}/); assert.match(css, /#log\{flex:1;min-height:64px;overflow:auto/); // on a very short screen the desk scrolls: the message box and the foot are never left under the privacy bar
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)) assert.ok(!/^(?:[a-z]+:)?\/\//i.test(m[1]), m[1]);
  assert.ok(!/\beval\(|new Function\(|innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(CODE)); }); // the script never turns text into page code

// ---------- a copy of the page made by an outside service ----------
// A translation service can show a copy of the page under its own address; the site's own Language menu opens one. What a
// visitor wrote there would pass through that service. So in a copy the page asks the desk nothing and sends nothing.
const COPY = 'https://houseforlearning-com.translate.goog/ajan-sns/core/?_x_tr_sl=auto&_x_tr_tl=hi&_x_tr_hl=en';
const SHORT = 'The desk works on the original page only.';
test('in a translated copy the page asks the desk nothing and sends nothing, says why, and offers the way back', async () => {
  const p = openPage([{ status: 200, json: { reply: 'must never be asked' } }], ABOUT, { at: COPY, mic: true }); await p.settle();
  assert.equal(p.calls.length, 0, 'the copy asked the desk what it offers');
  assert.equal(p.log().length, 1);
  assert.equal(p.log()[0].own, 'This is a copy of the page made by an outside service, such as a translation service. The desk does not work in such a copy, so that nothing you write passes through that service.');
  assert.deepEqual(buttons(p.log()[0]), ['Open the original page']); // no Copy, Download or Read aloud on the page's own note
  const way = p.log()[0].all('button')[0]; assert.equal(way.shown, 1, 'on a very short screen the button must be brought into view');
  p.load(); assert.equal(way.shown, 2, 'and again once the whole page is laid out: the privacy bar comes later and takes room');
  assert.equal(p.$('status').textContent, SHORT); assert.equal(p.$('msg').placeholder, 'Original page only'); assert.ok(p.document.body.classList.contains('away'));
  for (const id of ['msg', 'mic', 'send', 'pick', 'speak', 'lang']) assert.equal(p.$(id).disabled, true, id + ' can still be used in the copy');
  assert.equal(p.$('studios').children.length, 0);
  // and if a press gets through all the same, nothing leaves: not a message, not a document, not a word from the microphone
  await p.say('my own words'); assert.equal(p.calls.length, 0, 'a message left the copy'); assert.equal(p.$('hint').textContent, SHORT); assert.equal(p.log().length, 1);
  p.$('hint').textContent = ''; p.pick([file('plan.pdf', 2000)]); await p.settle(); assert.equal(p.$('files').children.length, 0, 'a document was taken in the copy'); assert.equal(p.$('hint').textContent, SHORT);
  p.$('hint').textContent = ''; p.$('mic').click(); assert.equal(p.Listener.opened, undefined, 'the microphone opened in the copy'); assert.equal(p.$('hint').textContent, SHORT);
  assert.equal(p.calls.length, 0); assert.equal(p.speech.spoken.length, 0);
  // the way back: the address of the page itself, without what the translation service added to it
  p.log()[0].all('button')[0].click(); assert.equal(p.location.href, 'https://houseforlearning.com/ajan-sns/core/');
});

test('the way back from a copy is the page\'s own address, for every address the site is served under, and is never anything else', async () => {
  const back = async (at, base) => { const p = openPage([], ABOUT, { at, base }); await p.settle(); assert.equal(p.calls.length, 0, at); assert.match(p.log()[0].own, /^This is a copy of the page made by an outside service/, at); const b = p.log()[0].all('button')[0]; if (!b) return null; b.click(); return p.location.href; };
  assert.equal(await back('https://www-houseforlearning-com.translate.goog/ajan-sns/core/?_x_tr_sl=en&_x_tr_tl=ar'), 'https://www.houseforlearning.com/ajan-sns/core/');
  // in such an address a dot of the name is a hyphen and a hyphen is doubled: the draft's own test address has both
  assert.equal(await back('https://ajan--core--live--ready----houseforlearning-netlify-app.translate.goog/ajan-sns/core/?_x_tr_tl=fr'), 'https://ajan-core-live-ready--houseforlearning.netlify.app/ajan-sns/core/');
  // what the visitor's own address carried stays; only the service's additions go
  assert.equal(await back('https://houseforlearning-com.translate.goog/ajan-sns/core/?from=menu&_x_tr_sl=auto&_x_tr_tl=hi&_x_tr_hl=en&_x_tr_pto=wapp'), 'https://houseforlearning.com/ajan-sns/core/?from=menu');
  // a service that leaves its mark in the copy (a base address that is elsewhere) is known by that, whatever its own address is
  assert.equal(await back('https://reader.example/view/abc', 'https://houseforlearning.com/ajan-sns/core/'), 'https://houseforlearning.com/ajan-sns/core/');
  assert.equal(await back(COPY, 'https://houseforlearning.com/ajan-sns/core/?_x_tr_tl=hi#top'), 'https://houseforlearning.com/ajan-sns/core/');
  // never a "way back" that is not a plain https address, and never one that leads into another copy
  assert.equal(await back('https://reader.example/view/abc', 'http://houseforlearning.com/ajan-sns/core/'), null);
  assert.equal(await back('https://reader.example/view/abc', 'javascript:alert(1)'), null);
  assert.equal(await back('https://reader.example/view/abc', 'https://other-com.translate.goog/ajan-sns/core/'), null);
  // other translation services are known by their address. The page cannot tell its own address there, so it shows no button and says what to do.
  for (const at of ['https://www.translatetheweb.com/?from=en&to=fr&a=houseforlearning.com', 'https://ssl.microsofttranslator.com/bv.aspx?a=houseforlearning.com', 'https://www.translatoruser-int.com/translate?a=x', 'https://translate.yandex.com/translate?url=x', 'https://z5h64q92x9.net/proxy_u/en-ru/houseforlearning.com/', 'https://translated.turbopages.org/proxy_u/en-ru/x', 'https://papago.naver.net/website?url=x', 'https://fanyi.baidu.com/transpage?query=x', 'https://translate.baiducontent.com/transpage?query=x', 'https://translate.googleusercontent.com/translate_c?u=x', 'https://translate.google.com/translate?u=x']) {
    const p = openPage([{ status: 200, json: { reply: 'must never be asked' } }], ABOUT, { at }); await p.settle(); assert.equal(p.calls.length, 0, at);
    assert.match(p.log()[0].own, /so that nothing you write passes through that service\. Please open the page itself on our website\.$/, at); assert.deepEqual(buttons(p.log()[0]), [], at);
    await p.say('hello'); assert.equal(p.calls.length, 0, at); assert.equal(p.$('msg').disabled, true, at);
  }
});

test('a copy shown inside a frame: the way back opens the page itself in the whole tab, and a frame that may not leave is given the address in words', async () => {
  // Several translation services show their copy inside a frame of their own page. The page itself does not open inside another
  // site's frame, so a way back that only changed the frame would end in an empty frame: it has to change the whole tab.
  const HOME = 'https://houseforlearning.com/ajan-sns/core/', framed = { at: 'https://z5h64q92x9.net/proxy_u/en-hi/https/houseforlearning.com/ajan-sns/core/', base: HOME };
  const p = openPage([], ABOUT, { ...framed, frame: 'open' }); await p.settle();
  assert.equal(p.calls.length, 0); assert.deepEqual(buttons(p.log()[0]), ['Open the original page']);
  p.log()[0].all('button')[0].click();
  assert.equal(p.tab.href, HOME, 'the whole tab must open the page itself'); assert.equal(p.location.href, framed.at, 'the frame alone was sent to the page, where it would stay empty');
  // a frame that is not allowed to change the tab: the press must not be silent, and must not leave a dead button behind
  const q = openPage([], ABOUT, { ...framed, frame: 'shut' }); await q.settle();
  q.log()[0].all('button')[0].click();
  assert.equal(q.tab.tried, 1); assert.equal(q.tab.href, 'https://service.example/view'); assert.equal(q.location.href, framed.at, 'the frame was sent to the page, where it would stay empty');
  assert.deepEqual(buttons(q.log()[0]), [], 'a button that can do nothing was left on the page');
  assert.equal(q.log()[0].all('div')[0].textContent, 'Please open this address in a new tab: ' + HOME);
  assert.equal(q.calls.length, 0); await q.say('hello'); assert.equal(q.calls.length, 0, 'a message left the copy');
  // shown in the whole tab, as the site's Language menu opens it, the tab is the page's own window: the same press changes that
  const t = openPage([], ABOUT, { at: COPY }); await t.settle(); t.log()[0].all('button')[0].click(); assert.equal(t.location.href, HOME); assert.equal(t.tab.href, 'https://service.example/view');
});

test('with the script not running, nothing a visitor writes can be sent: no field of the page has a name, and the form has no address of its own', () => {
  // A browser sends a form by itself when the page's script has not loaded, and puts every named field into the address it opens.
  // In a copy made by an outside service that address is the service's. With no named field, such a press carries nothing.
  const html = fs.readFileSync(path.join(pageDir, 'index.html'), 'utf8'), form = /<form\b[^>]*>[\s\S]*?<\/form>/i.exec(html);
  assert.ok(form, 'the page has no form'); assert.equal((html.match(/<form\b/gi) || []).length, 1);
  assert.match(form[0], /^<form id="f" autocomplete="off">/, 'the form must not name an address or a way of sending of its own');
  for (const field of html.match(/<(?:input|textarea|select|button|output|object|fieldset)\b[^>]*>/gi) || []) assert.doesNotMatch(field, /\sname\s*=/i, 'a field with a name would be put into an address: ' + field);
  assert.ok(/<textarea id="msg"/.test(form[0]) && /<input id="pick" type="file"/.test(form[0]), 'the message box and the document picker are the fields this is about');
  assert.doesNotMatch(html, /\sform(?:action|method)?\s*=/i, 'no button or field may send the form somewhere by itself');
});

test('the page itself is never taken for a copy: the site, its second home, a test machine, and a name that only looks like one', async () => {
  for (const at of ['https://houseforlearning.com/ajan-sns/core/', 'https://www.houseforlearning.com/ajan-sns/core/?x=1', 'https://ajan-core-live-ready--houseforlearning.netlify.app/ajan-sns/core/', 'https://hfl-pass.com/ajan-sns/core/', 'http://127.0.0.1:18130/ajan-sns/core/', 'http://localhost:8080/ajan-sns/core/', 'https://translate.houseforlearning.com/ajan-sns/core/', 'https://translate-goog.example/ajan-sns/core/', 'https://mytranslate.goog.example/ajan-sns/core/']) {
    for (const base of [undefined, at, new URL('/', at).href]) { // a browser reports the page's own address as the base; a site may also set one of its own
      const p = openPage([{ status: 200, json: { reply: 'Here.' } }], ABOUT, { at, base }); await p.settle();
      assert.equal(p.calls.length, 1, at + ' did not ask the desk what it offers'); assert.match(p.log()[0].own, /^Hello, I am the Ajan SNS desk\./, at);
      assert.notEqual(p.$('msg').disabled, true, at); assert.ok(!p.document.body.classList.contains('away'), at);
      await p.say('hello'); assert.equal(p.calls.length, 2, at); assert.equal(p.last().own, 'Here.', at);
    }
  }
});
