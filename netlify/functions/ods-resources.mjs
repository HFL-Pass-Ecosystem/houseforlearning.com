// On-demand, metadata-only catalogue lookup for the ODS-MIMO learning pilot.
// No work files, full text, learner details or arbitrary search strings are accepted.
const TOPICS = Object.freeze({
  sales: ['sales'],
  marketing: ['marketing'],
  management: ['management'],
  communication: ['communication'],
  'customer-service': ['customer', 'service'],
});
const ALLOWED_LICENSES = Object.freeze([
  'https://creativecommons.org/publicdomain/mark/1.0/',
  'https://creativecommons.org/publicdomain/zero/1.0/',
  'https://creativecommons.org/licenses/by/4.0/',
  'https://creativecommons.org/licenses/by-sa/4.0/',
]);
const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=600, stale-while-revalidate=3600',
  'X-Content-Type-Options': 'nosniff',
};
const PARTIAL_CACHE = 'public, max-age=30, stale-while-revalidate=30';
const UA = 'HouseForLearning-ODS-MIMO-Pilot/0.1 (+https://houseforlearning.com/contact.html)';
const memo = new Map();

const response = (status, payload, extra = {}) => new Response(JSON.stringify(payload), {
  status,
  headers: { ...HEADERS, ...extra },
});
const normalizeLicense = (value) => String(value || '').trim().toLowerCase().replace(/^http:/, 'https:').replace(/\/$/, '');

function rightsFor(value) {
  const license = normalizeLicense(Array.isArray(value) ? value[0] : value);
  if (license === 'https://creativecommons.org/publicdomain/mark/1.0') {
    return { type: 'pdm-marked-review', label: 'Public Domain Mark shown in metadata; verify jurisdiction and third-party rights before reuse.' };
  }
  if (license === 'https://creativecommons.org/publicdomain/zero/1.0') {
    return { type: 'cc0', label: 'CC0 marked in metadata; check the linked record and any third-party rights.' };
  }
  if (license === 'https://creativecommons.org/licenses/by/4.0') {
    return { type: 'cc-by-4.0', label: 'CC BY 4.0 marked in metadata; attribution is required, and record-level checks still apply.' };
  }
  if (license === 'https://creativecommons.org/licenses/by-sa/4.0') {
    return { type: 'cc-by-sa-4.0', label: 'CC BY-SA 4.0 marked in metadata; attribution and share-alike terms apply.' };
  }
  return null;
}

function asList(value) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

async function fetchJson(url) {
  const result = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!result.ok) throw new Error(`catalogue returned ${result.status}`);
  return result.json();
}

async function internetArchive(terms) {
  const titleQuery = terms.map((term) => `"${term}"`).join(' AND ');
  const licenseQuery = ALLOWED_LICENSES.map((license) => `licenseurl:"${license}"`).join(' OR ');
  const query = `title:(${titleQuery}) AND mediatype:texts AND (${licenseQuery})`;
  const url = new URL('https://archive.org/advancedsearch.php');
  url.searchParams.set('q', query);
  ['identifier', 'title', 'creator', 'year', 'date', 'licenseurl'].forEach((field) => url.searchParams.append('fl[]', field));
  url.searchParams.set('rows', '12');
  url.searchParams.set('page', '1');
  url.searchParams.set('output', 'json');
  const data = await fetchJson(url);
  const docs = data?.response?.docs;
  if (!Array.isArray(docs)) throw new Error('unexpected Internet Archive response');
  return docs.flatMap((doc) => {
    const rights = rightsFor(doc.licenseurl);
    const id = String(doc.identifier || '');
    if (!rights || !/^[a-zA-Z0-9._-]{1,160}$/.test(id)) return [];
    const record = {
      title: String(doc.title || 'Untitled record').slice(0, 240),
      creator: asList(doc.creator).map((v) => String(v).slice(0, 100)).slice(0, 3).join(', '),
      year: Number.parseInt(doc.year || String(doc.date || '').slice(0, 4), 10) || null,
      url: `https://archive.org/details/${encodeURIComponent(id)}`,
      rightsType: rights.type,
      rightsLabel: rights.label,
    };
    return [record];
  }).slice(0, 6);
}

function openLibraryLabel(access) {
  if (access === 'borrowable') return 'Borrowable access; use through the library under its terms. No text is provided here.';
  if (access === 'printdisabled') return 'Print-disabled access; follow the library’s eligibility and access terms. No text is provided here.';
  if (access === 'public') return 'Public access is reported; this does not establish an open reuse license. Check the specific edition.';
  if (access === 'no_ebook') return 'Catalogue reference only; no ebook access is reported.';
  return 'Catalogue metadata only; no reuse license is inferred from this record.';
}

async function openLibrary(terms) {
  const url = new URL('https://openlibrary.org/search.json');
  url.searchParams.set('q', `title:${terms.join(' ')}`);
  url.searchParams.set('fields', 'title,author_name,first_publish_year,key,ebook_access');
  url.searchParams.set('limit', '8');
  const data = await fetchJson(url);
  if (!Array.isArray(data?.docs)) throw new Error('unexpected Open Library response');
  return data.docs.flatMap((doc) => {
    const key = String(doc.key || '');
    if (!/^\/works\/OL[0-9]+W$/.test(key)) return [];
    const access = ['public', 'borrowable', 'printdisabled', 'no_ebook'].includes(doc.ebook_access) ? doc.ebook_access : 'unclassified';
    return [{
      title: String(doc.title || 'Untitled catalogue record').slice(0, 240),
      creator: asList(doc.author_name).map((v) => String(v).slice(0, 100)).slice(0, 3).join(', '),
      year: Number.parseInt(doc.first_publish_year, 10) || null,
      url: `https://openlibrary.org${key}`,
      access,
      rightsLabel: openLibraryLabel(access),
    }];
  }).slice(0, 6);
}

export default async function handler(request) {
  if (request.method !== 'GET') return response(405, { error: 'Use GET.' }, { Allow: 'GET' });
  const url = new URL(request.url);
  const topic = url.searchParams.get('topic') || '';
  const terms = TOPICS[topic];
  if (!terms) return response(400, { error: 'Choose one of the listed catalogue topics.' });
  const cached = memo.get(topic);
  if (cached && cached.expiresAt > Date.now()) return response(200, cached.payload, { 'Cache-Control': cached.cacheControl, 'X-ODS-Cache': 'HIT' });

  const [ia, ol] = await Promise.allSettled([internetArchive(terms), openLibrary(terms)]);
  const payload = { topic, internetArchive: [], openLibrary: [], notices: [] };
  if (ia.status === 'fulfilled') payload.internetArchive = ia.value;
  else payload.notices.push('Internet Archive metadata is temporarily unavailable.');
  if (ol.status === 'fulfilled') payload.openLibrary = ol.value;
  else payload.notices.push('Open Library metadata is temporarily unavailable.');
  if (ia.status === 'rejected' && ol.status === 'rejected') return response(502, { error: 'Both catalogues are temporarily unavailable.' });
  const partial = ia.status === 'rejected' || ol.status === 'rejected';
  const cacheControl = partial ? PARTIAL_CACHE : HEADERS['Cache-Control'];
  memo.set(topic, { payload, cacheControl, expiresAt: Date.now() + (partial ? 30 : 10 * 60) * 1000 });
  return response(200, payload, { 'Cache-Control': cacheControl, 'X-ODS-Cache': 'MISS' });
}
