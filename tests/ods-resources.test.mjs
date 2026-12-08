import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../netlify/functions/ods-resources.mjs';

const request = (path, method = 'GET') => new Request(`https://houseforlearning.com${path}`, { method });
const json = (value) => new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } });

test('allows only the fixed, privacy-safe catalogue topics', async () => {
  let calls = 0;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => { calls++; return json({}); };
  try {
    const invalid = await handler(request('/api/ods-resources?topic=Acme%20customer%20name'));
    assert.equal(invalid.status, 400);
    assert.equal(calls, 0);
    const wrongMethod = await handler(request('/api/ods-resources?topic=sales', 'POST'));
    assert.equal(wrongMethod.status, 405);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = oldFetch; }
});

test('returns only explicitly rights-marked Internet Archive metadata and labels library access', async () => {
  const oldFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, options) => {
    seen.push({ url: new URL(url), options });
    if (String(url).includes('archive.org')) return json({ response: { docs: [
      { identifier: 'pdm-record', title: 'Open title', creator: ['A Writer'], year: '1924', licenseurl: 'https://creativecommons.org/publicdomain/mark/1.0/' },
      { identifier: 'unknown-record', title: 'Unverified title', licenseurl: '' },
    ] } });
    return json({ docs: [
      { key: '/works/OL123W', title: 'Borrowable title', author_name: ['A Writer'], first_publish_year: 1984, ebook_access: 'borrowable' },
      { key: '/works/OL456W', title: 'Public access title', ebook_access: 'public' },
      { key: '/authors/OL789A', title: 'Unsupported record type', ebook_access: 'public' },
    ] });
  };
  try {
    const result = await handler(request('/api/ods-resources?topic=sales'));
    const payload = await result.json();
    assert.equal(result.status, 200);
    assert.equal(payload.internetArchive.length, 1);
    assert.equal(payload.internetArchive[0].rightsType, 'pdm-marked-review');
    assert.equal(payload.internetArchive[0].url, 'https://archive.org/details/pdm-record');
    assert.equal(payload.openLibrary.length, 2);
    assert.match(payload.openLibrary[0].rightsLabel, /Borrowable access/);
    assert.match(payload.openLibrary[1].rightsLabel, /does not establish an open reuse license/);
    assert.equal(seen.length, 2);
    assert.ok(seen.every(({ options }) => options.headers['User-Agent'].includes('HouseForLearning-ODS-MIMO-Pilot')));
    const iaQuery = seen.find((item) => String(item.url).includes('archive.org')).url.searchParams.get('q');
    assert.match(iaQuery, /mediatype:texts/);
    assert.match(iaQuery, /licenseurl:/);
    const olUrl = seen.find((item) => String(item.url).includes('openlibrary.org')).url;
    assert.equal(olUrl.searchParams.get('limit'), '8');
    assert.match(olUrl.searchParams.get('q'), /^title:/);
  } finally { globalThis.fetch = oldFetch; }
});

test('serves metadata from a short cache and never returns work files', async () => {
  const oldFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls++;
    if (String(url).includes('archive.org')) return json({ response: { docs: [] } });
    return json({ docs: [{ key: '/works/OL111W', title: 'Catalogue item', ebook_access: 'no_ebook', text: 'must not be copied' }] });
  };
  try {
    const first = await handler(request('/api/ods-resources?topic=communication'));
    const second = await handler(request('/api/ods-resources?topic=communication'));
    const payload = await second.json();
    assert.equal(first.headers.get('Cache-Control').includes('max-age=600'), true);
    assert.equal(second.headers.get('X-ODS-Cache'), 'HIT');
    assert.equal(calls, 2);
    assert.equal(JSON.stringify(payload).includes('must not be copied'), false);
  } finally { globalThis.fetch = oldFetch; }
});

test('reports a catalogue outage without returning source content', async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    const result = await handler(request('/api/ods-resources?topic=management'));
    assert.equal(result.status, 502);
    assert.match((await result.json()).error, /temporarily unavailable/);
  } finally { globalThis.fetch = oldFetch; }
});

test('keeps a partial provider failure on a short cache', async () => {
  const oldFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls++;
    if (String(url).includes('archive.org')) return json({ response: { docs: [] } });
    throw new Error('Open Library unavailable');
  };
  try {
    const first = await handler(request('/api/ods-resources?topic=customer-service'));
    const payload = await first.json();
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('Cache-Control').includes('max-age=30'), true);
    assert.equal(payload.notices.length, 1);
    const second = await handler(request('/api/ods-resources?topic=customer-service'));
    assert.equal(second.headers.get('X-ODS-Cache'), 'HIT');
    assert.equal(second.headers.get('Cache-Control').includes('max-age=30'), true);
    assert.equal(calls, 2);
  } finally { globalThis.fetch = oldFetch; }
});
