// Voice guide button. This site serves this file, call.js, mic-worklet.js and widget.css itself, from one folder,
// so no other address can change the code that runs on our pages. Only the call goes to the voice service,
// whose address the page gives in data-server. The public key only works from this site's own domains.
// Kept in step with the voice service's own copy by hand: a change there reaches our pages only through a checked release here.
(function () {
  const me = document.currentScript || document.querySelector('script[data-key][src*="widget.js"]');
  if (!me) return;
  const home = new URL('.', me.src).href, server = (me.dataset.server || new URL(me.src).origin).replace(/\/+$/, ''), key = me.dataset.key, label = me.dataset.label || 'Talk to us';
  const st = document.createElement('link'); st.rel = 'stylesheet'; st.href = `${home}widget.css`; document.head.appendChild(st);
  const box = document.createElement('div'); box.className = 'vaani-w';
  box.innerHTML = `<div class="vaani-p" role="log" aria-live="polite"></div><select class="vaani-l" aria-label="Language"><option value="en-IN">English (India)</option><option value="hi-IN">हिन्दी</option><option value="kn-IN">ಕನ್ನಡ</option><option value="ta-IN">தமிழ்</option><option value="te-IN">తెలుగు</option><option value="mr-IN">मराठी</option><option value="bn-IN">বাংলা</option><option value="gu-IN">ગુજરાતી</option><option value="ml-IN">മലയാളം</option><option value="pa-IN">ਪੰਜਾਬੀ</option><option value="ur-IN">اردو</option><option value="ar-AE">العربية</option><option value="en-US">English (US)</option><option value="en-GB">English (UK)</option><option value="fr-FR">Français</option><option value="es-ES">Español</option><option value="de-DE">Deutsch</option><option value="pt-BR">Português</option><option value="zh-CN">中文</option><option value="ja-JP">日本語</option></select><button class="vaani-b"><i></i><span></span></button>`;
  document.body.appendChild(box);
  const btn = box.querySelector('button'), panel = box.querySelector('.vaani-p'), text = btn.querySelector('span');
  btn.setAttribute('aria-label', label); text.textContent = label;   // the label is written as plain text, never as markup
  let call = null, cfg = null;
  panel.addEventListener('click', () => { if (call) { if (call.speaking) call.interrupt(); else call.done(); } });
  const add = (cls, t) => { const d = document.createElement('div'); d.className = 'vaani-m ' + cls; d.textContent = t; panel.appendChild(d); panel.scrollTop = 1e9; };
  // Sit above, never over, whatever else the page pins to this corner (other helpers, theme switch, privacy notice).
  const base = parseInt(me.dataset.bottom, 10) || 20;
  const lift = () => {
    const mine = box.getBoundingClientRect(), left = mine.right - Math.max(mine.width, 300), vh = window.innerHeight;
    let bottom = base;
    const scan = (root) => root.querySelectorAll('*').forEach((el) => {
      if (el === box || box.contains(el)) return;
      if (el.shadowRoot) scan(el.shadowRoot);
      const s = getComputedStyle(el);
      if (s.position !== 'fixed' || s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.height > vh / 2 || r.bottom < vh / 2 || r.top >= vh) return;
      if (r.right > left && r.left < mine.right) bottom = Math.max(bottom, vh - r.top + 8);
    });
    scan(document.body);
    box.style.bottom = Math.min(bottom, Math.round(vh * 0.45)) + 'px';
  };
  // Fetch the settings and call code before the click. This also wakes a sleeping server early.
  let ready = null;
  const load = () => ready || (ready = Promise.all([fetch(`${server}/widget/config/${key}`).then((r) => r.json()), import(`${home}call.js`)])
    .catch((e) => { ready = null; throw e; }));
  const warm = () => { load().catch(() => {}); };
  warm(); btn.addEventListener('pointerenter', warm);
  let turn = 0;   // goes up on every open and close, so a late answer from an old call is ignored
  const show = (on) => { panel.classList.toggle('on', on); btn.setAttribute('aria-expanded', on); text.textContent = on ? 'Close' : label; lift(); };
  const close = () => { turn++; const old = call; call = null; btn.classList.remove('live'); show(false); if (old) old.hangup(); };
  btn.setAttribute('aria-expanded', 'false');
  lift(); setInterval(lift, 1000); window.addEventListener('resize', lift);
  btn.onclick = async () => {
    if (panel.classList.contains('on')) { close(); return; }   // one click opens, the next closes
    const mine = ++turn;
    panel.innerHTML = ''; show(true);
    add('', 'Connecting\u2026'); const waiting = panel.lastChild;
    const slow = setTimeout(() => { waiting.textContent = 'Still connecting. The first call after a quiet spell can take up to a minute.'; }, 4000);
    const connected = () => { clearTimeout(slow); waiting.remove(); };
    try {
      const [settings, { VaaniCall }] = await load();
      cfg = settings;
      if (!cfg.agent_id) { ready = null; throw new Error('Voice help is not available right now.'); }
      if (mine !== turn) return;
      const c = new VaaniCall({ server, worklet: `${home}mic-worklet.js`, agentId: cfg.agent_id, key, lang: box.querySelector('.vaani-l').value, bargeIn: me.dataset.bargeIn === 'true', onEvent: (ev) => {
        if (mine !== turn) return;
        if (ev.type === 'call_started' || ev.type === 'error' || ev.type === 'closed' || ev.type === 'call_ended') connected();
        if (ev.type === 'call_started') { btn.classList.add('live'); text.textContent = 'End call'; if (ev.greeting) add('', ev.greeting); }
        if (ev.type === 'transcript' && ev.final) add(ev.role === 'user' ? 'u' : '', ev.text);
        if (ev.type === 'error') add('', ev.error);
        if ((ev.type === 'call_ended' || ev.type === 'closed') && call) { btn.classList.remove('live'); text.textContent = 'Close'; call = null;
          const n = document.createElement('div'); n.className = 'vaani-n'; n.textContent = 'Call ended. This was an AI voice assistant.'; panel.appendChild(n); }
      } });
      call = c;
      add('', `You are talking to an AI voice assistant for ${cfg.site}. The call is recorded as text. I listen after I finish speaking; tap this box to stop me, or to say you have finished.`);
      await c.start();
      if (mine !== turn) c.hangup();
    } catch (e) { connected(); if (mine === turn) { add('', e.message || 'Could not start the call.'); call = null; } }
  };
})();
