// Draft (not live): builds a handoff request for a person when the bots cannot solve it.
// Sends nothing. The caller decides what to do with the result. Recording is off by default.
export const CONFIG = {
  recording: false,              // must stay false unless recording is really in place and the wording is approved
  consentText: 'I agree that my message will be read by a person to answer my request. I understand I may not get an immediate reply.',
  routes: {                      // mailboxes as chosen by the owner, 25 Dec 2026
    'hfl-phygital-markets.com': 'hfl.ceo@hfl-pass.com',
    'houseforlearning.com': 'hfl.ceo@hfl-pass.com',
    'hflglobalinvestments.com': 'hfl.ceo@hfl-pass.com',
    'yantra-global.com': 'hfl.ceo@hfl-pass.com',
    'hfl-pass.com': 'hfl.ceo@hfl-pass.com',
    'yantra.avyramicrosystems.com': 'promoters@avyramicrosystems.com',
    'avyramicrosystems.com': 'promoters@avyramicrosystems.com',
  },
  topics: ['Call request', 'Account or request', 'Support item', 'Website problem'],
  failure: 'We could not save your request just now. Please try again later.',
};

const isEmail = (v) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v);

export function buildRequest(input, cfg = CONFIG) {
  const site = String(input.site || '').toLowerCase();
  const to = cfg.routes[site];
  if (!to) return { ok: false, error: 'Unknown website.' };
  const name = String(input.name || '').trim().slice(0, 120);
  const email = String(input.email || '').trim().slice(0, 190);
  const topic = cfg.topics.includes(input.topic) ? input.topic : null;
  const message = String(input.message || '').trim().slice(0, 2000);
  if (!name) return { ok: false, error: 'Please tell us your name.' };
  if (!isEmail(email)) return { ok: false, error: 'Please enter a valid email address.' };
  if (!topic) return { ok: false, error: 'Please choose a topic.' };
  if (input.consent !== true) return { ok: false, error: 'Please tick the box to agree before we send your request.' };
  return { ok: true, to, subject: `[${site}] ${topic}`, body: `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\n${message}`, recording: cfg.recording };
}

export const failureResult = (cfg = CONFIG) => ({ ok: false, error: cfg.failure });
