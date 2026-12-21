#!/usr/bin/env python3
"""Open the finished course pages to search engines.

The course builders write every course page as a hidden draft (a noindex tag, a "Draft" heading and a note ending "Not live").
This step runs after them. For each page listed in data/open-to-search.json it
  - removes the noindex tag, so build_sitemap lists the page,
  - replaces the "Draft" heading and the draft words in the note (the rest of the note stays),
  - adds course data for search engines (schema.org Course) from the page's own title and description.
Pages not listed are left exactly as they are. Deterministic: a second run changes nothing.
Run from anywhere:  python3 tools/open_to_search.py"""
import json, re, html, fnmatch, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]; SITE = ROOT / 'site'; BASE = 'https://houseforlearning.com/'
MARK = '<!-- course-data -->'
NOTE = [  # draft wording in the note under the heading -> wording for an open course
    (r'^Draft flagship-depth course\.', 'Flagship-depth course.'),
    (r'^Draft flagship course\.', 'Flagship course.'),
    (r'^Draft flagship\.', 'Flagship course.'),
    (r'^Draft course\.', 'Full course.'),
    (r' Not live\.', ' Free to read.'),
]

def note(m):
    t = m.group(2)
    for a, b in NOTE: t = re.sub(a, b, t)
    return m.group(1) + t + m.group(3)

def fix(rel, h):
    if not re.search(r'<meta name="robots" content="noindex[^"]*">', h): return h
    h = re.sub(r'<meta name="robots" content="noindex[^"]*">\n?', '', h, count=1)
    h = re.sub(r'(<h\d id="nx">)Draft(</h\d>)', r'\1About this course\2', h)
    h = re.sub(r'(<p class="ws-note">)(Draft [^<]*)(</p>)', note, h)
    if MARK not in h and '</head>' in h:
        title = html.unescape((re.search(r'<h1[^>]*>(.*?)</h1>', h, re.S) or [None, ''])[1])
        title = re.sub(r'<[^>]+>', '', title).strip() or html.unescape(re.search(r'<title>([^<|]*)', h).group(1)).strip()
        desc = html.unescape((re.search(r'<meta name="description" content="([^"]*)"', h) or [None, ''])[1])
        data = {'@context': 'https://schema.org', '@type': 'Course', 'name': title, 'description': desc, 'url': BASE + rel,
                'inLanguage': 'en', 'isAccessibleForFree': True,
                'provider': {'@type': 'Organization', 'name': 'House for Learning', 'url': BASE}}
        h = h.replace('</head>', MARK + '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + '</script>\n</head>', 1)
    return h

def main():
    cfg = json.loads((ROOT / 'data/open-to-search.json').read_text(encoding='utf-8'))
    n = 0
    for f in sorted(SITE.glob('*.html')):
        rel = f.name
        if not any(fnmatch.fnmatch(rel, p) for p in cfg['open']) or any(fnmatch.fnmatch(rel, p) for p in cfg['keep_hidden']): continue
        old = f.read_text(encoding='utf-8'); new = fix(rel, old)
        if new != old: f.write_text(new, encoding='utf-8')
        if 'noindex' not in re.findall(r'<meta name="robots"[^>]*>', new).__str__(): n += 1
    print(n, 'course pages open to search')
if __name__ == '__main__': main()
