// The separate worker that reads documents for the Ajan SNS desk, so that a heavy or hostile file can never hold up the pages:
// one request at a time, a hard stop for a request that runs on, a fresh worker after a failure, and no reading at all on the
// pages' own thread when the worker cannot be started.
import test, { after } from 'node:test'; import assert from 'node:assert';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { EventEmitter } from 'node:events';
delete process.env.AJAN_WORKER; delete process.env.NETLIFY; delete process.env.AWS_LAMBDA_FUNCTION_NAME; delete process.env.LAMBDA_TASK_ROOT;
process.env.AJAN_REFRESH = 'off';
import { makePool, runJob, poolState, closePool, refreshKnowledge, cpuQuota } from '../netlify/functions/_ajan_worker.mjs';
import { makePacer, makeBudget } from '../netlify/functions/_ajan_scan.mjs';
import { knowledge } from '../netlify/functions/_ajan_know.mjs'; import { answer } from '../netlify/functions/_ajan_core.mjs';
import { xls, docx } from './helpers/ajan-fixtures.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajan-worker-')), pools = [];
after(() => { for (const p of pools) p.close(); closePool(); fs.rmSync(dir, { recursive: true, force: true }); });
const script = (name, body) => { const f = path.join(dir, name); fs.writeFileSync(f, `import { parentPort, workerData } from 'node:worker_threads';\n${body}\n`); return f; };
const pool = (o) => { const p = makePool(o); pools.push(p); return p; };
const code = async (p) => { try { await p; } catch (e) { return e.code; } return 'answered'; };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// a stand-in worker that does as it is told: wait, run on for ever, stop, fail, or use up its memory
const OBEY = script('obey.mjs', `let n = 0; const mark = workerData.knowledge ? workerData.knowledge.mark : 'none';
parentPort.on('message', (job) => {
  const i = job.input, reply = () => parentPort.postMessage({ id: job.id, ok: true, result: { said: i.message, order: ++n, bytes: job.body ? job.body.byteLength : 0, mark, ms: job.ms, wantDoc: job.wantDoc, pace: workerData.pace } });
  if (i.hang) for (;;) { /* runs on for ever */ }
  if (i.exit) process.exit(3);
  if (i.fail) { parentPort.postMessage({ id: job.id, ok: false, error: 'reader fault' }); return; }
  if (i.fill) { const hold = []; for (;;) hold.push(new Array(100000).fill('x' + hold.length)); }
  if (i.blocks) { const hold = []; for (;;) hold.push(Buffer.alloc(8 * 1024 * 1024, 1)); }
  if (i.wait) setTimeout(reply, i.wait); else reply();
});
parentPort.postMessage({ ready: true });`);

test('requests are read one at a time, in the order they came', async () => {
  const p = pool({ file: OBEY }), got = await Promise.all([p.run({ message: 'a', wait: 60 }), p.run({ message: 'b' }), p.run({ message: 'c', wait: 10 })]);
  assert.deepEqual(got.map((r) => [r.said, r.order]), [['a', 1], ['b', 2], ['c', 3]]); assert.deepEqual(p.state(), { worker: true, ready: true, busy: false, waiting: 0, noWorkerUntil: 0, fresh: false }); });
test('the bytes of a request are handed over, not copied, and the settings travel with it', async () => {
  const p = pool({ file: OBEY, ms: 1234 }), body = new Uint8Array(50000).buffer, r = await p.run({ message: 'file' }, { body, wantDoc: true });
  assert.equal(r.bytes, 50000); assert.equal(body.byteLength, 0); assert.equal(r.ms, 1234); assert.equal(r.wantDoc, true); });
test('a request that runs on is stopped, and the next one is read by a fresh worker', async () => {
  const p = pool({ file: OBEY, ms: 150, grace: 100 }), t = performance.now(), hung = p.run({ message: 'slow', hang: true }), next = p.run({ message: 'after' });
  assert.equal(await code(hung), 'too-slow'); const took = performance.now() - t; assert.ok(took >= 240 && took < 2000, `stopped after ${Math.round(took)} ms`);
  const r = await next; assert.equal(r.said, 'after'); assert.equal(r.order, 1); }); // order 1: a new worker, the old one is gone
test('a worker that stops or fails only loses its own request', async () => {
  const p = pool({ file: OBEY });
  assert.equal(await code(p.run({ message: 'x', exit: true })), 'bad'); assert.equal((await p.run({ message: 'ok 1' })).said, 'ok 1');
  assert.equal(await code(p.run({ message: 'x', fail: true })), 'bad'); assert.equal((await p.run({ message: 'ok 2' })).order, 2); // a reader fault is answered by the same worker, which carries on
  const three = await Promise.all([code(p.run({ message: 'x', exit: true })), code(p.run({ message: 'waiting 1' })), code(p.run({ message: 'waiting 2' }))]); assert.deepEqual(three, ['bad', 'answered', 'answered']); }); // those waiting are not lost
test('a request that fills the memory is stopped, whatever kind of memory it is, and the next one is read', async () => {
  const p = pool({ file: OBEY, heapMb: 48, memMb: 96, watchMs: 20 }), before = process.memoryUsage.rss();
  let t = performance.now(); assert.equal(await code(p.run({ message: 'x', fill: true })), 'too-large'); assert.ok(performance.now() - t < 4000); // the worker's own memory
  assert.equal((await p.run({ message: 'ok 1' })).said, 'ok 1');
  t = performance.now(); assert.equal(await code(p.run({ message: 'x', blocks: true })), 'too-large'); assert.ok(performance.now() - t < 4000); // memory outside the worker's own ceiling
  assert.equal((await p.run({ message: 'ok 2' })).said, 'ok 2'); p.close(); await sleep(300);
  const after = process.memoryUsage.rss(); assert.ok(after - before < 200e6, `the memory came back: ${Math.round((after - before) / 1e6)} MB more than before`); });
test('the pages come first when the server is short of memory', async () => {
  let used = 300;
  const p = pool({ file: OBEY, limit: 1000, rss: () => used, watchMs: 10, recycleMb: 1e9 });
  assert.equal((await p.run({ message: 'room enough' })).said, 'room enough'); assert.equal(p.state().worker, true);
  used = 701; assert.deepEqual(await Promise.all([code(p.run({ message: 'a' })), code(p.run({ message: 'b' }))]), ['no-room', 'no-room']); assert.equal(p.state().worker, false); // past seven tenths: nothing is started and the idle worker is let go
  used = 300; const slow = p.run({ message: 'reading', wait: 400 }); await sleep(120); used = 801; // past four fifths while a request is read
  assert.equal(await code(slow), 'too-large'); assert.equal(p.state().worker, false);
  used = 300; assert.equal((await p.run({ message: 'again' })).said, 'again'); });
test('a worker that needed much memory for one request is let go as soon as it has answered', async () => {
  let used = 100e6; const p = pool({ file: OBEY, rss: () => used, limit: 0, recycleMb: 64 });
  assert.equal((await p.run({ message: 'light' })).order, 1); assert.equal((await p.run({ message: 'light too' })).order, 2); // the same worker, kept warm
  const heavy = p.run({ message: 'heavy', wait: 60 }); await sleep(20); used = 100e6 + 80 * 1048576; assert.equal((await heavy).order, 3); await sleep(20);
  assert.equal(p.state().worker, false); used = 100e6; assert.equal((await p.run({ message: 'next' })).order, 1); }); // a new worker
test('a fault that a worker reports while it is being stopped cannot stop the server', async () => {
  const made = []; // a stand-in that reports "out of memory" a moment after it was told to stop, as a real worker can
  class Late extends EventEmitter { constructor() { super(); made.push(this); setTimeout(() => this.emit('message', { ready: true }), 1); } postMessage() {} ref() {} unref() {}
    terminate() { setTimeout(() => { this.emit('error', Object.assign(new Error('late'), { code: 'ERR_WORKER_OUT_OF_MEMORY' })); this.emit('exit', 1); }, 5); return Promise.resolve(1); } }
  const p = pool({ create: () => new Late(), ms: 20, grace: 10 });
  assert.equal(await code(p.run({ message: 'never answered' })), 'too-slow'); await sleep(40); // the late fault arrives here; unheard, it would end this test run
  assert.equal(made.length, 1); assert.ok(made[0].listenerCount('error') >= 1); assert.equal(p.state().worker, false); });
test('on a small host the worker rests between stretches of work, so the pages always find processor time', async () => {
  const files = (o) => (f) => o[f] || ''; // what the host says about itself, in each of the layouts in use
  assert.equal(cpuQuota(files({ '/proc/self/cgroup': '0::/', '/sys/fs/cgroup/cpu.max': '50000 100000' })), 0.5);
  assert.equal(cpuQuota(files({ '/proc/self/cgroup': '0::/app/web', '/sys/fs/cgroup/app/web/cpu.max': '200000 100000', '/sys/fs/cgroup/cpu.max': 'max 100000' })), 2);
  assert.equal(cpuQuota(files({ '/proc/self/cgroup': '0::/', '/sys/fs/cgroup/cpu.max': 'max 100000' })), 0); // no limit
  assert.equal(cpuQuota(files({ '/proc/self/cgroup': '3:cpu,cpuacct:/kube/pod1\n2:memory:/kube/pod1', '/sys/fs/cgroup/cpu,cpuacct/cpu.cfs_quota_us': '100000', '/sys/fs/cgroup/cpu,cpuacct/cpu.cfs_period_us': '100000' })), 1);
  assert.equal(cpuQuota(files({ '/proc/self/cgroup': '1:cpu:/small', '/sys/fs/cgroup/cpu/small/cpu.cfs_quota_us': '25000', '/sys/fs/cgroup/cpu/small/cpu.cfs_period_us': '100000', '/sys/fs/cgroup/cpu/cpu.cfs_quota_us': '-1' })), 0.25);
  assert.equal(cpuQuota(files({ '/proc/self/cgroup': '1:cpu:/', '/sys/fs/cgroup/cpu/cpu.cfs_quota_us': '-1', '/sys/fs/cgroup/cpu/cpu.cfs_period_us': '100000' })), 0); assert.equal(cpuQuota(files({})), 0); assert.equal(cpuQuota(() => 'nonsense'), 0);
  const share = async (cpus) => (await pool({ file: OBEY, cpus }).run({ message: 'x' })).pace; // the share of one processor the worker keeps to
  assert.equal(await share(0.5), 0.3); assert.equal(await share(1), 0.6); assert.equal(await share(2), 0); assert.equal(await share(0), 0);
  const spin = (ms) => { const end = performance.now() + ms; while (performance.now() < end) { /* work */ } };
  const timed = (pace) => { const t = performance.now(); for (let i = 0; i < 40; i++) { spin(3); pace(); } return performance.now() - t; }; // 120 ms of work
  const free = timed(makePacer(0)), quarter = timed(makePacer(0.25)); assert.ok(free < 200, `without a share: ${Math.round(free)} ms`); assert.ok(quarter > 330 && quarter < 1500, `at a quarter: ${Math.round(quarter)} ms`);
  assert.ok(timed(makePacer(1)) < 200); assert.ok(timed(makePacer(7)) < 200); assert.ok(timed(makePacer(-1)) < 200);
  const whole = makePacer(0.25), t1 = performance.now(); spin(60); const owed = whole.settle(); assert.ok(owed > 150 && owed < 260, `owed ${Math.round(owed)} ms`); assert.ok(performance.now() - t1 > 200); // work that never paused is paid for at its end
  const part = makePacer(0.25); for (let i = 0; i < 20; i++) { spin(3); part(); } assert.ok(part.settle() < 40); assert.equal(makePacer(0).settle(), 0); // work that paused on the way owes next to nothing
  const capped = makePacer(0.1), t2 = performance.now(); spin(40); capped.settle(50); assert.ok(performance.now() - t2 < 200); // and a rest is never longer than it is allowed to be
  { let n = 0; const pacer = () => { n++; }; pacer.settle = () => 0; // an answer rests between its steps: after each file, after the studio, and while the library is made ready
    const K2 = { ...knowledge(), index: knowledge().index.slice() }; answer({ message: 'a summary please', files: [{ name: 'a.txt', text: 'The plan is on time. '.repeat(40) }, { name: 'b.txt', text: 'The budget holds. '.repeat(40) }] }, K2, { pacer });
    assert.ok(n >= 3 + Math.floor(K2.index.length / 64), `rested ${n} times`); const first = n; answer({ message: 'a summary please' }, K2, { pacer }); assert.ok(n - first >= 1 && n - first < 8, 'the library is made ready only once'); }
  const b = makeBudget({ pace: 0.25, ms: 60000 }), t = performance.now(); for (let i = 0; i < 30; i++) { spin(3); b.check(); } assert.ok(performance.now() - t > 250); // a reader that checks its time rests as well
  const late = makeBudget({ pace: 0.25, ms: 40 }); assert.throws(() => { for (let i = 0; i < 100; i++) { spin(3); late.check(); } }, { code: 'too-slow' }); }); // and the rests count toward its time
test('when the worker cannot be started, documents are declined and nothing is read on the pages\' thread', async () => {
  let inPlace = 0;
  const broken = pool({ file: script('broken.mjs', 'throw new Error("cannot start");'), retryMs: 300, inPlace: () => { inPlace++; return {}; } });
  assert.deepEqual(await Promise.all([code(broken.run({ message: 'a' })), code(broken.run({ message: 'b' }))]), ['no-worker', 'no-worker']);
  const t = performance.now(); assert.equal(await code(broken.run({ message: 'c' })), 'no-worker'); assert.ok(performance.now() - t < 50); assert.ok(broken.state().noWorkerUntil > Date.now()); // declined at once for a while
  await sleep(330); assert.equal(await code(broken.run({ message: 'd' })), 'no-worker'); // then it is tried again
  const missing = pool({ file: path.join(dir, 'no-such-file.mjs'), inPlace: () => { inPlace++; return {}; } }); assert.equal(await code(missing.run({ message: 'e' })), 'no-worker');
  assert.equal(inPlace, 0); });
test('an idle worker is let go and a new one starts when it is needed', async () => {
  const p = pool({ file: OBEY, idleMs: 60 }); assert.equal((await p.run({ message: 'one' })).order, 1); assert.equal(p.state().worker, true);
  await sleep(150); assert.equal(p.state().worker, false); assert.equal((await p.run({ message: 'two' })).order, 1); });
test('what the desk knows is renewed without dropping a request', async () => {
  const p = pool({ file: OBEY }); assert.equal((await p.run({ message: 'before' })).mark, 'none');
  const during = p.run({ message: 'during', wait: 50 }); p.renew({ index: [{ t: 'x', u: '/x', d: '', k: '' }], mark: 'new' });
  assert.equal((await during).mark, 'none'); assert.equal((await p.run({ message: 'after' })).mark, 'new'); assert.equal(p.state().fresh, true); }); // the request in hand finishes first
test('closing the pool answers everyone who was waiting', async () => {
  const p = pool({ file: OBEY }), a = code(p.run({ message: 'a', wait: 500 })), b = code(p.run({ message: 'b' })); await sleep(80); p.close(); assert.deepEqual(await Promise.all([a, b]), ['bad', 'bad']); });

// ---------- the real worker ----------
const note = 'The campus plan must be approved by 15 March 2027. We should send the quotation to the supplier before the deadline. Please review the safety checklist first.';
test('the desk\'s own worker reads a document and answers it', async () => {
  const a = await runJob({ message: 'the action items please', files: [{ name: 'p.txt', text: note }] }); assert.equal(a.studio, 'Action Plan Studio'); assert.match(a.output, /approved by 15 March 2027/); assert.equal(a.document, undefined);
  const file = docx(['The visit is on Monday.', 'Bring the signed forms and the keys.']), body = new Uint8Array(file.length + 10); body.set(file, 10); // the file sits inside the bytes of a form
  const b = await runJob({ message: '', files: [{ name: 'v.docx', start: 10, end: 10 + file.length }] }, { body: body.buffer, wantDoc: true }); assert.equal(b.read[0].kind, 'Word document'); assert.equal(b.document, 'The visit is on Monday.\nBring the signed forms and the keys.');
  assert.equal(poolState().worker, true); assert.equal(poolState().busy, false); });
test('the pages are not held up while the worker reads a heavy file', async () => {
  const n = 600000, cells = Buffer.alloc(n * 12); for (let i = 0; i < n; i++) { const o = i * 12; cells.writeUInt16LE(0x0205, o); cells.writeUInt16LE(8, o + 2); cells.writeUInt16LE(i & 1, o + 4); cells.writeUInt16LE(79, o + 6); cells[o + 10] = 1; }
  const heavy = xls([{ name: 'S', rows: [['a', 1]] }], { tail: cells }), body = new Uint8Array(heavy).buffer; // 600,000 cells that jump between two rows: over a second of reading
  let last = performance.now(), worst = 0, ticks = 0; const beat = setInterval(() => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; ticks++; }, 10);
  const t = performance.now(), a = await runJob({ message: '', files: [{ name: 'heavy.xls', start: 0, end: heavy.length }] }, { body }); clearInterval(beat);
  const took = performance.now() - t; assert.equal(a.read[0].kind, 'Excel workbook (older format)'); assert.ok(took > 150, `the file was meant to be heavy, it took ${Math.round(took)} ms`);
  assert.ok(worst < 400, `the pages' thread stood still for ${Math.round(worst)} ms`); assert.ok(ticks > took / 40, `only ${ticks} beats in ${Math.round(took)} ms`); });
test('on a host that runs each request by itself no worker is used', async () => {
  closePool(); process.env.AJAN_WORKER = 'off';
  try { const a = await runJob({ message: '', files: [{ name: 'p.txt', text: note }] }); assert.equal(a.studio, 'Summary Studio'); assert.equal(poolState().worker, false); } finally { delete process.env.AJAN_WORKER; }
  process.env.NETLIFY = 'true';
  try { await runJob({ message: '', files: [{ name: 'p.txt', text: note }] }); assert.equal(poolState().worker, false); assert.equal(await refreshKnowledge(), null); } finally { delete process.env.NETLIFY; } });
test('the library is made afresh from the site on this server, once, in the background', async () => {
  const before = knowledge(); assert.equal(before.from, 'file'); assert.equal(refreshKnowledge(), null); // switched off for the tests above
  process.env.AJAN_REFRESH = 'on';
  try {
    const first = refreshKnowledge(), again = refreshKnowledge(); assert.equal(first, again); assert.equal(await first, true);
    const now = knowledge(); assert.equal(now.from, 'site'); assert.deepEqual(now.index.map((r) => r.u), before.index.map((r) => r.u)); assert.equal(now.pathways.courses.length, before.pathways.courses.length); assert.equal(poolState().fresh, true);
    const a = await runJob({ message: 'Which courses lead to a career as a nurse?', files: [{ name: 'p.txt', text: 'I would like to become a nurse and work in a hospital ward near my home town.' }] }); assert.equal(a.studio, 'Pathway Studio'); // the next worker starts with the fresh library
  } finally { process.env.AJAN_REFRESH = 'off'; } });
