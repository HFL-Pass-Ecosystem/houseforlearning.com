#!/usr/bin/env python3
"""Publish step for the finished adult course pages (owner instruction, 21 Dec 2026: publish the courses for use and for search).
Run after the page builders and before build_sitemap:  python3 tools/publish_courses.py
Idempotent and deterministic (a second run changes nothing). For every page in the families below it:
1. takes out <meta name="robots" content="noindex"> so search engines may list the page;
2. takes out the draft markers the builders write ("Draft ...", "Not live.", "(draft)", "Planned course list ..."),
   and keeps every safety and advice line (local rules, adviser, estimates) as it is;
3. ends a meta description that was cut in the middle of a word at a whole word;
4. adds Course and BreadcrumbList structured data built only from the page's own title, description, level and hours.
   No price is written, because no approved price map exists for these courses.
Left hidden on purpose (owner decision needed): school pages (teacher review), Executive Programme and Executive MBA
(credit wording check), CPD (subject expert review), and member-only or test screens."""
import html, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[1]; SITE = ROOT / 'site'; BASE = 'https://houseforlearning.com/'
FAMILIES = ('learn-flagship-', 'learn-gl-', 'learn-loc-', 'learn-deep-', 'learn-ca-', 'learn-eu-', 'learn-brazil-',
            'learn-ent-', 'course-gl-', 'course-eu-')
MARK = '<!-- course-data -->'
BLOCK = re.compile(r'<!-- course-data -->\n<script type="application/ld\+json">[^\n]*</script>\n')
NOINDEX = re.compile(r'<meta name="robots" content="noindex">\n?')
HUB = ('courses-hub.html', 'Courses')

# whole sentences that only say the page is a draft; the rest of the note stays
DROP = [r'Draft flagship location edition\.', r'Draft flagship-depth course\.', r'Draft flagship course\.', r'Draft flagship\.',
        r'Draft course\.', r'Not live\.', r'Nothing is live\.', r'Planned course list\.',
        r'Chapters, wording and lengths may change before opening\.', r'Pricing, levels and wording may change before opening\.']
SWAPS = [('Draft; not legal, tax, medical or financial advice.', 'Not legal, tax, medical or financial advice.'),
         ('<strong>To pass (draft):</strong>', '<strong>To pass:</strong>'),
         ('(DRAFT, not legal advice)', '(not legal advice)')]
RES = [(re.compile(r'(Pass mark (?:is )?\d+%) \(draft\)'), r'\1'),
       (re.compile(r'<summary>Check questions \(draft set, (\d+)\)</summary>'), r'<summary>Check questions (\1)</summary>'),
       (re.compile(r'<summary>Check questions \(draft, (\d+)\)</summary>'), r'<summary>Check questions (\1)</summary>'),
       (re.compile(r'(<h[1-6] id="nx">)Draft(</h[1-6]>)'), r'\1Next step\2')]

def text(raw): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', raw))).strip()

def clean_note(m):
    body = m.group(2)
    for d in DROP: body = re.sub(d + r'\s*', '', body)
    body = body.strip()
    return (m.group(1) + body + m.group(3)) if body else ''

def whole_word(d):
    """A description the builder cut at 160 characters in the middle of a word ends at a whole word instead."""
    raw = html.unescape(d)
    if len(raw) < 150 or raw.rstrip()[-1:] in '.!?…)': return d
    cut = raw.rstrip().rsplit(' ', 1)[0].rstrip(' ,:;-(&')
    return html.escape(cut + '…', quote=True)

def course_data(name, h):
    title = re.search(r'<h1[^>]*>(.*?)</h1>', h, re.S)
    desc = re.search(r'<meta name="description" content="([^"]*)"', h)
    if not title or not desc: return ''
    url = BASE + name
    c = {'@type': 'Course', '@id': url + '#course', 'name': text(title.group(1)), 'description': html.unescape(desc.group(1)),
         'url': url, 'inLanguage': 'en',
         'provider': {'@type': 'EducationalOrganization', 'name': 'House for Learning', 'url': BASE}}
    lv = re.search(r'<span class="pill lv">(.*?)</span>', h, re.S)
    if lv: c['educationalLevel'] = text(lv.group(1))
    hrs = re.search(r'<span class="pill">(\d+) h\b', h)
    if hrs:
        c['timeRequired'] = 'PT%sH' % hrs.group(1)
        c['hasCourseInstance'] = {'@type': 'CourseInstance', 'courseMode': 'Online', 'courseWorkload': 'PT%sH' % hrs.group(1)}
    crumbs = [('Home', BASE)]
    if (SITE / HUB[0]).exists(): crumbs.append((HUB[1], BASE + HUB[0]))
    crumbs.append((c['name'], url))
    b = {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': u} for i, (n, u) in enumerate(crumbs)]}
    return MARK + '\n<script type="application/ld+json">' + json.dumps(
        {'@context': 'https://schema.org', '@graph': [c, b]}, ensure_ascii=False).replace('</', '<\\/') + '</script>\n'

def publish(f):
    h = f.read_text(encoding='utf-8'); o = h
    if 'http-equiv="refresh"' in h: return False
    h = NOINDEX.sub('', h)
    h = re.sub(r'(<p class="ws-note">)(.*?)(</p>)', clean_note, h, flags=re.S)
    for a, b in SWAPS: h = h.replace(a, b)
    for r, b in RES: h = r.sub(b, h)
    h = re.sub(r'(<meta (?:name="description"|property="og:description") content=")([^"]*)(")',
               lambda m: m.group(1) + whole_word(m.group(2)) + m.group(3), h)
    block = course_data(f.name, h)
    if block and block not in h and '</head>' in h:     # leave a block that is already right where it is
        h = BLOCK.sub('', h).replace('</head>', block + '</head>', 1)
    if h != o: f.write_text(h, encoding='utf-8')
    return h != o

def main():
    pages = [f for f in sorted(SITE.glob('*.html')) if f.name.startswith(FAMILIES)]
    n = sum(publish(f) for f in pages)
    print(f'{len(pages)} course pages checked, {n} changed')

if __name__ == '__main__':
    main()
