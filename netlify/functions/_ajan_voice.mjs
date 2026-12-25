// Ajan SNS voice and chat flow (offline draft). Pure logic: no calls, no storage, no routing to people.
// Each turn takes the state and the visitor's input and returns the next prompt. Nothing is connected to a
// telephone line, an agent queue or a wait time. Browser voice gives text; this module only decides what to say.
// Wording uses synthetic examples only. Settings in FLOW_CONFIG can be changed by the owner.
export const FLOW_CONFIG = {
  recordingNotice: null,          // e.g. "This conversation may be recorded to improve the service." Set only when true.
  maxRetries: 2,                  // retries for silence or unclear input before the alternative is offered
  intents: [
    { key: '1', label: 'courses', words: ['course', 'learn', 'study', 'lesson', 'exam'] },
    { key: '2', label: 'jobs', words: ['job', 'career', 'resume', 'interview', 'salary'] },
    { key: '3', label: 'orders', words: ['order', 'buy', 'price', 'quote', 'product'] },
    { key: '4', label: 'documents', words: ['document', 'file', 'report', 'summary', 'pdf'] },
    { key: '5', label: 'help', words: ['help', 'account', 'login', 'pass', 'refund'] },
  ],
  handoffAvailable: false,        // no live person is connected. Keep false until a real handoff exists.
  alternative: 'You can type your question in the chat, or send a written message.',
};

export const start = (cfg = FLOW_CONFIG) => {
  const lines = ['Hello, you have reached the Ajan SNS desk.'];
  if (cfg.recordingNotice) lines.push(cfg.recordingNotice);
  lines.push('Say or press a number: 1 for courses, 2 for jobs, 3 for orders, 4 for documents, 5 for help. Or say what you need.');
  return { state: 'menu', retries: 0, say: lines.join(' '), alt: cfg.alternative };
};

const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();

export function listen(state, input, cfg = FLOW_CONFIG) {
  const text = norm(input);
  if (!text) return retry(state, cfg, 'I did not hear anything.');
  if (/^(stop|bye|goodbye|end|no thanks)$/.test(text)) return close(cfg);
  if (/\b(person|human|agent|operator|someone real)\b/.test(text)) return handoff(cfg);
  const digit = text.match(/^\d$/)?.[0];
  const hit = cfg.intents.find((i) => i.key === digit) || cfg.intents.find((i) => i.words.some((w) => text.includes(w)));
  if (!hit) return retry(state, cfg, 'Sorry, I did not understand that.');
  return { state: 'intent:' + hit.label, retries: 0, say: `You chose ${hit.label}. Please tell me a little more, or type it. Say stop to finish.`, alt: cfg.alternative, intent: hit.label };
}

function retry(state, cfg, prefix) {
  const n = (state.retries || 0) + 1;
  if (n > cfg.maxRetries) return { state: 'fallback', retries: n, say: `${prefix} ${cfg.alternative}`, alt: cfg.alternative };
  return { state: state.state, retries: n, say: `${prefix} Please say or press a number, or say stop.`, alt: cfg.alternative };
}

// Honest handoff: no live person is connected, so we say so and do not promise an agent or a time.
export function handoff(cfg = FLOW_CONFIG) {
  if (cfg.handoffAvailable) return { state: 'handoff', retries: 0, say: 'I am connecting you to a person now.', alt: cfg.alternative };
  return { state: 'fallback', retries: 0, say: `I cannot connect you to a person from here yet. ${cfg.alternative}`, alt: cfg.alternative };
}

export function close(cfg = FLOW_CONFIG) {
  return { state: 'closed', retries: 0, say: 'Thank you for contacting the Ajan SNS desk. Goodbye.', alt: cfg.alternative };
}

// Chat text and browser voice share one flow. Input that is only a visitor's typed text uses the same rules.
export function run(turns, cfg = FLOW_CONFIG) {
  let s = start(cfg); const out = [s.say];
  for (const t of turns) { s = listen(s, t, cfg); out.push(s.say); if (s.state === 'closed') break; }
  return { final: s, transcript: out };
}
