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
  all(tag) { const out = []; const walk = (e) => { for (const c of e.children) { if (c.tagName === tag.toUpperCase()) out.push(c); walk(c); } }; walk(this); return out; }
}
// "answers" is what the desk says to each request, in order: { status, json } or { status, text } or 'drop' (the line fails)
function openPage(answers = [], about = { studios: [{ id: 'summary', name: 'Summary Studio', blurb: 'The main points.' }, { id: 'actions', name: 'Action Plan Studio', blurb: 'Who does what.' }], limits: { files: 5, bytes: 10_000_000 } }) {
  const byId = new Map(), calls = [];
  const document = { getElementById: (id) => { if (!byId.has(id)) { const e = new El('div'); e.id = id; byId.set(id, e); } return byId.get(id); }, createElement: (t) => new El(t), addEventListener() {}, body: new El('body') };
  const reply = (a) => ({ ok: a.status >= 200 && a.status < 300, status: a.status, json: async () => a.json, text: async () => (a.text !== undefined ? a.text : JSON.stringify(a.json)) });
  const fetch = (url, opts) => { calls.push({ url, opts: opts || null }); if (!opts || !opts.method || opts.method === 'GET') return Promise.resolve(reply({ status: 200, json: about })); const a = answers.shift(); return !a || a === 'drop' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(reply(a)); };
  const box = { document, navigator: {}, location: { href: 'https://houseforlearning.com/ajan-sns/core/' }, fetch, FormData, Blob, URL, setTimeout, clearTimeout };
  box.window = box;
  vm.runInNewContext(CODE, box, { filename: 'core.js' });
  const $ = document.getElementById, settle = async () => { for (let i = 0; i < 6; i++) await new Promise((ok) => setImmediate(ok)); };
  return { $, calls, settle, log: () => $('log').children, last: () => $('log').children[$('log').children.length - 1],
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
  assert.equal(p.calls.length, 1); assert.equal(p.log().length, 1); // nothing was sent, and nothing was added to the conversation
  await p.say('   \n '); assert.equal(hint.textContent, NOTHING); assert.equal(msg.focused, 2); assert.equal(p.calls.length, 1); // spaces alone are nothing
  msg.value = 'h'; msg.oninput(); assert.equal(hint.textContent, ''); // typing takes the line away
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

test('the page leaves room for the privacy bar, and stays a draft that loads nothing from outside', () => {
  const css = fs.readFileSync(path.join(pageDir, 'core.css'), 'utf8'), html = fs.readFileSync(path.join(pageDir, 'index.html'), 'utf8');
  assert.match(css, /padding-bottom:calc\(env\(safe-area-inset-bottom,0px\) \+ var\(--sc-bottom,0px\)\)/); // the site's privacy bar tells its height in --sc-bottom while it asks
  assert.match(html, /<meta name="robots" content="noindex">/); assert.match(html, /INTERNAL DRAFT: not public until the founder certifies it/);
  const hint = /<textarea id="msg"[^>]* placeholder="([^"]*)"/.exec(html)[1]; assert.ok(hint.length > 0 && hint.length <= 14, `the hint in the message box must fit a phone on one line (a longer one was cut off there): "${hint}"`);
  assert.match(css, /textarea::placeholder\{white-space:nowrap;overflow:hidden;text-overflow:ellipsis\}/);
  assert.match(html, /<p id="hint" class="hint" role="status"><\/p>\n<form id="f"/); // the line for "nothing to send yet" sits just above the message box, where a phone's keyboard does not cover it
  assert.match(css, /\.hint:empty\{margin:0;padding:0;border:0\}/); assert.ok(!/\.hint[^}]*display:none/.test(css)); // empty, it takes no room but stays on the page, so a screen reader hears it fill
  assert.match(css, /\nmain\{[^}]*min-height:0;overflow-y:auto\}/); assert.match(css, /#log\{flex:1;min-height:64px;overflow:auto/); // on a very short screen the desk scrolls: the message box and the foot are never left under the privacy bar
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)) assert.ok(!/^(?:[a-z]+:)?\/\//i.test(m[1]), m[1]);
  assert.ok(!/\beval\(|new Function\(|innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(CODE)); }); // the script never turns text into page code
