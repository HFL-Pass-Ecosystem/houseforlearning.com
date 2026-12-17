// POST /api/forms: the four working forms on the inside pages (talent intake, course feedback, workshop sheet, finance exercise).
// Signed-in members only. Entries are kept in the messages table with a "Form:" topic, so no new table is needed.
import { ok, fail, ref, text, readBody, save, notify } from './_lib.mjs';
import { whoIs } from './_session.mjs';

const KINDS = {
  talent: { label: 'Talent intake', fields: ['role', 'place_kind', 'batch', 'start', 'end', 'replacement', 'budget', 'cost_centre', 'places', 'skills', 'approver'], need: ['role', 'place_kind'] },
  feedback: { label: 'Course feedback', fields: ['course', 'content', 'teacher', 'practice', 'platform', 'support', 'value', 'comment'], need: ['course'] },
  workshop: { label: 'Workshop sheet', fields: ['workshop', 'action', 'process', 'need', 'interest', 'money', 'time', 'commitment'], need: ['action'] },
  finance: { label: 'Finance exercise', fields: ['exercise', 'answer', 'working'], need: ['exercise', 'answer'] },
};

const member = async (req) => { const w = await whoIs(req); return w && w.email ? w.email : null; };

export default async (req) => {
  const { body, error, spam } = await readBody(req);
  if (error) return fail(...error);
  if (spam) return ok({ ref: ref('FRM') });
  const spec = KINDS[body.kind];
  if (!spec) return fail(400, 'Unknown form');
  const email = await member(req);
  if (!email) return fail(401, 'Please sign in first');
  const lines = [], data = {};
  for (const f of spec.fields) {
    data[f] = text(body[f], f === 'comment' || f === 'working' || f === 'skills' ? 2000 : 400);
    if (data[f]) lines.push(`${f}: ${data[f]}`);
  }
  for (const f of spec.need) if (!data[f]) return fail(400, 'Please fill the required fields');
  const row = { ref: ref('FRM'), name: 'Member form', email, topic: `Form: ${spec.label}`, message: lines.join('\n'), page: text(body.page, 300), site: 'houseforlearning.com' };
  const s = await save('messages', row);
  if (s.status !== 200) return fail(s.status, 'Not saved');
  await notify(`Member form ${row.ref}: ${spec.label}`, [`From: ${email}`, '', ...lines]);
  return ok({ ref: row.ref });
};
