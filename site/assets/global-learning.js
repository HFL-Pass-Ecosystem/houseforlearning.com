(() => {
  const byId = id => document.getElementById(id);
  const place = byId('place'), topic = byId('topic');
  const cards = [...document.querySelectorAll('.gl .country')];
  const fold = value => value.trim().toLowerCase().replace(/\buae\b/g,'united arab emirates');
  for (const card of cards) place.add(new Option(card.dataset.place, card.dataset.place));
  const params = new URLSearchParams(location.search);
  place.value = params.get('place') || '';
  if (!place.value) place.value = '';
  topic.value = params.get('topic') || '';
  function filter() {
    const q = fold(topic.value);
    let count = 0, visible = 0;
    for (const card of cards) {
      const name = card.dataset.place;
      const rows = [...card.querySelectorAll('li')];
      const eligible = !place.value || name === place.value;
      const matchPlace = fold(name).includes(q);
      let hits = 0;
      for (const row of rows) {
        row.hidden = !eligible || !(matchPlace || fold(row.querySelector("a").textContent).includes(q));
        if (!row.hidden) hits++;
      }
      const preview = card.querySelector('p');
      const previewMatch = preview && (matchPlace || fold(preview.textContent).includes(q));
      if (preview) preview.hidden = !previewMatch;
      card.hidden = !eligible || !(hits || previewMatch);
      card.open = !card.hidden && Boolean(q || place.value);
      if (!card.hidden) visible++;
      count += hits;
      if (rows.length) card.querySelector('small').textContent = hits ? hits + (hits === 1 ? ' course' : ' courses') : 'Exercise only';
    }
    byId('matches').textContent = visible ? count + (count === 1 ? ' course' : ' courses') + ' · ' + visible + (visible === 1 ? ' collection' : ' collections') : 'No matches. Try another topic or reset the filters.';
    const url = new URL(location.href);
    for (const field of [place,topic]) {
      if (field.value) url.searchParams.set(field.id,field.value);
      else url.searchParams.delete(field.id);
    }
    if (/^https?:$/.test(location.protocol)) history.replaceState(null,'',url);
  }
  byId('filters').hidden = false;
  topic.addEventListener('input',filter);
  place.addEventListener('change',filter);
  byId('reset').addEventListener('click',() => {
    place.value = topic.value = '';
    filter();
    place.focus();
  });
  filter();
})();