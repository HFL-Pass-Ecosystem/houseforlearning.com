// Finds lines that talk our own offer down, in pages, scripts, captions and data (owner's rule S43, 23 December 2026).
//   node quality/wording.mjs site            fails (exit 1) and lists every such line with its file
//   node quality/wording.mjs --test          proves the rules both ways on the examples below
// Agreed exceptions go in quality/wording-allow.json: [{ "text": "part of the line", "why": "..." }]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OFFER = '(?:courses?|lessons?|pathways?|enrolments?|enrollments?|certificates?|payments?|sign-?ups?|membership|members(?:’|\')? area|marketplace|workplace|academ(?:y|ies)|programmes?|services?|bookings?|orders?|apps?|site|features?|products?|tools?|systems?|platform|courses and certificates)';
export const RULES = [
  ['talks the job down', /\b(?:do(?:es)? not|don[’']t|doesn[’']t|cannot|can[’']t|never|no) (?:promise|guarantee)s?\b[^.!?]{0,40}\b(?:jobs?|work|income|employment|roles?|entry|positions?)\b/i],
  ['talks the job down', /\b(?:jobs?|work|income|employment|participation)\b[^.!?]{0,30}\b(?:is|are) not (?:promised|guaranteed)\b|\bno (?:job|income)\b[^.!?]{0,20}\bis promised\b|\bnot (?:a )?promises? of (?:a )?(?:job|work|income)\b/i],
  ['talks the job down', /\bno (?:course|pathway|programme|certificate) (?:can|will|could) (?:promise|guarantee)\b|\bnot vacancies\b|\b(?:not|never|no) promised? (?:partners? )?(?:jobs|earnings)\b/i],
  ['previews', /\b(?:these|courses|they|this) (?:are|is) (?:only |just )?(?:course |a )?previews?\b|\bpreviews? (?:for now|only)\b|\bcourse previews\b/i],
  ['says it is closed', new RegExp(`\\b${OFFER}\\b[^.!?]{0,60}\\b(?:is|are) not (?:yet )?(?:open|live|available|on sale|ready|switched on|offered)\\b`, 'i')],
  ['says it is closed', /\bnothing (?:here |on this page )?(?:is|can be) (?:listed or )?(?:bookable|booked)\b|\bnot open for (?:payment|booking|enrol?lment|sale)\b/i],
  ['says it is closed', /\bnot yet (?:open|published|offered|available|on sale|live|switched on|for sale|open to)\b|\bnot (?:open|live|offered|on sale) yet\b/i],
  ['coming soon', /\bcoming soon\b|\bunder construction\b|\bbeing prepared\b(?! (?:by|in the (?:lab|kitchen|field)))/i],
  ['talks the job down', /\b(?:cannot|can[’']t|will not|won[’']t|does not|doesn[’']t) (?:get|give|bring|find|lead)(?: you)?(?: to)? (?:a |an |any )?(?:jobs?|work|income|employment)\b/i],
  ['says it is closed', new RegExp(`\\b${OFFER}\\b[^.!?]{0,40}\\b(?:has|have) not (?:yet )?(?:started|opened|begun|launched)\\b|\\b(?:sign-?up|enrol?lment|registration|booking|marketplace|workplace)s? (?:is|are) (?:currently |still |now )?closed\\b`, 'i')],
  ['says it is closed', /\bno (?:opening |start )?date (?:has been |is |was )?(?:set|fixed)\b[^.!?]{0,30}\b(?:open|launch|start)|\bopens? with the members area\b/i],
  ['coming soon', /\b(?:launching|opening|arriving|available|live) soon\b/i],
  ['test text', /\bsample dates?\b|\b(?:for|on) (?:the|our|this) test (?:web)?site\b|\bopens soon\b|\b(?:is |are )?not built yet\b/i],
  ['planned', /\b(?:credits?|badges?) (?:is|are) planned\b|\b(?:our|these) (?:courses?|lessons?|certificates?|apps?|services?) (?:is|are) (?:still )?planned\b/i],
  ['planned', /\((?:planned)\)|\bplanned, not (?:yet|open)\b|\beverything (?:here|on this page) is planned\b/i],
  ['test only', /(?:^|[.!?"'] )["']?test only[.:]|\((?:test only)\)|\bin this test\b[^.!?]*\b(?:money|payment)\b|\btest-only\b|\bpayments?\b (?:is|are) [^.!?]{0,12}\bin test mode\b|\b(?:draft|sample[a-z ]*|certificate|preview) for testing\b|\bnothing (?:here )?is live\b|(?:^|[.!?] )not live\./i],
  ['we do not have it', /\bwe (?:do not|don[’']t|cannot|can[’']t) (?:yet )?(?:have|offer|provide|teach|run|deliver) (?:this|that|any|it|these|those)\b/i],
];
// Facts that must stay as they are: safety, law, data, price terms, and lesson text about other people's promises.
export const FACTS = [
  /\b(?:under construction)\b.*\b(?:founder|building on|bridge|site safety)\b/i,
  /\bpractise within your limits\b/i,
  /\bno guarantees of income\b|\bwhat you may claim\b|\ba bill is being prepared\b|\bquotation being prepared\b/i,
  /\bnever promise\b|\bdo not promise (?:results|what|secrecy|delivery|features|cures?)\b/i,
];

const HERE = path.dirname(fileURLToPath(import.meta.url));
const decode = s => s.replace(/&(?:amp|#38);/g, '&').replace(/&(?:quot|#34);/g, '"').replace(/&(?:apos|#39|#x27|rsquo);/g, "'").replace(/&nbsp;/g, ' ');
const INLINE = /<\/?(?:a|abbr|b|em|i|small|span|strong)\b[^>]*>/gi;

export function lines(text, ext) {
  let t = text;
  if (ext === '.html' || ext === '.svg') {
    const said = [...t.matchAll(/<(?:meta|img|a|button|input)\b[^>]*?\b(?:content|alt|title|aria-label|placeholder)="([^"]{8,})"/gi)].map(m => m[1]).join('\n');
    t = t.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ') + '\n' + said;
  } else if (ext !== '.vtt' && ext !== '.json') {
    t = t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*(?:\/\/|#).*$/gm, '');
  }
  return decode(t.replace(INLINE, '').replace(/<[^>\n]{1,400}>/g, '\n').replace(/\\n/g, '\n'))
    .split(/(?<=[.!?])\s+|\n|["`]\s*[,:;)\]}]|',\s*'/).map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s.length > 6);
}

export function check(line, allow = []) {
  if (FACTS.some(f => f.test(line)) || allow.some(a => line.includes(a.text))) return null;
  const hit = RULES.find(([, re]) => re.test(line));
  return hit ? hit[0] : null;
}

function* walk(p) {
  if (fs.statSync(p).isFile()) { yield p; return; }
  for (const d of fs.readdirSync(p, { withFileTypes: true })) {
    if (/^(?:node_modules|\.git|vendor|tests?|family-story)$/.test(d.name)) continue;
    const q = path.join(p, d.name);
    if (d.isDirectory()) yield* walk(q);
    else if (/\.(?:html|js|mjs|json|vtt|svg|txt|py|java)$/.test(d.name) && !/\.min\.js$|mermaid|supabase\.js/.test(d.name)) yield q;
  }
}

export const MUST_FAIL = [
  'A pathway does not promise a job.', 'Courses are previews for now.', 'Paid enrolment and skill certificates are not open.',
  'Learning material, not legal advice, and no job or income is promised.', 'These are examples, not promises of a job.',
  'Work and income are not promised; you build the skill.', 'Our AI guides are coming soon.', 'The HFL Marketplace (Planned)',
  'These systems are being built. They are not yet open to the public.', 'Draft. Not live.', 'Everything on this page is planned.',
  'Not on sale yet: no payment is taken.', 'Units being prepared', 'Test only. No real money is taken.', 'Online payments are still in test mode.', 'We do not have this yet.',
  'No course can promise that.', 'Pathways are routes, not vacancies.', 'This is not open for payment.',
  'This course cannot get you a job.', 'Enrolment has not started.', 'Launching soon', 'Our course catalogue is opening soon.', 'Sign-up is currently closed.',
  'Paid enrolment is closed.', 'No date has been set for opening.', 'Dates and booking open with the members area.', 'Stacking them into credits is planned.',
  'These are sample dates for the test site.', 'Opens soon', 'A full course is next, and is not built yet.',
];
export const MUST_PASS = [
  'A pathway on our platform, in our ecosystem and our communities, is a sure way to an author\'s, a trainer\'s or an earner\'s role.',
  'We do not sell your data, and we do not use it for advertising.', 'You see the price, taxes and fees before you pay.',
  'If you smell gas, leave the building and call the emergency number. Do not use a lift.', 'Test only on systems you own or have written permission to test.',
  'This is learning material. For medical decisions, ask a qualified professional.', 'Never promise a cure.', 'Use is at your own risk; practise within your limits and follow your doctor\'s advice.', 'Pass: no criterion at Not yet.',
  'Refunds are paid within 14 days.', 'A degree can only be awarded by a body entitled to award it.', 'The panel is not live when the breaker is locked off.',
  'Explain how events are planned, delivered and reviewed.', 'Under 16? Ask a parent or guardian to sign up with you.', 'Listening is not available in this browser.',
  'Work happens in labs and on test sites.',
];

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === '--test') {
    const bad = [...MUST_FAIL.filter(l => !check(l)).map(l => 'should fail: ' + l), ...MUST_PASS.filter(l => check(l)).map(l => 'should pass: ' + l)];
    console.log(bad.length ? bad.join('\n') : `wording rules: ${MUST_FAIL.length} bad lines caught, ${MUST_PASS.length} good lines passed`);
    process.exit(bad.length ? 1 : 0);
  }
  const file = path.join(HERE, 'wording-allow.json');
  const allow = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  const found = new Map(); let files = 0;
  for (const root of args.length ? args : ['site']) for (const p of walk(root)) {
    files++;
    for (const l of lines(fs.readFileSync(p, 'utf8'), path.extname(p))) {
      const why = check(l, allow);
      if (why) { const k = why + ' | ' + l.slice(0, 220); if (!found.has(k)) found.set(k, []); found.get(k).push(p); }
    }
  }
  for (const [k, ps] of [...found].sort((a, b) => b[1].length - a[1].length)) console.log(`${ps.length} x ${ps[0]} | ${k}`);
  console.log(`${files} files read, ${found.size} self-defeating lines found`);
  process.exit(found.size ? 1 : 0);
}
