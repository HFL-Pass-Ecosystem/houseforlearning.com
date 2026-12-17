// POST /api/credential-links: our own link from a verified House for Learning certificate to the Marketplace
// ("skills for hire" listing), the Workplace (talent pool that partners' talent intake is matched against) and
// HFL-Pass membership (a credit on the member's HFL-Pass record). Needs supabase/migrations/20261217_credential_links.sql.
//
// Rules:
//  - Only the certificate holder can offer a certificate, one target at a time, with an explicit consent tick.
//  - Every offer waits for a facilitator or admin to approve it ("every provider checked first"). Nothing is public before that.
//  - The holder can withdraw at any time; a withdrawn link disappears from every public answer at once.
//  - Each link carries a SHA-256 digest of the certificate record (the same canonical record the accreditation dry run uses).
//    No blockchain transaction is made here and no blockchain signing key is used or stored.
//  - HFL-Pass credits are sent only by a facilitator's 'send_pass', only when HFL_PASS_URL and HFL_PASS_LINK_SECRET are set,
//    as HMAC-signed envelopes that carry a hash of the holder's email, not the email.
import { ok, fail, text, readBody } from './_lib.mjs';
import { whoIs, withSession } from './_session.mjs';
import { createHash, createHmac } from 'node:crypto';

export const TARGETS = Object.freeze({
  marketplace: { label: 'Marketplace', public: true, about: 'Listed under Skills for hire on the HFL Marketplace' },
  workplace: { label: 'Workplace', public: true, about: 'In the Workplace talent pool that partners\u2019 requests are matched against' },
  hfl_pass: { label: 'HFL-Pass', public: true, about: 'Counts as a credit on the holder\u2019s HFL-Pass membership (the HFL-Pass account with the same email)' },
});
const CODE = /^HFL-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SITE = 'https://houseforlearning.com';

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
const sha = (v) => createHash('sha256').update(v).digest('hex');
const iso = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? String(v || '') : d.toISOString(); };

// The canonical certificate record and its digest. Same fields and key order rule as tests/e2e/run-e2e.mjs (S12),
// so a digest made here matches the accreditation dry run for the same certificate.
export function certRecord(c) {
  return { code: c.code, course: c.course_key, title: c.title, holder: c.holder, pct: Number(c.pct), issuedAt: iso(c.issued_at), issuer: c.issuer_domain || 'houseforlearning.com' };
}
export const canon = (o) => JSON.stringify(o, Object.keys(o).sort());
export const certDigest = (c) => sha(canon(certRecord(c)));
export function merkleRoot(digests) {
  let level = [...digests].sort();
  if (!level.length) return null;
  while (level.length > 1) { const nx = []; for (let i = 0; i < level.length; i += 2) nx.push(sha(level[i] + (level[i + 1] || level[i]))); level = nx; }
  return level[0];
}
const verifyUrl = (code) => `${SITE}/certificate.html?code=${encodeURIComponent(code)}`;
const pubLink = (l) => ({ target: l.target, label: TARGETS[l.target].label, status: l.status, headline: l.headline || '', note: l.review_note || '', linkedAt: l.created_at, reviewedAt: l.reviewed_at || null });

// What a hand-off to the HFL-Pass platform would carry for one approved link. Built, never sent from here.
// holderEmailHash: SHA-256 of the holder's lower-case email, so HFL-Pass can attach the credit to the member with that
// email without the email itself travelling.
export const emailHash = (email) => sha(String(email || '').trim().toLowerCase());
export function passEnvelope(l, c, email) {
  const r = certRecord(c);
  return {
    type: 'hfl.credential-link.v1', site: 'hfl', target: 'hfl_pass',
    certificate: { ...r, verify: verifyUrl(c.code) },
    digest: l.digest, holderEmailHash: emailHash(email), consentAt: l.consent_at, approvedAt: l.reviewed_at,
  };
}
// Signed POST to the HFL-Pass app (promoters-ism/ahfl-pass-app, POST /api/public/credential-link).
// HMAC-SHA256 over "<unix seconds>.<body>" with HFL_PASS_LINK_SECRET, a shared secret the owner sets on both sides.
export function signEnvelope(secret, body, ts = Math.floor(Date.now() / 1000)) {
  return { ts: String(ts), sig: createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex') };
}
async function sendToPass(base, secret, envelope) {
  const body = JSON.stringify(envelope), { ts, sig } = signEnvelope(secret, body);
  const r = await fetch(`${base}/api/public/credential-link`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-HFL-Timestamp': ts, 'X-HFL-Signature': sig }, body, signal: AbortSignal.timeout(10000) });
  return r.status;
}
const passCfg = () => {
  const base = String(process.env.HFL_PASS_URL || '').replace(/\/+$/, ''), secret = String(process.env.HFL_PASS_LINK_SECRET || '');
  return base.startsWith('https://') && secret.length >= 32 ? { base, secret } : null;
};

export default async (req) => {
  const { body, error, spam } = await readBody(req);
  if (error) return fail(...error);
  if (spam) return ok({});
  const s = svc();
  if (!s) return fail(503, 'Certificate links are not switched on yet');
  const action = text(body.action, 24);

  try {
    // Anyone: where is this certificate in use? Only approved links, only while the certificate exists.
    if (action === 'links') {
      const code = text(body.code, 30).toUpperCase();
      if (!CODE.test(code)) return fail(400, 'Please check the code');
      const rows = await rest(s, 'GET', 'lms_credential_links', `certificate_code=eq.${eq(code)}&status=eq.approved&select=target,status,headline,review_note,created_at,reviewed_at`);
      return ok({ code, links: rows.filter((l) => TARGETS[l.target]).map((l) => ({ target: l.target, label: TARGETS[l.target].label, about: TARGETS[l.target].about, headline: l.headline || '', since: l.reviewed_at })) });
    }

    // Anyone: the Marketplace "Skills for hire" listing, built from approved links only.
    if (action === 'listings') {
      const rows = await rest(s, 'GET', 'lms_credential_links', 'target=eq.marketplace&status=eq.approved&select=certificate_code,holder,title,pct,headline,reviewed_at&order=reviewed_at.desc&limit=200');
      return ok({ listings: rows.map((l) => ({ code: l.certificate_code, holder: l.holder, title: l.title, pct: l.pct, headline: l.headline || '', since: l.reviewed_at, verify: verifyUrl(l.certificate_code) })) });
    }

    const who = await whoIs(req);
    if (!who) return fail(401, 'Please sign in first');
    const res = (r) => withSession(r, who);
    const uid = eq(who.id);
    const me = (await rest(s, 'GET', 'members', `id=eq.${uid}&select=full_name,role`))[0] || {};
    const staff = me.role === 'facilitator' || me.role === 'admin';
    const myCert = async (code) => (await rest(s, 'GET', 'lms_certificates', `code=eq.${eq(code)}&user_id=eq.${uid}`))[0];
    const myLink = async (code, target) => (await rest(s, 'GET', 'lms_credential_links', `certificate_code=eq.${eq(code)}&target=eq.${eq(target)}&user_id=eq.${uid}`))[0];

    // Holder: my certificates and where each one is linked.
    if (action === 'mine') {
      const [certs, links] = await Promise.all([
        rest(s, 'GET', 'lms_certificates', `user_id=eq.${uid}&select=code,course_key,title,pct,issued_at&order=issued_at.desc&limit=500`),
        rest(s, 'GET', 'lms_credential_links', `user_id=eq.${uid}&limit=1500`),
      ]);
      return res(ok({
        targets: Object.entries(TARGETS).map(([k, t]) => ({ target: k, label: t.label, about: t.about })),
        certificates: certs.map((c) => ({ code: c.code, course: c.course_key, title: c.title, pct: c.pct, issuedAt: c.issued_at,
          links: links.filter((l) => l.certificate_code === c.code && TARGETS[l.target]).map(pubLink) })),
      }));
    }

    // Holder: offer a certificate to one target. Needs the consent tick every time.
    if (action === 'link') {
      const code = text(body.code, 30).toUpperCase(), target = text(body.target, 20);
      if (!CODE.test(code)) return res(fail(400, 'Please check the code'));
      if (!TARGETS[target]) return res(fail(400, 'Choose Marketplace, Workplace or HFL-Pass'));
      if (body.consent !== true) return res(fail(400, 'Please tick the box to agree before we show this certificate there'));
      const c = await myCert(code);
      if (!c) return res(fail(404, 'This certificate is not on your record'));
      const headline = text(body.headline, 160);
      const now = new Date().toISOString();
      const row = { status: 'pending_review', headline, consent_at: now, digest: certDigest(c), holder: c.holder, title: c.title, pct: c.pct,
        review_note: '', reviewer_id: null, reviewed_at: null, updated_at: now };
      const had = await myLink(code, target);
      let l;
      if (had && (had.status === 'pending_review' || had.status === 'approved')) {
        if (had.headline === headline) return res(ok({ link: pubLink(had), unchanged: true }));
        l = (await rest(s, 'PATCH', 'lms_credential_links', `id=eq.${eq(had.id)}`, row, 'return=representation'))[0]; // a new headline is checked again
      } else if (had) {
        l = (await rest(s, 'PATCH', 'lms_credential_links', `id=eq.${eq(had.id)}`, row, 'return=representation'))[0];
      } else {
        l = (await rest(s, 'POST', 'lms_credential_links', '', { certificate_code: code, user_id: who.id, target, ...row }, 'return=representation'))[0];
      }
      await note(s, who.id, 'link', `${c.title}: sent to ${TARGETS[target].label} for a facilitator to check. It shows there once approved.`);
      return res(ok({ link: pubLink(l) }));
    }

    // Holder: take a certificate back from one target, at once.
    if (action === 'withdraw') {
      const code = text(body.code, 30).toUpperCase(), target = text(body.target, 20);
      if (!CODE.test(code) || !TARGETS[target]) return res(fail(400, 'Bad request'));
      const had = await myLink(code, target);
      if (!had) return res(fail(404, 'This certificate is not linked there'));
      const l = (await rest(s, 'PATCH', 'lms_credential_links', `id=eq.${eq(had.id)}`, { status: 'withdrawn', updated_at: new Date().toISOString() }, 'return=representation'))[0];
      return res(ok({ link: pubLink(l) }));
    }

    if (!['queue', 'review', 'talent', 'handoff', 'send_pass'].includes(action)) return res(fail(400, 'Bad request'));
    if (!staff) return res(fail(403, 'For facilitators and admins only'));

    // Staff: links waiting for a check.
    if (action === 'queue') {
      const rows = await rest(s, 'GET', 'lms_credential_links', 'status=eq.pending_review&order=created_at.asc&limit=500');
      return res(ok({ queue: rows.filter((l) => TARGETS[l.target]).map((l) => ({ id: l.id, code: l.certificate_code, target: l.target, label: TARGETS[l.target].label, holder: l.holder, title: l.title, pct: l.pct, headline: l.headline || '', since: l.created_at, verify: verifyUrl(l.certificate_code) })) }));
    }

    // Staff: approve or decline. The certificate is checked again first; a reviewer cannot approve their own link.
    if (action === 'review') {
      const id = text(body.id, 40), decision = text(body.decision, 10);
      if (!UUID.test(id) || !['approve', 'decline'].includes(decision)) return res(fail(400, 'Bad request'));
      const l = (await rest(s, 'GET', 'lms_credential_links', `id=eq.${eq(id)}`))[0];
      if (!l) return res(fail(404, 'No such link'));
      if (l.status !== 'pending_review') return res(fail(409, 'This link is not waiting for a check'));
      if (l.user_id === who.id) return res(fail(403, 'Another facilitator must check your own certificate'));
      const c = (await rest(s, 'GET', 'lms_certificates', `code=eq.${eq(l.certificate_code)}`))[0];
      if (!c || c.user_id !== l.user_id) return res(fail(409, 'The certificate no longer verifies'));
      if (decision === 'approve' && certDigest(c) !== l.digest) return res(fail(409, 'The certificate record changed since it was offered. Ask the holder to offer it again.'));
      const reviewNote = text(body.note, 300);
      if (decision === 'decline' && !reviewNote) return res(fail(400, 'Please say why, so the holder knows what to change'));
      const now = new Date().toISOString();
      const u = (await rest(s, 'PATCH', 'lms_credential_links', `id=eq.${eq(id)}&status=eq.pending_review`, { status: decision === 'approve' ? 'approved' : 'declined', review_note: reviewNote, reviewer_id: who.id, reviewed_at: now, updated_at: now }, 'return=representation'))[0];
      if (!u) return res(fail(409, 'This link changed while you were checking it. Reload.'));
      await note(s, l.user_id, 'link', decision === 'approve'
        ? `${l.title}: approved for ${TARGETS[l.target].label}.`
        : `${l.title}: not approved for ${TARGETS[l.target].label} yet. ${reviewNote}`);
      return res(ok({ link: { id: u.id, ...pubLink(u) } }));
    }

    // Staff: the Workplace talent pool, to match partners' talent intake against. Not public.
    if (action === 'talent') {
      const rows = await rest(s, 'GET', 'lms_credential_links', 'target=eq.workplace&status=eq.approved&order=reviewed_at.desc&limit=1000');
      return res(ok({ talent: rows.map((l) => ({ code: l.certificate_code, holder: l.holder, title: l.title, pct: l.pct, headline: l.headline || '', since: l.reviewed_at, verify: verifyUrl(l.certificate_code) })) }));
    }

    // Staff: the HFL-Pass hand-off. 'handoff' is a preview (sends nothing). 'send_pass' sends approved credits not sent yet,
    // and a withdrawal for links taken back after sending, only when HFL_PASS_URL and HFL_PASS_LINK_SECRET are set.
    // Nothing is anchored to any blockchain and no signing key is used here.
    if (action === 'handoff' || action === 'send_pass') {
      const rows = await rest(s, 'GET', 'lms_credential_links', 'target=eq.hfl_pass&order=reviewed_at.asc&limit=1000');
      const envelopes = [], unlinks = [];
      for (const l of rows) {
        if (l.status === 'withdrawn' && l.pass_sent_at) { unlinks.push(l); continue; }
        if (l.status !== 'approved' || (action === 'send_pass' && l.pass_sent_at)) continue;
        const c = (await rest(s, 'GET', 'lms_certificates', `code=eq.${eq(l.certificate_code)}`))[0];
        const m = c && (await rest(s, 'GET', 'members', `id=eq.${eq(l.user_id)}&select=email`))[0];
        if (c && m && m.email && certDigest(c) === l.digest) envelopes.push({ l, e: passEnvelope(l, c, m.email) });
      }
      const preview = { count: envelopes.length, withdrawals: unlinks.length, merkleRoot: merkleRoot(envelopes.map((x) => x.e.digest)), envelopes: envelopes.map((x) => x.e) };
      if (action === 'handoff') return res(ok({ preview: true, sent: false, note: 'Preview. Nothing was sent to HFL-Pass and nothing was anchored to any blockchain.', ...preview }));
      const cfg = passCfg();
      if (!cfg) return res(fail(503, 'Sending to HFL-Pass is not switched on: HFL_PASS_URL and HFL_PASS_LINK_SECRET are not set'));
      const result = { sent: 0, withdrawn: 0, failed: [] };
      for (const { l, e } of envelopes) {
        const st = await sendToPass(cfg.base, cfg.secret, e).catch(() => 0);
        if (st === 202) { result.sent++; await rest(s, 'PATCH', 'lms_credential_links', `id=eq.${eq(l.id)}`, { pass_sent_at: new Date().toISOString() }, 'return=minimal'); }
        else result.failed.push({ code: l.certificate_code, status: st });
      }
      for (const l of unlinks) {
        const st = await sendToPass(cfg.base, cfg.secret, { type: 'hfl.credential-unlink.v1', site: 'hfl', code: l.certificate_code }).catch(() => 0);
        if (st === 202) { result.withdrawn++; await rest(s, 'PATCH', 'lms_credential_links', `id=eq.${eq(l.id)}`, { pass_sent_at: null }, 'return=minimal'); }
        else result.failed.push({ code: l.certificate_code, status: st });
      }
      return res(ok(result));
    }
    return res(fail(400, 'Bad request'));
  } catch {
    return fail(502, 'Please try again in a moment');
  }
};

async function note(s, user_id, kind, body) {
  try { await rest(s, 'POST', 'lms_notifications', '', { user_id, kind, body }, 'return=minimal'); } catch { /* a missed note never blocks */ }
}
