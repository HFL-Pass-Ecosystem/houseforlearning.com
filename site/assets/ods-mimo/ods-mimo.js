(() => {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const text = (tag, value, className) => {
    const node = document.createElement(tag);
    node.textContent = value == null ? '' : String(value);
    if (className) node.className = className;
    return node;
  };
  const setStatus = (id, value) => { const node = byId(id); if (node) node.textContent = value; };

  async function loadPilot() {
    const host = byId('pilot-content');
    if (!host) return null;
    try {
      const response = await fetch('assets/ods-mimo/pilot.json', { credentials: 'same-origin' });
      if (!response.ok) throw new Error('pilot data unavailable');
      const pilot = await response.json();
      const pieces = [
        { title: 'Author it', label: 'Trainer design', body: 'Use the evidence map, sample questions and short role-play. Trainers adapt it to their sector after checking local evidence and rights.' },
        { title: 'Train it', label: 'Visual · aural · hands-on', body: 'Show a signal map, model a spoken teach-back, then coach pairs through a customer conversation.' },
        { title: 'Learn it', label: 'Four short lessons', body: `${pilot.course.lessons.length} practice blocks build from market signals to an agreed review.` },
        { title: 'Earn it', label: 'Career evidence', body: 'Save a reviewed, de-identified outcome map as portfolio evidence and explore the linked HFL career, marketplace and workplace routes.' }
      ];
      host.replaceChildren();
      pieces.forEach((piece, index) => {
        const card = document.createElement('article');
        card.className = 'ods-card';
        card.append(text('p', piece.label, 'ods-label'), text('h3', `${String(index + 1).padStart(2, '0')} · ${piece.title}`), text('p', piece.body));
        host.append(card);
      });
      const summary = document.createElement('div');
      summary.className = 'ods-card ods-course-summary';
      summary.append(text('p', `${pilot.taxonomy.sectorCode} · ${pilot.taxonomy.sector} / ${pilot.taxonomy.pathwayCode} · ${pilot.taxonomy.pathway}`, 'ods-label'), text('h3', pilot.course.title), text('p', pilot.purpose));
      const outcomes = document.createElement('ul');
      pilot.course.outcomes.forEach((item) => outcomes.append(text('li', item)));
      summary.append(outcomes);
      const lessons = document.createElement('div');
      lessons.className = 'ods-lesson-list';
      pilot.course.lessons.forEach((lesson) => {
        const row = document.createElement('article');
        row.append(text('h4', `${lesson.title} · ${lesson.minutes} min`), text('p', `${lesson.mode}: ${lesson.practice}`));
        lessons.append(row);
      });
      summary.append(lessons);
      const skillsHead = text('h4', 'Competency evidence');
      summary.append(skillsHead);
      const skills = document.createElement('ul');
      pilot.competencies.forEach((skill) => skills.append(text('li', `${skill.name}: ${skill.evidence}`)));
      summary.append(skills);
      host.append(summary);
      const prompt = byId('manav-prompt');
      if (prompt) prompt.textContent = pilot.manavAi.prompt;
      return pilot;
    } catch {
      host.replaceChildren(text('p', 'The pilot outline could not be loaded. Please refresh the page or return to Pathways.'));
      return null;
    }
  }

  const form = byId('outcome-form');
  if (form) form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const labels = [['signal', 'Signal'], ['outcome', 'Desired change'], ['measure', 'Measure and review'], ['owner', 'Owner and next action']];
    const output = byId('outcome-output');
    output.replaceChildren();
    const title = text('strong', 'Your local practice map');
    output.append(title);
    const list = document.createElement('dl');
    labels.forEach(([key, label]) => {
      list.append(text('dt', label), text('dd', data.get(key) || 'Add this together with the customer.'));
    });
    output.append(list);
    output.hidden = false;
  });
  const clearButton = byId('clear-map');
  if (clearButton) clearButton.addEventListener('click', () => {
    form.reset();
    const output = byId('outcome-output');
    output.replaceChildren();
    output.hidden = true;
    form.querySelector('input')?.focus();
  });

  const speechButton = byId('speak-case');
  if (speechButton) speechButton.addEventListener('click', () => {
    if (!('speechSynthesis' in window)) { setStatus('speech-status', 'Speech playback is not available in this browser.'); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance('A fictional facilities team across three sites reports 28 service tickets in a typical month. It has no shared baseline for missed routine inspections. What would you ask before recommending a change?');
    utterance.onstart = () => setStatus('speech-status', 'Playing the fictional case on this device.');
    utterance.onend = () => setStatus('speech-status', '');
    utterance.onerror = () => setStatus('speech-status', 'Speech playback could not start.');
    window.speechSynthesis.speak(utterance);
  });

  const copyButton = byId('copy-manav');
  if (copyButton) copyButton.addEventListener('click', async () => {
    const prompt = byId('manav-prompt')?.textContent || '';
    if (!prompt || prompt === 'Loading the prompt…') return;
    try {
      await navigator.clipboard.writeText(prompt);
      setStatus('copy-status', 'Copied. Nothing was sent to an AI service.');
    } catch {
      setStatus('copy-status', 'Clipboard access is unavailable. Open “See the prompt” to select and copy it.');
      byId('manav-prompt')?.focus();
    }
  });

  const resultHost = byId('resource-results');
  function addResult(source, item) {
    const card = document.createElement('article');
    card.className = 'ods-result';
    const link = document.createElement('a');
    try {
      const url = new URL(item.url);
      if (!['archive.org', 'openlibrary.org'].includes(url.hostname)) return;
      link.href = url.href;
      link.rel = 'noopener';
    } catch { return; }
    link.textContent = item.title || 'Untitled catalogue record';
    link.target = '_blank';
    card.append(text('p', source, 'ods-label'), link);
    if (item.creator) card.append(text('p', item.creator));
    if (item.year) card.append(text('p', String(item.year)));
    card.append(text('p', item.rightsLabel || 'Metadata reference; check the linked record before reuse.', 'ods-rights-label'));
    resultHost.append(card);
  }
  function addDirectSearchLinks(topic) {
    const note = document.createElement('p');
    note.className = 'ods-direct-links';
    const ia = document.createElement('a'); ia.href = `https://archive.org/search?query=${encodeURIComponent(topic)}`; ia.rel = 'noopener'; ia.target = '_blank'; ia.textContent = 'Search Internet Archive';
    const ol = document.createElement('a'); ol.href = `https://openlibrary.org/search?q=${encodeURIComponent(topic)}`; ol.rel = 'noopener'; ol.target = '_blank'; ol.textContent = 'Search Open Library';
    note.append(document.createTextNode('Open a catalogue search directly: '), ia, document.createTextNode(' · '), ol);
    resultHost.append(note);
  }
  document.querySelectorAll('[data-topic]').forEach((button) => button.addEventListener('click', async () => {
    if (!resultHost) return;
    document.querySelectorAll('[data-topic]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    resultHost.replaceChildren();
    const topic = button.dataset.topic;
    setStatus('resource-status', `Searching Internet Archive and Open Library metadata for ${topic}…`);
    document.querySelectorAll('[data-topic]').forEach((item) => { item.disabled = true; });
    try {
      const response = await fetch(`/api/ods-resources?topic=${encodeURIComponent(topic)}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Search unavailable');
      const archive = payload.internetArchive || [];
      const library = payload.openLibrary || [];
      archive.forEach((item) => addResult('Internet Archive', item));
      library.forEach((item) => addResult('Open Library · catalogue metadata only', item));
      const notes = payload.notices || [];
      if (resultHost.childElementCount) setStatus('resource-status', `Found ${archive.length} Internet Archive rights-marked record(s) and ${library.length} Open Library catalogue record(s). ${notes.join(' ')}`);
      else setStatus('resource-status', `No matching records were returned. ${notes.join(' ')}`);
      if (notes.length) addDirectSearchLinks(topic);
    } catch {
      setStatus('resource-status', 'The catalogue search is temporarily unavailable. You can search the catalogues directly: Internet Archive or Open Library.');
      addDirectSearchLinks(topic);
    } finally {
      document.querySelectorAll('[data-topic]').forEach((item) => { item.disabled = false; });
    }
  }));

  loadPilot();
})();
