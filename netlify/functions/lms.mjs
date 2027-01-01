// POST /api/lms: the learning management core. Enrol, resume, progress, quizzes, grades, certificates,
// notifications and the facilitator report. Everything is kept in Supabase (supabase/lms.sql), per signed-in member.
// Test payments only: nothing here takes money. Needs SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY.
import { ok, fail, text, readBody } from './_lib.mjs';
import { whoIs, withSession } from './_session.mjs';
import { SHARE } from './author.mjs';
import { integrityFlags } from './_sakshi.mjs';
import { createHash, createPrivateKey, createPublicKey, sign as edSign, verify as edVerify, randomInt } from 'node:crypto';

const ISSUER = Object.freeze({ key: 'house-for-learning', name: 'House for Learning', domain: 'houseforlearning.com' });

const PASS = 70;
const COURSE = /^[a-z0-9][a-z0-9._-]{0,120}\.html$/i;
// What a member is told after a final check they did not pass, and how many tries they get.
//   LMS_CHECK_FEEDBACK       result (default): "passed" or "not yet", and nothing else.
//                            score: the score as well, but not which questions were right.
//                            marks: right or wrong for each question after every try (how it worked before).
//   LMS_CHECK_TRIES_PER_DAY  tries for one course in any 24 hours. Default 3. 0 means no limit.
// Why: a final check has a fixed set of questions. With marks after every try and no limit, a member who knows
// nothing can read the marks, change the wrong answers and pass on the fourth try. See docs/final-check-tries.md.
const DAY_MS = 24 * 60 * 60 * 1000;
// A setting that is missing or not one of these values counts as the default, so a typing slip never opens the check up.
const feedback = () => { const v = String(process.env.LMS_CHECK_FEEDBACK ?? '').trim().toLowerCase(); return ['result', 'score', 'marks'].includes(v) ? v : 'result'; };
const triesPerDay = () => { const v = String(process.env.LMS_CHECK_TRIES_PER_DAY ?? '').trim(); return /^\d{1,2}$/.test(v) && Number(v) <= 50 ? Number(v) : 3; };
// Practice marking uses the same private answers as the real final check and keeps no record of who asked,
// so it is open only where the owner has chosen marks after every try and no limit on tries.
const practiceOpen = () => feedback() === 'marks' && triesPerDay() === 0;

const svc = () => {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
  return url && key ? { url: url.replace(/\/$/, ''), key } : null;
};
async function rest(s, method, table, query, body, prefer) {
  const r = await fetch(`${s.url}/rest/v1/${table}${query ? '?' + query : ''}`, {
    method,
    headers: { apikey: s.key, Authorization: `Bearer ${s.key}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await r.json(); } catch { /* empty */ }
  if (!r.ok) throw new Error(`db ${r.status}`);
  return data;
}
const eq = (v) => encodeURIComponent(v);
const AUTHORED = /^author-[0-9a-f]{20}\.html$/;
const unitCount = (course) => Array.isArray(course && course.modules) ? course.modules.reduce((n, module) => n + (Array.isArray(module && module.lessons) ? module.lessons.length : 0), 0) : 0;
const validUnitCount = (count) => Number.isInteger(count) && count >= 1 && count <= 200;
// A course made in Author Studio: its final check lives in the database (answers server-side only).
const authored = async (s, course) => (AUTHORED.test(course) ? (await rest(s, 'GET', 'lms_courses', `ckey=eq.${eq(course)}&status=eq.published`).catch(() => []))[0] : null);
const cleanAssessment = (assessment, fallbackTitle) => {
  const raw = assessment && Array.isArray(assessment.questions) ? assessment.questions : [];
  if (!raw.length || raw.length > 60) return null;
  const questions = raw.map((item) => {
    const question = text(item && item.q, 500);
    const options = Array.isArray(item && item.o) ? item.o.map((option) => text(option, 300)) : [];
    return question && options.length >= 2 && options.length <= 6 && options.every(Boolean) ? { q: question, o: options } : null;
  });
  if (questions.some((item) => !item)) return null;
  return { title: text(assessment.title || fallbackTitle, 140) || 'Final check', pass: PASS, questions };
};
const keyOf = async (s, course) => {
  const a = await authored(s, course);
  if (a) {
    const quiz = Array.isArray(a.quiz) ? a.quiz : [];
    const answerKey = quiz.map((q) => Number(q.a)).join('');
    const assessment = cleanAssessment({ questions: quiz }, a.title);
    if (!answerKey || !assessment || answerKey.length !== assessment.questions.length) return null;
    const version = 'author-' + createHash('sha256').update(JSON.stringify(quiz)).digest('hex').slice(0, 20);
    return { answerKey, version, assessment, courseId: a.id };
  }
  const rows = await rest(s, 'GET', 'lms_quiz_bank', `course_key=eq.${eq(course)}&active=eq.true&select=answer_key,assessment,version&limit=1`);
  const row = rows[0];
  const assessment = row && cleanAssessment(row.assessment, course);
  if (!row || !/^[0-5]{1,60}$/.test(row.answer_key || '') || !assessment || assessment.questions.length !== row.answer_key.length) return null;
  return { answerKey: row.answer_key, version: row.version, assessment };
};
const ints = (a, max) => Array.from(new Set((Array.isArray(a) ? a : []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < max))).sort((x, y) => x - y);
const code = () => 'HFL-' + [0, 1, 2].map(() => randomInt(36 ** 4).toString(36).toUpperCase().padStart(4, '0')).join('-');

async function note(s, user_id, kind, body) {
  try { await rest(s, 'POST', 'lms_notifications', '', { user_id, kind, body }, 'return=minimal'); } catch { /* a missed note never blocks learning */ }
}
// ---- final-check tries ---------------------------------------------------------------------------------------------
// With a limit set, a try is saved in three steps, so that tries sent at the same moment can never count as more than
// the day's tries:
//   1. it is saved as "waiting": max = 0, score 0, not passed;
//   2. it is marked "counted" (max = the number of questions) only if fewer than `perDay` counted tries stand in its
//      24 hours. Then it looks once more, and if `perDay` other counted tries stand there now, it gives way and is removed;
//   3. only then is the real result written.
// Every try marks itself as counted before that last look, so of two tries that cross, at least one sees the other, and
// the one that sees too many gives way. A pass is never on record before step 3. A waiting try that was never finished
// (the server stopped half way) counts for nothing. Rows saved before this rule, or with no limit set, have max > 0.
const WAITING_MS = 15 * 1000; // a waiting try older than this was abandoned, and nobody gives way to it
const dayBefore = (row) => eq(new Date(Date.parse(row.created_at) - DAY_MS).toISOString());
// Other counted tries for this course in the 24 hours before this one (and any counted since). At most `perDay` are read.
const countedTries = (s, uid, course, row, perDay) => rest(s, 'GET', 'lms_attempts', `user_id=eq.${uid}&course_key=eq.${eq(course)}&max=gt.0&id=neq.${eq(row.id)}&created_at=gte.${dayBefore(row)}&select=id&limit=${perDay}`);
// How many waiting tries were saved before this one. It lets them go first, which keeps crossing tries from all giving way.
async function waitingAhead(s, uid, course, row, perDay) {
  const from = eq(new Date(Date.parse(row.created_at) - WAITING_MS).toISOString());
  const w = await rest(s, 'GET', 'lms_attempts', `user_id=eq.${uid}&course_key=eq.${eq(course)}&max=eq.0&created_at=gte.${from}&select=id&order=created_at.asc,id.asc&limit=${perDay + 1}`);
  const at = w.findIndex((a) => a.id === row.id);
  return at < 0 ? w.length : at;
}
// When the next try opens: 24 hours after the counted try that is `perDay` tries back. Null when a try is open now.
const opensAt = (newestFirst, perDay) => (newestFirst.length >= perDay ? new Date(Date.parse(newestFirst[perDay - 1]) + DAY_MS).toISOString() : null);
async function nextTry(s, uid, course, perDay) {
  const from = new Date(Date.now() - DAY_MS).toISOString();
  const last = await rest(s, 'GET', 'lms_attempts', `user_id=eq.${uid}&course_key=eq.${eq(course)}&max=gt.0&created_at=gte.${eq(from)}&select=created_at&order=created_at.desc,id.desc&limit=${perDay}`);
  return opensAt(last.map((a) => a.created_at), perDay);
}
const pub = (e) => ({ course: e.course_key, title: e.title, total: e.total, done: e.done || [], last: e.last_unit, status: e.status, paid: e.pay_status, enrolledAt: e.enrolled_at, updatedAt: e.updated_at, completedAt: e.completed_at });

// Accreditation: each certificate gets a fingerprint, chained to the previous one and signed with Ed25519.
// Anyone can check the signature with the public key (no secret needed). Daily Merkle roots are published and timestamped (see docs/accreditation.md).
export function accreditationRecord(c, prev, privatePem) {
  const fingerprint = createHash('sha256').update([c.code, c.holder, c.title, c.pct, c.course_key].join('|')).digest('hex');
  const entry_hash = createHash('sha256').update(prev + fingerprint).digest('hex');
  const signature = edSign(null, Buffer.from(entry_hash, 'hex'), createPrivateKey(privatePem)).toString('hex');
  return { fingerprint, prev_hash: prev, entry_hash, signature };
}
export function checkAccreditation(rec, publicPem) {
  return edVerify(null, Buffer.from(rec.entry_hash, 'hex'), createPublicKey(publicPem), Buffer.from(rec.signature, 'hex'));
}
export function merkleRoot(hashes) {
  if (!hashes.length) return null;
  let l = hashes.map((h) => Buffer.from(h, 'hex'));
  while (l.length > 1) { const n = []; for (let i = 0; i < l.length; i += 2) n.push(createHash('sha256').update(Buffer.concat([l[i], l[i + 1] || l[i]])).digest()); l = n; }
  return l[0].toString('hex');
}
async function accredit(s, c, uid) {
  const key = (process.env.ACCREDIT_PRIVATE_KEY || '').replace(/\\n/g, '\n'); if (!key) return;
  const last = (await rest(s, 'GET', 'lms_accreditations', 'select=entry_hash&order=seq.desc&limit=1').catch(() => []))[0];
  const rec = accreditationRecord(c, last ? last.entry_hash : '0'.repeat(64), key);
  await rest(s, 'POST', 'lms_accreditations', '', { code: c.code, ...rec }, 'return=minimal').catch(() => {});
  await rest(s, 'POST', 'hfl_pass_grants', '', { user_id: uid, course_key: c.course_key, code: c.code }, 'return=minimal').catch(() => {});
}

export default async (req) => {
  const { body, error, spam } = await readBody(req);
  if (error) return fail(...error);
  if (spam) return ok({});
  const action = text(body.action, 24);
  const s = svc();

  // Practice marking is unrecorded and cannot issue an HFL certificate. The private answer key is still graded server-side.
  if (action === 'practice') {
    // The order matters: while the learning area is off this answers as it always has, so nothing changes for a visitor before switch-on.
    if (!s) return fail(503, 'Practice checks are not switched on yet');
    if (!practiceOpen()) return fail(403, 'Practice marking is closed. Sign in with your member account to take the final check.');
    if (body.probe) return ok({ practice: true, open: true });
    const course = text(body.course, 130);
    let bank = null;
    try { bank = COURSE.test(course) ? await keyOf(s, course) : null; } catch { return fail(503, 'Practice checks are not available right now'); }
    const key = bank && bank.answerKey;
    if (!key) return fail(404, 'This course has no configured final check yet');
    const given = Array.isArray(body.answers) ? body.answers.slice(0, key.length) : [];
    const right = key.split('').map((k, i) => Number(given[i]) === Number(k));
    const score = right.filter(Boolean).length, max = key.length, pct = Math.round(100 * score / max);
    return ok({ score, max, pct, passed: pct >= PASS, pass: PASS, right, practice: true });
  }

  if (!s) return fail(503, 'Learning area is not switched on yet');

  // Anyone may check a certificate code.
  if (action === 'verify') {
    const c = text(body.code, 30).toUpperCase();
    if (!/^HFL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) return fail(400, 'Please check the code');
    const rows = await rest(s, 'GET', 'lms_certificates', `code=eq.${eq(c)}&select=code,title,holder,pct,issued_at,issuer_key,issuer_name,issuer_domain`).catch(() => null);
    if (!rows) return fail(502, 'Please try again in a moment');
    const acc = rows[0] ? (await rest(s, 'GET', 'lms_accreditations', `code=eq.${eq(c)}&select=seq,fingerprint,prev_hash,entry_hash,signature,created_at`).catch(() => []))[0] : null;
    return rows[0] ? ok({ valid: true, accredited: !!acc, accreditation: acc || null, publicKey: process.env.ACCREDIT_PUBLIC_KEY || null, certificate: { ...rows[0], issuerKey: rows[0].issuer_key, issuerName: rows[0].issuer_name || ISSUER.name, issuerDomain: rows[0].issuer_domain || ISSUER.domain } }) : ok({ valid: false });
  }

  const who = await whoIs(req);
  if (!who) return fail(401, 'Please sign in first');
  const res = (r) => withSession(r, who);
  const uid = eq(who.id);
  try {
    const me = (await rest(s, 'GET', 'members', `id=eq.${uid}&select=full_name,role,email`))[0] || {};
    const role = me.role || 'learner';
    const staff = role === 'facilitator' || role === 'admin';
    const mine = async (course) => (await rest(s, 'GET', 'lms_enrolments', `user_id=eq.${uid}&course_key=eq.${eq(course)}`))[0];
    const needCourse = () => { const c = text(body.course, 130); return COURSE.test(c) ? c : null; };

    if (action === 'state') {
      const [en, ce, at, nt, bank] = await Promise.all([
        rest(s, 'GET', 'lms_enrolments', `user_id=eq.${uid}&order=updated_at.desc&limit=200`),
        rest(s, 'GET', 'lms_certificates', `user_id=eq.${uid}&select=code,course_key,title,issued_at,issuer_key,issuer_name,issuer_domain`),
        rest(s, 'GET', 'lms_attempts', `user_id=eq.${uid}&max=gt.0&select=course_key,pct,passed,created_at&order=created_at.desc&limit=500`),
        rest(s, 'GET', 'lms_notifications', `user_id=eq.${uid}&order=created_at.desc&limit=20`),
        rest(s, 'GET', 'lms_quiz_bank', 'active=eq.true&select=course_key,assessment,answer_key&limit=5000'),
      ]);
      const quizKeys = new Set(bank.filter((q) => { const a = cleanAssessment(q.assessment, q.course_key); return a && /^[0-5]{1,60}$/.test(q.answer_key || '') && a.questions.length === q.answer_key.length; }).map((q) => q.course_key));
      const best = {}, tries = {}, today = {};
      const mode = feedback(), perDay = triesPerDay(), since = Date.now() - DAY_MS;
      for (const a of at) {
        tries[a.course_key] = (tries[a.course_key] || 0) + 1;
        if (!best[a.course_key] || a.pct > best[a.course_key].pct) best[a.course_key] = { pct: a.pct, passed: a.passed };
        if (Date.parse(a.created_at) > since) (today[a.course_key] = today[a.course_key] || []).push(a.created_at); // newest first
      }
      // The best score is shown once the check is passed. Before that, "result" feedback shows only that it is not passed yet.
      const seen = (b) => (!b ? null : b.passed || mode !== 'result' ? b : { passed: false });
      const turns = (course) => {
        if (!perDay) return {};
        const t = today[course] || [];
        return { triesLeft: Math.max(0, perDay - t.length), nextTryAt: opensAt(t, perDay) };
      };
      return res(ok({
        user: { name: me.full_name || '', email: who.email, role, staff },
        pass: PASS,
        check: { feedback: mode, triesPerDay: perDay },
        enrolments: en.map((e) => ({ ...pub(e), quiz: seen(best[e.course_key]), attempts: tries[e.course_key] || 0, ...turns(e.course_key), hasQuiz: quizKeys.has(e.course_key) || AUTHORED.test(e.course_key) })),
        certificates: ce.map((c) => ({ code: c.code, course: c.course_key, title: c.title, issuedAt: c.issued_at, issuerKey: c.issuer_key, issuerName: c.issuer_name || ISSUER.name, issuerDomain: c.issuer_domain || ISSUER.domain })),
        notifications: nt.map((n) => ({ id: n.id, kind: n.kind, body: n.body, read: n.read, at: n.created_at })),
      }));
    }

    if (action === 'enrol') {
      const course = needCourse(); if (!course) return fail(400, 'Choose a course first');
      const method = ['bank', 'upi'].includes(body.method) ? body.method : 'bank';
      const title = text(body.title, 160) || course;
      let total = Math.min(Math.max(parseInt(body.total, 10) || 1, 1), 200);
      let e = await mine(course);
      const au = AUTHORED.test(course) ? await authored(s, course) : null;
      if (AUTHORED.test(course) && !au) return fail(404, 'This course is not open yet');
      if (au) {
        total = unitCount(au);
        if (!validUnitCount(total)) return fail(409, 'This course needs between 1 and 200 lessons before enrollment.');
        if (e && Number(e.total) !== total) {
          const done = ints(e.done, total), complete = done.length === total;
          const last = Number.isInteger(e.last_unit) ? Math.min(Math.max(e.last_unit, 0), total - 1) : 0;
          e = (await rest(s, 'PATCH', 'lms_enrolments', 'id=eq.' + eq(e.id), { total, done, last_unit: last, status: complete ? 'completed' : 'active', completed_at: complete ? (e.completed_at || new Date().toISOString()) : null, updated_at: new Date().toISOString() }, 'return=representation'))[0];
        }
      }
      if (!e) {
        // Test payment only: the row says test_paid. When real payments go live this is where a confirmed payment is checked.
        e = (await rest(s, 'POST', 'lms_enrolments', '', { user_id: who.id, course_key: course, title, total, pay_method: method, pay_ref: text(body.ref, 60) || null }, 'return=representation'))[0];
        if (au && Number(au.price_usd) > 0) { // test sale: the author keeps 70%, the platform keeps 30% (HFL Vidyapeetha rule)
          const price = Number(au.price_usd), mine90 = Math.round(price * SHARE * 100) / 100;
          await rest(s, 'POST', 'lms_sales', '', { course_id: au.id, course_key: course, author_id: au.author_id, buyer_id: who.id, price_usd: price, author_share: mine90, platform_share: Math.round((price - mine90) * 100) / 100, test: true }, 'return=minimal').catch(() => {});
        }
        await note(s, who.id, 'enrolled', `You joined ${title}. Start with the first unit.`);
      }
      return res(ok({ enrolment: pub(e) }));
    }

    if (action === 'progress') {
      const course = needCourse(); if (!course) return fail(400, 'Choose a course first');
      const e = await mine(course); if (!e) return fail(403, 'Join this course first');
      const isAuthored = AUTHORED.test(course);
      const authoredCourse = isAuthored ? await authored(s, course) : null;
      if (isAuthored && !authoredCourse) return fail(404, 'This course is not open yet');
      const canonicalTotal = authoredCourse ? unitCount(authoredCourse) : 0;
      if (authoredCourse && !validUnitCount(canonicalTotal)) return fail(409, 'This course needs between 1 and 200 lessons before progress can be recorded.');
      const total = authoredCourse ? canonicalTotal : Math.min(Math.max(parseInt(body.total, 10) || e.total, 1), 200);
      const done = ints(body.done, total);
      const last = Number.isInteger(body.last) && body.last >= 0 && body.last < total ? body.last : e.last_unit;
      const complete = done.length >= total;
      const patch = { done, total, last_unit: last, updated_at: new Date().toISOString(), status: complete ? 'completed' : 'active', completed_at: complete ? (e.completed_at || new Date().toISOString()) : null };
      const u = (await rest(s, 'PATCH', 'lms_enrolments', `id=eq.${eq(e.id)}`, patch, 'return=representation'))[0];
      if (complete && e.status !== 'completed') await note(s, who.id, 'completed', `You finished every unit of ${e.title}. Take the final check to earn your certificate.`);
      return res(ok({ enrolment: pub(u) }));
    }

    if (action === 'assessment') {
      const course = needCourse(); if (!course) return fail(400, 'Choose a course first');
      const e = await mine(course); if (!e) return fail(403, 'Join this course first');
      const bank = await keyOf(s, course);
      if (!bank) return fail(404, 'This course has no configured final check yet');
      return res(ok({ version: bank.version, assessment: bank.assessment, courseId: bank.courseId || null }));
    }

    if (action === 'quiz') {
      const course = needCourse(); if (!course) return fail(400, 'Choose a course first');
      const e = await mine(course); if (!e) return fail(403, 'Join this course first');
      const bank = await keyOf(s, course); if (!bank || !bank.answerKey) return fail(404, 'This course has no configured final check yet');
      if (String(body.assessment_version || '') !== bank.version) return fail(409, 'This final check changed. Reload the page before submitting.');
      const key = bank.answerKey;
      const given = Array.isArray(body.answers) ? body.answers.slice(0, key.length) : [];
      const right = key.split('').map((k, i) => Number(given[i]) === Number(k));
      const score = right.filter(Boolean).length, max = key.length, pct = Math.round(100 * score / max), passed = pct >= PASS;
      const mode = feedback(), perDay = triesPerDay();
      const sheet = { user_id: who.id, course_key: course, assessment_version: bank.version, answers: given.map((n) => Number(n) || 0) };
      const save = (row, prefer) => rest(s, 'POST', 'lms_attempts', '', { ...row, integrity: integrityFlags(body.integrity, key.length) }, prefer).catch(async () => rest(s, 'POST', 'lms_attempts', '', row, prefer));
      let left = null;
      if (!perDay) await save({ ...sheet, score, max, pct, passed }, 'return=minimal');
      else {
        // The three steps are described above countedTries().
        const row = (await save({ ...sheet, score: 0, max: 0, pct: 0, passed: false }, 'return=representation'))[0];
        // A try that does not count is removed again, so it leaves no record and uses up no later try.
        const drop = () => rest(s, 'DELETE', 'lms_attempts', `id=eq.${eq(row.id)}`, null, 'return=minimal').catch(() => {});
        const giveWay = async () => { await drop(); return res(fail(409, 'Another try of yours arrived at the same moment, so this one was not marked. Send your answers once more.', { triesPerDay: perDay })); };
        try {
          const [before, ahead] = await Promise.all([countedTries(s, uid, course, row, perDay), waitingAhead(s, uid, course, row, perDay)]);
          if (before.length >= perDay) {
            await drop();
            return res(fail(429, `You have had ${perDay} ${perDay === 1 ? 'try' : 'tries'} at this final check in the last 24 hours. Read the modules again before your next try.`, { triesPerDay: perDay, triesLeft: 0, nextTryAt: await nextTry(s, uid, course, perDay).catch(() => null) }));
          }
          if (before.length + ahead >= perDay) return await giveWay();
          await rest(s, 'PATCH', 'lms_attempts', `id=eq.${eq(row.id)}`, { max }, 'return=minimal');
          const now = await countedTries(s, uid, course, row, perDay);
          if (now.length >= perDay) return await giveWay();
          await rest(s, 'PATCH', 'lms_attempts', `id=eq.${eq(row.id)}`, { score, pct, passed }, 'return=minimal');
          left = perDay - 1 - now.length;
        } catch (err) { await drop(); throw err; }
      }
      const told = passed ? `you scored ${pct}% on the final check. Passed.` : mode === 'result' ? `not passed yet on the final check. You need ${PASS}% to pass.` : `you scored ${pct}% on the final check. You need ${PASS}% to pass.`;
      const next = passed ? '' : !perDay ? ' You can try again.' : left > 0 ? ` Tries left in this 24 hours: ${left}.` : ' Read the modules again before your next try.';
      await note(s, who.id, 'grade', `${e.title}: ${told}${next}`);
      const out = { passed, pass: PASS, max };
      if (passed || mode !== 'result') { out.score = score; out.pct = pct; }
      if (passed || mode === 'marks') out.right = right;
      if (perDay) { out.triesPerDay = perDay; out.triesLeft = left; if (!passed && left === 0) out.nextTryAt = await nextTry(s, uid, course, perDay).catch(() => null); }
      return res(ok(out));
    }

    if (action === 'certificate') {
      const course = needCourse(); if (!course) return fail(400, 'Choose a course first');
      const e = await mine(course); if (!e) return fail(403, 'Join this course first');
      let c = (await rest(s, 'GET', 'lms_certificates', `user_id=eq.${uid}&course_key=eq.${eq(course)}`))[0];
      if (!c) {
        const isAuthored = AUTHORED.test(course);
        const authoredCourse = isAuthored ? (await rest(s, 'GET', 'lms_courses', `ckey=eq.${eq(course)}`))[0] : null;
        if (isAuthored && (!authoredCourse || authoredCourse.status !== 'published')) return fail(409, 'Course certificate issuance is paused while this authored course is not published.');
        const requiredUnits = authoredCourse ? unitCount(authoredCourse) : Number(e.total);
        if (authoredCourse && !validUnitCount(requiredUnits)) return fail(409, 'This course needs between 1 and 200 lessons before certificate issuance.');
        const completedUnits = ints(e.done, requiredUnits);
        if (completedUnits.length < requiredUnits) return fail(409, 'Finish every unit first');
        const bank = await keyOf(s, course);
        if (!bank) return fail(409, 'Certificate issuance is paused until this course final check is configured.');
        const att = await rest(s, 'GET', 'lms_attempts', `user_id=eq.${uid}&course_key=eq.${eq(course)}&assessment_version=eq.${eq(bank.version)}&passed=eq.true&order=pct.desc&limit=1`);
        if (!att[0]) return fail(409, `Pass the final check (${PASS}%) first`);
        if (authoredCourse) {
          const required = await rest(s, 'GET', 'lms_assignments', `course_id=eq.${eq(authoredCourse.id)}&certificate_required=eq.true&order=created_at.asc&limit=100`);
          for (const a of required) {
            if (a.status !== 'published') return fail(409, 'A required assignment is awaiting facilitator approval. Return after it is published.');
            const latest = (await rest(s, 'GET', 'lms_assignment_submissions', `assignment_id=eq.${eq(a.id)}&user_id=eq.${uid}&order=attempt.desc&limit=1`))[0];
            const pct = latest && Number(latest.max_points) > 0 ? Math.round(100 * Number(latest.score) / Number(latest.max_points)) : 0;
            const scores = latest && Array.isArray(latest.rubric_scores) ? latest.rubric_scores : [];
            const unmetCriteria = (Array.isArray(a.rubric) ? a.rubric : []).filter((criterion) => {
              const minimum = Number.isFinite(Number(criterion.minimum_points)) ? Math.max(0, Number(criterion.minimum_points)) : 0;
              if (minimum === 0) return false;
              const scored = scores.find((item) => item && item.id === criterion.id);
              const points = Number(scored && scored.points);
              return !scored || !Number.isFinite(points) || points < minimum;
            }).map((criterion) => text(criterion.label, 120));
            const assignmentFailures = [];
            if (!latest || latest.status !== 'graded' || pct < Number(a.pass_percent || 70)) assignmentFailures.push(`Pass the required assignment "${text(a.title, 140)}" (${Number(a.pass_percent || 70)}% total required)`);
            if (unmetCriteria.length) assignmentFailures.push('Meet the minimum points for: ' + unmetCriteria.join(', '));
            if (assignmentFailures.length) return fail(409, assignmentFailures.join('. ') + ' before claiming your certificate.');
          }
        }
        const holder = me.full_name || (who.email || '').split('@')[0] || 'Learner';
        c = (await rest(s, 'POST', 'lms_certificates', '', { code: code(), user_id: who.id, course_key: course, title: e.title, holder, pct: att[0].pct, issuer_key: ISSUER.key, issuer_name: ISSUER.name, issuer_domain: ISSUER.domain }, 'return=representation'))[0];
        await accredit(s, c, who.id);
        await note(s, who.id, 'certificate', `Your certificate for ${e.title} is ready and accredited. Code ${c.code}. HFL Pass added.`);
      }
      return res(ok({ certificate: { code: c.code, title: c.title, holder: c.holder, pct: c.pct, issuedAt: c.issued_at, issuerKey: c.issuer_key, issuerName: c.issuer_name || ISSUER.name, issuerDomain: c.issuer_domain || ISSUER.domain } }));
    }

    if (action === 'notes_read') {
      await rest(s, 'PATCH', 'lms_notifications', `user_id=eq.${uid}&read=eq.false`, { read: true }, 'return=minimal');
      return res(ok({ ok: true }));
    }

    if (action === 'report') {
      if (!staff) return fail(403, 'For facilitators and admins only');
      const [en, at, ce, mem] = await Promise.all([
        rest(s, 'GET', 'lms_enrolments', 'order=updated_at.desc&limit=2000'),
        // The newest tries are the ones read. With no order the database may hand back any 5,000, and the report would miss the latest results.
        rest(s, 'GET', 'lms_attempts', 'max=gt.0&select=user_id,course_key,pct,passed&order=created_at.desc&limit=5000'),
        rest(s, 'GET', 'lms_certificates', 'select=user_id,course_key,code&limit=5000'),
        rest(s, 'GET', 'members', 'select=id,full_name,email&limit=5000'),
      ]);
      const who2 = Object.fromEntries(mem.map((m) => [m.id, m]));
      const best = {}; for (const a of at) { const k = a.user_id + '|' + a.course_key; if (!best[k] || a.pct > best[k]) best[k] = a.pct; }
      const certs = Object.fromEntries(ce.map((c) => [c.user_id + '|' + c.course_key, c.code]));
      const rows = en.map((e) => ({
        learner: (who2[e.user_id] || {}).full_name || '', email: (who2[e.user_id] || {}).email || '',
        course: e.course_key, title: e.title, done: (e.done || []).length, total: e.total,
        pct: Math.round(100 * (e.done || []).length / e.total), status: e.status, best: best[e.user_id + '|' + e.course_key] ?? null,
        certificate: certs[e.user_id + '|' + e.course_key] || '', enrolledAt: e.enrolled_at, updatedAt: e.updated_at, paid: e.pay_status,
      }));
      if (process.env.AHFL_DEMO_DATA === '1') {
        const t = new Date().toISOString();
        rows.push(...[['Demo Learner One', 3, 8, null], ['Demo Learner Two', 8, 8, 85], ['Demo Learner Three', 0, 8, null]].map(([n, d, tot, b]) => ({
          learner: n, email: n.toLowerCase().replace(/ /g, '.') + '@demo.invalid', course: 'demo-course.html', title: 'Demo course', done: d, total: tot,
          pct: Math.round(100 * d / tot), status: d === tot ? 'completed' : 'active', best: b, certificate: '', enrolledAt: t, updatedAt: t, paid: 'demo', demo: true })));
      }
      if (body.format === 'csv') {
        // For the platform's academic ERP screen: email,name,course,title,done,total,best,fee,currency. No commas or line breaks inside a value.
        const clean = (v) => String(v ?? '').replace(/[,\r\n]+/g, ' ').trim();
        const fee = clean(process.env.LMS_FEE || ''), cur = clean(process.env.LMS_FEE_CURRENCY || 'USD');
        const lines = rows.filter((r) => r.email && !r.demo).map((r) => [r.email, r.learner, r.course, r.title, r.done, r.total, r.best ?? '', fee, cur].map(clean).join(','));
        return res(ok({ csv: ['email,name,course,title,done,total,best,fee,currency', ...lines].join('\n') }));
      }
      const byCourse = {};
      for (const r of rows) { const c = (byCourse[r.course] ||= { course: r.course, title: r.title, learners: 0, completed: 0, sum: 0 }); c.learners++; c.sum += r.pct; if (r.status === 'completed') c.completed++; }
      const courses = Object.values(byCourse).map((c) => ({ course: c.course, title: c.title, learners: c.learners, completed: c.completed, avg: Math.round(c.sum / c.learners) }));
      return res(ok({ rows, courses, totals: { enrolments: rows.length, completed: rows.filter((r) => r.status === 'completed').length, learners: new Set(rows.map((r) => r.email || r.learner)).size } }));
    }
    return res(fail(400, 'Bad request'));
  } catch {
    return res(fail(502, 'Please try again in a moment'));
  }
};
