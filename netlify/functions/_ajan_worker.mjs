// Ajan SNS: a separate worker for document requests, so that reading a heavy file can never hold up the pages of the site.
// The live site is one server process. A document is read in a worker thread beside it: the pages keep being served while
// the worker reads, the worker is stopped outright if it runs past its time or uses too much memory (see makePool). One
// document request is read at a time; the others wait their turn (the door-keeper lets only a few wait).
// The worker also steps back for the pages: it is given the processor only when the pages do not need it, and on a small
// host it rests between stretches of work so that the pages always find processor time left (see cpuQuota).
// If the worker cannot be started, documents are not read at all until it can (the visitor is told so); they are never read
// on the thread that serves the pages. On a host that already runs each request by itself (Netlify functions), no worker is
// used: the same engine runs in place, with the same limits on time, unpacked size and text.
// Settings (optional): AJAN_WORKER = on | off, AJAN_REFRESH = on | off.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import fs from 'node:fs';
import { answer } from './_ajan_core.mjs';
import { makePacer } from './_ajan_scan.mjs';
import { knowledge, setKnowledge, buildKnowledge, siteRoot } from './_ajan_know.mjs';

// The file a worker is started from. Where this file is packed as CommonJS, import.meta is empty and there is none; none
// is needed on such a host (Netlify functions): each request runs by itself there, so the engine runs in place.
const SELF = (() => { try { return fileURLToPath(import.meta.url); } catch { return ''; } })();
const serverless = () => !!(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT || process.env.NETLIFY);
const wanted = (name) => (process.env[name] === 'off' ? false : process.env[name] === 'on' ? true : !serverless());
const IN_PLACE_MS = 2500, WORKER_MS = 5000, GRACE_MS = 2500, IDLE_MS = 60000;
const coded = (code) => Object.assign(new Error(code), { code });
// Let a worker go. It may still report a fault while it is being stopped (out of memory, most of all), and a fault that
// nobody listens to would stop the whole server, so one listener always stays.
const quiet = (w) => { w.removeAllListeners(); w.on('error', () => {}); try { Promise.resolve(w.terminate()).catch(() => {}); } catch { /* already gone */ } };
// The processors the host gives this server (0.5 is half of one), or 0 when it does not say. A small host gives the server
// its part of a processor afresh every tenth of a second. If the worker used all of it, the pages would have to wait for
// the next tenth, so the worker keeps to six tenths of what the host gives (see makePacer); with two processors or more,
// or when the host does not say, it works without resting.
export function cpuQuota(read = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } }) {
  const own = read('/proc/self/cgroup'), num = (s) => (/^\d+$/.test(s) ? Number(s) : 0);
  const two = (/^0::(\/.*)$/m.exec(own) || [])[1]; // one tree of groups: "50000 100000", or "max 100000" for no limit
  for (const dir of [two && two !== '/' ? '/sys/fs/cgroup' + two : '', '/sys/fs/cgroup']) {
    if (!dir) continue; const [q, p] = read(dir + '/cpu.max').split(/\s+/); if (num(q) && num(p)) return num(q) / num(p); if (q === 'max') return 0;
  }
  const one = (/^\d+:(?:[^:\n]*,)?cpu(?:,[^:\n]*)?:(\/.*)$/m.exec(own) || [])[1]; // the older layout: one tree for each kind of limit
  for (const base of ['/sys/fs/cgroup/cpu', '/sys/fs/cgroup/cpu,cpuacct']) for (const dir of [one && one !== '/' ? base + one : '', base]) {
    if (!dir) continue; const q = num(read(dir + '/cpu.cfs_quota_us')), p = num(read(dir + '/cpu.cfs_period_us')); if (q && p) return q / p;
  }
  return 0;
}
const paceFor = (cpus) => (cpus > 0 && cpus * 0.6 < 1 ? cpus * 0.6 : 0);
// The memory this server may use at all (the limit its host gives it), or 0 when that is not known.
const hostLimit = () => { try { const n = typeof process.constrainedMemory === 'function' ? process.constrainedMemory() : 0; return n >= 64e6 && n <= os.totalmem() ? n : 0; } catch { return 0; } };
// The files of a request: either as they came ({ name, text | base64 }) or as places in one block of bytes ({ name, start, end }).
const filesOf = (input, body) => {
  const whole = body ? Buffer.from(body) : null;
  return (input.files || []).map((f) => (f && whole && Number.isInteger(f.start) && Number.isInteger(f.end) ? { name: f.name, bytes: whole.subarray(f.start, f.end) } : f));
};

// ---------- inside the worker ----------
const role = !isMainThread && workerData && workerData.ajan;
// On Linux this lowers only the calling thread, so the pages keep first call on the processor. Elsewhere it is left alone.
if (role && process.platform === 'linux') { try { os.setPriority(10); } catch { /* not allowed here: the worker runs as it is */ } }
if (role === 'desk') {
  if (workerData.knowledge) setKnowledge(workerData.knowledge);
  parentPort.on('message', (job) => {
    let res; const pacer = makePacer(workerData.pace);
    try { res = { id: job.id, ok: true, result: answer({ ...job.input, files: filesOf(job.input, job.body) }, knowledge(), { ms: job.ms, wantDoc: job.wantDoc, pacer }) }; } catch (e) { res = { id: job.id, ok: false, error: String((e && e.message) || e).slice(0, 200) }; }
    parentPort.postMessage(res);
    pacer.settle(); // the answer is on its way; on a small host the worker now rests for what this request still owes
  });
  parentPort.postMessage({ ready: true });
} else if (role === 'refresh') {
  let res; try { res = { ok: true, knowledge: buildKnowledge(workerData.root, makePacer(workerData.pace)) }; } catch (e) { res = { ok: false, error: String((e && e.message) || e).slice(0, 200) }; }
  parentPort.postMessage(res);
}

// ---------- beside the server ----------
// A pool of one worker. "file" is the worker's program (this file, unless a test gives another); "ms" is the time the worker
// is given for one request and "grace" the extra time before it is stopped outright.
// Memory has three guards, because the live server is small and serves every page of the site from the same memory:
//  1. the worker's own ceiling ("heapMb"), kept by the engine that runs the worker;
//  2. a watch from outside, many times a second while a request is read: if the whole server has grown by more than "memMb"
//     since the request began, or has passed four fifths of the memory it may use at all ("limit"), the worker is stopped.
//     This guard does not depend on any setting of the server and also counts memory outside the worker's own ceiling;
//  3. no request is started while the server is already past seven tenths of that limit (the visitor is asked to try later).
// A worker that grew the server by more than "recycleMb" for one request is let go once it has answered, so the memory comes back.
export function makePool({ file = SELF, ms = WORKER_MS, grace = GRACE_MS, idleMs = IDLE_MS, retryMs = 300000, heapMb = 128, memMb = 192, recycleMb = 64, watchMs = 25,
  limit = hostLimit(), cpus = cpuQuota(), rss = () => process.memoryUsage.rss(), create = (f, options) => new Worker(f, options),
  inPlace = (job) => answer({ ...job.input, files: filesOf(job.input, job.body) }, knowledge(), { ms: IN_PLACE_MS, wantDoc: job.wantDoc }) } = {}) {
  let worker = null, ready = false, current = null, idle = null, early = 0, brokenUntil = 0, fresh = null, stale = false, seq = 0;
  const queue = [], MB = 1048576;
  // While a request is waiting or being read the worker keeps the process alive; an idle worker does not.
  const hold = () => { if (worker) { if (current || queue.length) worker.ref(); else worker.unref(); } };
  const settle = (job) => { clearTimeout(job.timer); clearInterval(job.watch); };
  const roomy = () => !limit || rss() <= limit * 0.7;
  function drop(reason) { // the worker is gone (stopped by us, or it failed): the request it held is told why
    const w = worker, job = current; worker = null; ready = false; current = null; clearTimeout(idle);
    if (w) quiet(w);
    if (job) { settle(job); job.reject(coded(reason)); }
  }
  function failedEarly() { // the worker could not even start: after two tries no document is read for five minutes
    if (++early >= 2) { brokenUntil = Date.now() + retryMs; early = 0; }
    drop('no-worker');
    if (Date.now() < brokenUntil) { for (const job of queue.splice(0)) job.reject(coded('no-worker')); } else pump();
  }
  function spawn() {
    let w;
    try { w = create(file, { workerData: { ajan: 'desk', knowledge: fresh, pace: paceFor(cpus) }, resourceLimits: { maxOldGenerationSizeMb: heapMb, maxYoungGenerationSizeMb: 32 } }); } catch { worker = null; failedEarly(); return; }
    worker = w; ready = false; stale = false;
    w.on('message', (m) => {
      if (worker !== w) return;
      if (m && m.ready) { ready = true; early = 0; pump(); return; }
      const job = current; if (!job || !m || m.id !== job.id) return;
      settle(job); current = null;
      if (m.ok) job.resolve(m.result); else job.reject(coded('bad'));
      if (stale || rss() - job.base > recycleMb * MB) drop('recycle');
      else { clearTimeout(idle); idle = setTimeout(() => { if (!current && !queue.length) drop('idle'); }, idleMs); idle.unref(); }
      pump(); hold();
    });
    const gone = (e) => { if (worker !== w) return; if (!ready) { failedEarly(); return; } drop(e && e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'too-large' : 'bad'); pump(); };
    w.on('error', gone);
    w.on('messageerror', () => gone(null));
    w.on('exit', () => gone(null));
  }
  function pump() {
    if (current || !queue.length) return;
    if (!roomy()) { // the server is short of memory: the pages come first, so no document is read now
      for (const job of queue.splice(0)) job.reject(coded('no-room'));
      if (worker) drop('idle');
      return;
    }
    if (!worker) { spawn(); return; }
    if (!ready) return;
    const job = queue.shift(); current = job; clearTimeout(idle); hold();
    job.base = rss();
    job.timer = setTimeout(() => { if (current === job) { drop('too-slow'); pump(); } }, job.ms + grace);
    job.watch = setInterval(() => { if (current !== job) return; const now = rss(); if (now - job.base > memMb * MB || (limit && now > limit * 0.8)) { drop('too-large'); pump(); } }, watchMs);
    try { worker.postMessage({ id: job.id, input: job.input, body: job.body, ms: job.ms, wantDoc: job.wantDoc }, job.body ? [job.body] : []); } catch { drop('bad'); pump(); }
  }
  return {
    // Read the documents of one request and answer it. input.files hold { name, text | base64 } or, with "body" (an ArrayBuffer
    // that is handed over, not copied), { name, start, end }. Rejects with an error whose code is 'too-slow', 'too-large',
    // 'bad', 'no-room' (the server is short of memory just now) or, when the worker cannot be started, 'no-worker'.
    // A request is never read a second time.
    run(input, { body = null, wantDoc = false } = {}) {
      const job = { id: ++seq, input, body, wantDoc, ms };
      return new Promise((resolve, reject) => {
        if (!wanted('AJAN_WORKER')) { resolve(inPlace(job)); return; } // a host that runs each request by itself
        if (Date.now() < brokenUntil) { reject(coded('no-worker')); return; }
        job.resolve = resolve; job.reject = reject;
        queue.push(job); pump();
      });
    },
    // What the desk knows was made afresh: the next worker starts with it (a worker that is reading now finishes first).
    renew(k) { fresh = k; if (worker && !current && !queue.length) drop('recycle'); else if (worker) stale = true; },
    state: () => ({ worker: !!worker, ready, busy: !!current, waiting: queue.length, noWorkerUntil: brokenUntil, fresh: !!fresh }),
    close() { for (const job of queue.splice(0)) job.reject(coded('bad')); drop('bad'); },
  };
}
const pool = makePool();
export const runJob = (input, opts) => pool.run(input, opts);
export const poolState = () => pool.state();
export const closePool = () => pool.close();

// Once for each start of the server, in the background: make the library and the pathway list again from the pages on this
// server's own disk, so the desk never shows a page that has since been taken down or marked as a draft. It is not started
// while the server is short of memory, and it is stopped if the server comes close to its limit; the files made at build
// time then stay in use.
let refreshing = null;
export function refreshKnowledge() {
  if (refreshing || !wanted('AJAN_REFRESH')) return refreshing;
  const root = siteRoot(), limit = hostLimit(), rss = () => process.memoryUsage.rss();
  refreshing = new Promise((resolve) => {
    if (!root || (limit && rss() > limit * 0.6)) { resolve(false); return; }
    try {
      const w = new Worker(SELF, { workerData: { ajan: 'refresh', root, pace: paceFor(cpuQuota()) }, resourceLimits: { maxOldGenerationSizeMb: 160, maxYoungGenerationSizeMb: 32 } }); w.unref();
      const base = rss();
      const end = (good) => { clearTimeout(t); clearInterval(watch); quiet(w); resolve(good); };
      const t = setTimeout(() => end(false), 120000); t.unref();
      const watch = setInterval(() => { const now = rss(); if (now - base > 192 * 1048576 || (limit && now > limit * 0.8)) end(false); }, 50); watch.unref();
      w.once('message', (m) => {
        const good = !!(m && m.ok && m.knowledge && Array.isArray(m.knowledge.index) && m.knowledge.index.length);
        if (good) pool.renew(setKnowledge(m.knowledge));
        end(good);
      });
      w.once('error', () => end(false));
      w.once('exit', () => end(false)); // after an answer this changes nothing: the promise is already settled
    } catch { resolve(false); } // the files made at build time stay in use
  });
  return refreshing;
}
