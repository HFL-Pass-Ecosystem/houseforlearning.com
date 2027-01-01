// The voice guide's code and styles are this website's own files. No other address may run code or styles on our pages;
// only the call itself goes to the voice service. Run: node --test tests/voice-guide.test.mjs   (no packages, no network)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const siteJs = read('site/assets/site.js');
const block = siteJs.slice(siteJs.indexOf('/* MEERA-VAANI:START'), siteJs.indexOf('/* MEERA-VAANI:END */'));
const service = (block.match(/'data-server',\s*'([^']+)'/) || [])[1] || '';
const host = service.replace(/^https:\/\//, '');
const policy = (read('netlify.toml').match(/Content-Security-Policy\s*=\s*"([^"]+)"/) || [])[1] || '';
const allowed = (name) => (policy.split(';').map((s) => s.trim()).find((s) => s.startsWith(name + ' ')) || '').split(/\s+/).slice(1);
const FILES = ['widget.js', 'call.js', 'mic-worklet.js', 'widget.css'];

test('the page takes the voice guide button from this site, and names the voice service only for the call', () => {
  assert.ok(block.length > 100, 'the loader is in site.js');
  assert.match(block, /s\.src = base \+ 'vaani\/widget\.js';/);
  assert.doesNotMatch(block, /\.src\s*=\s*['"]https?:/, 'no code from another address');
  assert.match(service, /^https:\/\/[a-z0-9.-]+$/, 'the voice service is named as a plain https address');
});

test('the four files of the voice guide are files of this site', () => {
  for (const f of FILES) assert.ok(fs.statSync(path.join(ROOT, 'site/assets/vaani', f)).size > 500, f);
});

// The four files were copied from the voice service's own files at its version 12d97047 (live there since 15 Dec 2026).
// What differs from them is listed in the pull request that added this test. A change to any of them must be deliberate:
// check it as a release of this site, then put its new fingerprint here.
const CHECKED = {
  'widget.js': '645b2a1054d5b6f456ffd205b656f813f7ae4cc274e8f1eab5440243186e0d5b',
  'call.js': '89eb2aaf4ef8682055d727318f5bab67b83cebde5b4ab37dd1005c7eacde8a78',
  'mic-worklet.js': '1afa816be8435d83537742547f541b8af30166c80ea0e384596367b8aeabadd9',
  'widget.css': '1549b5f269fda7040b7daf397f6482553880b8ef9d67feb8011333f6c2c09fd0'
};

test('the four files are exactly the checked ones', () => {
  for (const [f, want] of Object.entries(CHECKED))
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'site/assets/vaani', f))).digest('hex'), want, f);
});

test('the button takes its styles, its call code and its microphone code from its own folder', () => {
  const w = read('site/assets/vaani/widget.js'), c = read('site/assets/vaani/call.js');
  for (const s of ['`${home}widget.css`', 'import(`${home}call.js`)', 'worklet: `${home}mic-worklet.js`']) assert.ok(w.includes(s), s);
  assert.ok(!w.includes('${server}/static/'), 'nothing is fetched from the static folder of the voice service');
  assert.ok(w.includes('fetch(`${server}/widget/config/${key}`)'), 'the settings of the call come from the voice service');
  assert.ok(c.includes('this.ctx.audioWorklet.addModule(this.worklet)'), 'the microphone code is the one the page gives');
});

test('the button writes its label as plain text, and nothing that varies goes into the page as markup', () => {
  const w = read('site/assets/vaani/widget.js');
  const markup = [...w.matchAll(/innerHTML\s*=\s*(`[^`]*`|'[^']*'|"[^"]*")/g)].map((m) => m[1]);
  assert.equal(markup.length, 2, 'two places write markup: the fixed frame of the button, and emptying the panel');
  for (const m of markup) assert.ok(!m.includes('${'), 'a value was put into markup: ' + m.slice(0, 60));
  assert.equal((w.match(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/g) || []).length, 2, 'no other way of writing markup');
  assert.ok(w.includes("btn.setAttribute('aria-label', label); text.textContent = label;"), 'the label is set as text');
  assert.ok(w.includes('d.textContent = t;'), 'the lines of a call are set as text');
});

test('the page policy lets only this site run code, and only this site and the font sheets give styles', () => {
  assert.deepEqual(allowed('script-src'), ["'self'"]);
  assert.deepEqual(allowed('style-src'), ["'self'", 'https://fonts.googleapis.com']);
  for (const d of ['default-src', 'script-src', 'style-src', 'font-src', 'img-src', 'form-action'])
    assert.ok(!allowed(d).some((x) => x.includes(host)), d + ' does not name the voice service');
});

test('the page policy still lets the call reach the voice service', () => {
  assert.ok(allowed('connect-src').includes('https://' + host), 'the settings of the call');
  assert.ok(allowed('connect-src').includes('wss://' + host), 'the call itself');
});

test('no page, script or style of the site names the voice service anywhere else', () => {
  const found = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f);
    else if (/\.(html|m?js|css|json|webmanifest)$/.test(e.name) && fs.readFileSync(f).includes(host)) found.push(path.relative(ROOT, f).split(path.sep).join('/'));
  } };
  walk(path.join(ROOT, 'site'));
  assert.deepEqual(found, ['site/assets/site.js']);
});

test('the call code still works as before: own voice and noise are ignored, one turn is sent, a tap stops the guide', async () => {
  const spoken = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  globalThis.speechSynthesis = { getVoices: () => [{ name: 'Desktop voice', lang: 'en-IN' }], speak: (u) => spoken.push(u), cancel: () => {} };
  let running = false;
  globalThis.window = { SpeechRecognition: class { start() { running = true; } abort() { running = false; this.onend && this.onend(); } stop() { running = false; } } };
  const { VaaniCall, isEcho, isNoise, pickVoice } = await import('data:text/javascript,' + encodeURIComponent(read('site/assets/vaani/call.js')));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const result = (text, confidence = 0.9) => ({ resultIndex: 0, results: [Object.assign([{ transcript: text, confidence }], { isFinal: true })] });
  const sent = [];
  const call = new VaaniCall({ server: 'https://voice.example', agentId: 'a', key: 'k' });
  assert.equal(call.worklet, 'https://voice.example/static/mic-worklet.js', 'without a page address the old one is used');
  assert.equal(new VaaniCall({ server: 'https://voice.example', worklet: 'https://site.example/assets/vaani/mic-worklet.js' }).worklet, 'https://site.example/assets/vaani/mic-worklet.js');
  call.ws = { readyState: 1, send: (s) => sent.push(JSON.parse(s)) };
  call.lang = 'en-IN'; call.endSilenceMs = 50;
  call.startRecognition();
  assert.equal(running, true);
  call.say('Welcome to the learning guide. How can I help you today?');
  assert.equal(running, false, 'the microphone closes while the guide speaks');
  call.rec.onresult(result('welcome to the learning guide'));
  assert.equal(sent.length, 0, 'its own voice is ignored');
  spoken.at(-1).onend();
  await sleep(800);
  assert.equal(running, true, 'the microphone opens again');
  call.rec.onresult(result('how can I help you today'));
  call.rec.onresult(result('hmm'));
  call.rec.onresult(result('blip', 0.2));
  assert.equal(sent.length, 0, 'a late echo and noise are dropped');
  call.rec.onresult(result('I want a course on soil science'));
  call.rec.onresult(result('I want a course on soil science'));
  call.rec.onresult(result('for beginners'));
  await sleep(120);
  assert.deepEqual(sent, [{ type: 'text', text: 'I want a course on soil science for beginners' }], 'one turn, the repeat dropped');
  call.say('Sure. Which level suits you?');
  call.interrupt();
  assert.deepEqual(sent.at(-1), { type: 'barge_in' }, 'a tap stops the guide');
  assert.equal(isEcho('yes please', 'say yes please to confirm'), false);
  assert.equal(isNoise('हाँ', 0.8), false);
  assert.equal(pickVoice([{ name: 'Desktop voice', lang: 'en-IN' }, { name: 'Online (Natural) voice', lang: 'en-IN' }], 'en-IN').name, 'Online (Natural) voice');
  spoken.forEach((u) => u.onend && u.onend());   // lets the speech timers go, so the test ends at once
  call.cleanup();
});
