#!/usr/bin/env python3
"""Full pages for pathway atlas courses.

The pathway atlas (site/assets/pathways/pathways-v2.json) lists every course as an outline:
title, two outcomes, hours and its source record. This step turns each course that has full
text in data/atlas-courses/*.txt into its own page, site/pathway-course-<code>.html, and
records the page address on the course in the atlas data so the atlas and the sector pages
can link to it. The text is our own wording; the source record is shown as recorded.

Line format of the text files (one course per line, '#' lines are notes):
code|page title|extra outcome|four lessons "Title: text" (;;)|practice task|standard|three checks "Question? Answer" (;;)

Safe to run again: pages are rewritten only when their content changes.
"""
import html, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[1]; SITE = ROOT / 'site'; BASE = 'https://houseforlearning.com/'
DATA = SITE / 'assets' / 'pathways' / 'pathways-v2.json'; TEXT = ROOT / 'data' / 'atlas-courses'
E = lambda s: html.escape(str(s), quote=True)
LEVELS = ['Foundation', 'Diploma', 'Advanced', 'Professional']

def fname(code): return 'pathway-course-' + code.lower() + '.html'

def qa(x):
    cut = min(k for k in (x.find('? '), x.find('. ')) if k > 0)
    return x[:cut + 1].strip(), x[cut + 2:].strip()

def load_text():
    out = {}
    for f in sorted(TEXT.glob('*.txt')):
        for ln in f.read_text(encoding='utf-8').splitlines():
            if not ln.strip() or ln.startswith('#'): continue
            # Two optional last fields replace the outline's own two outcomes on the page, for outlines
            # whose outcomes are the same for both courses of a step or point at "the book".
            code, title, third, lessons, task, std, checks, *own = ln.split('|')
            assert len(own) in (0, 2), code
            c = dict(own=[x.strip() for x in own], title=title.strip(), third=third.strip(), task=task.strip(), standard=std.strip(),
                     lessons=[tuple(y.strip() for y in x.split(': ', 1)) for x in lessons.split(';;')],
                     checks=[qa(x.strip()) for x in checks.split(';;')])
            assert len(c['lessons']) == 4 and all(len(l) == 2 for l in c['lessons']) and len(c['checks']) == 3, code
            # Two writers may have covered the same course: the fuller lesson text is used, both files stay.
            size = lambda t: sum(len(b.split()) for _, b in t['lessons'])
            if code not in out or size(c) > size(out[code]): out[code] = c
    return out

def can(o):
    """'Learner can size a cable' -> 'size a cable' for use inside a sentence."""
    return re.sub(r'^Learner can\s+', '', o.strip().rstrip('.'))

def tidy(o):
    """An outcome as a short line under "What you will be able to do": no "Learner can", capital first letter, one full stop."""
    o = can(o)
    return o[0].upper() + o[1:] + '.'

def page(p, c, t, order):
    code = c['code']; f = fname(code); url = BASE + f; title_txt = t['title']
    base = t['own'] or c['outcomes']
    outcomes = [tidy(o) for o in base] + [tidy(t['third'])]
    title = next((x for x in (f'{title_txt}: {c["level"]} course | House for Learning', f'{title_txt}: {c["level"]} course | HFL',
                              f'{title_txt} | HFL') if len(x) <= 70), f'{title_txt} | HFL')
    second = base[1] if len(base) > 1 else t['third']   # some outlines carry one outcome only
    d1 = f'{c["level"]} course in {p["name"].lower()}, {c["hours"]} hours. Learn to {can(base[0])} and {can(second)}.'
    desc = d1 if len(d1) <= 160 else f'{c["level"]} course in {p["name"].lower()}. Learn to {can(base[0])}.'
    if len(desc) > 160: desc = desc[:157].rsplit(' ', 1)[0] + '…'
    i = order.index(code)
    prev = order[i - 1] if i else None; nxt = order[i + 1] if i + 1 < len(order) else None
    src = c['source']
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'Course', 'name': title_txt, 'description': desc, 'url': url, 'inLanguage': 'en',
         'educationalLevel': c['level'], 'timeRequired': f'PT{c["hours"]}H', 'teaches': outcomes, 'about': p['name'],
         'provider': {'@type': 'Organization', 'name': 'House for Learning', 'url': BASE},
         'syllabusSections': [{'@type': 'Syllabus', 'name': h, 'description': x} for h, x in t['lessons']]},
        {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': BASE},
            {'@type': 'ListItem', 'position': 2, 'name': 'Career pathways', 'item': BASE + 'pathways-atlas.html'},
            {'@type': 'ListItem', 'position': 3, 'name': p['name'], 'item': BASE + 'pathways-atlas.html?sector=' + p['sector_code']},
            {'@type': 'ListItem', 'position': 4, 'name': title_txt, 'item': url}]},
        {'@type': 'FAQPage', 'mainEntity': [
            {'@type': 'Question', 'name': a, 'acceptedAnswer': {'@type': 'Answer', 'text': b}} for a, b in t['checks']]}]}
    lad = ' &rarr; '.join(E(x) for x in p['ladder'])
    nav = ''
    if prev: nav += f'<li><a href="{fname(prev[0])}">Previous course: {E(prev[1])}</a></li>'
    if nxt: nav += f'<li><a href="{fname(nxt[0])}">Next course: {E(nxt[1])}</a></li>'
    main = [
        f'<nav class="sw-crumb" aria-label="You are here"><a href="index.html">Home</a> &rsaquo; <a href="pathways-atlas.html">Career pathways</a> &rsaquo; '
        f'<a href="pathways-atlas.html?sector={p["sector_code"]}">{E(p["name"])}</a> &rsaquo; <span>{E(title_txt)}</span></nav>',
        f'<p class="sw-kicker">{E(p["sector"])} &middot; {E(p["name"])} &middot; {c["level"]} course</p><h1>{E(title_txt)}</h1>'
        f'<p class="sw-lead">A {c["level"].lower()} course of {c["hours"]} learning hours on the pathway to {E(p["ladder"][-1].lower())}. '
        f'It has four lessons, one practice task and three questions to check yourself.</p>',
        '<nav class="sw-toc" aria-label="On this page"><a href="#outcomes">What you will be able to do</a><a href="#lessons">Lessons</a>'
        '<a href="#task">Practice task</a><a href="#standard">Standard</a><a href="#check">Check yourself</a><a href="#next">Where next</a></nav>',
        '<h2 id="outcomes">What you will be able to do</h2><ul>' + ''.join(f'<li>{E(o)}</li>' for o in outcomes) + '</ul>',
        '<h2 id="lessons">Lessons</h2><ol class="sw-chain">' + ''.join(f'<li><b>{E(h)}.</b> {E(x)}</li>' for h, x in t['lessons']) + '</ol>',
        f'<h2 id="task">Practice task</h2><p class="sw-task">{E(t["task"])}</p>',
        f'<h2 id="standard">The standard to reach</h2><p>{E(t["standard"])}</p>',
        '<h2 id="check">Check yourself</h2><p>Answer each question in your own words, then open it to compare.</p>'
        + ''.join(f'<details class="sw-q"><summary>{E(a)}</summary><p>{E(b)}</p></details>' for a, b in t['checks']),
        f'<h2 id="next">Where this course sits</h2><p>Pathway: {E(p["name"])}. Career ladder: {lad}. The pathway has {p["course_count"]} courses and {p["hours"]} learning hours.</p>'
        f'<ul class="sw-rel">{nav}<li><a href="pathways-atlas.html?sector={p["sector_code"]}">All pathways in {E(p["sector"].lower())}</a></li>'
        '<li><a href="sector-worlds.html">All 70 sector worlds</a></li></ul>',
        f'<p><small>Source record for this course: {E(src["title"])}' + (f' ({src["year"]})' if src.get('year') else '') + f'. {E(src["rights"])}. The lessons on this page are written in our own words.</small></p>',
        '<p class="sw-cta"><a class="sw-btn" href="join.html">Join</a> <a class="sw-btn ghost" href="catalogue.html">All courses</a> <a class="sw-btn ghost" href="contact.html">Talk to us</a></p>',
    ]
    return f, f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="messages-api" content="/api/messages">
<meta name="contact-url" content="contact.html">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="House for Learning">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="en_GB">
<link rel="icon" href="assets/brand/favicon.ico" sizes="any">
<meta name="assist-bottom" content="20">
<link rel="stylesheet" href="assets/welcome.css">
<link rel="stylesheet" href="assets/hearyou/hearyou.css"><link rel="stylesheet" href="assets/hearyou/theme.css">
<script src="assets/hearyou/settings.js" defer></script>
<script src="assets/hearyou/hearyou.js" defer></script>
<script src="assets/site.js" defer></script>
<script src="assets/assist.js" defer></script>
<link rel="stylesheet" href="assets/worlds/sector-page.css">
<!-- course-data -->
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False).replace('</', '<' + chr(92) + '/')}</script>
</head>
<body class="learn">
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="logo" href="index.html" aria-label="House for Learning, home"><img src="assets/brand/hfl-sbs-300w.png" alt="" width="56" height="44"><span><b>House for Learning</b><small>One skill at a time, at your pace</small></span></a>
  <a class="signin" href="membership.html">Members<b>Join</b></a>
</header>
<nav class="bar" aria-label="Main">
  <a href="index.html">Home</a><a href="catalogue.html">Courses</a><a href="career-pathways.html">Career pathways</a><a href="how-learning-works.html">How it works</a><a href="contact.html">Contact</a>
</nav>
<main id="main" class="sw">
{chr(10).join(main)}
</main>
<footer>Ajan: timeless learning, rising together. <a href="index.html">See the full site</a></footer>
</body>
</html>
'''

def main():
    text = load_text()
    raw = DATA.read_text(encoding='utf-8'); d = json.loads(raw)
    known = {c['code'] for p in d['pathways'] for c in p['courses']}
    missing = sorted(set(text) - known)
    assert not missing, f'text for courses the atlas does not list: {missing}'
    wrote = 0
    for p in d['pathways']:
        order = [(c['code'], text[c['code']]['title']) for lv in LEVELS for c in p['courses'] if c['level'] == lv and c['code'] in text]
        codes = [o[0] for o in order]
        for c in p['courses']:
            if c['code'] not in text:
                c.pop('page', None); continue
            c['page'] = fname(c['code'])
            f, h = page(p, c, text[c['code']], _Order(order, codes))
            out = SITE / f
            if not out.exists() or out.read_text(encoding='utf-8') != h:
                out.write_text(h, encoding='utf-8'); wrote += 1
    new = json.dumps(d, ensure_ascii=False, separators=(',', ':')) if '\n' not in raw.strip() else json.dumps(d, ensure_ascii=False, indent=1)
    if json.loads(raw) != d: DATA.write_text(new + ('\n' if raw.endswith('\n') else ''), encoding='utf-8')
    print(f'build_atlas_courses: {len(text)} full courses, {wrote} pages written')

class _Order(list):
    """List of (code, title) that can be searched by code."""
    def __init__(self, pairs, codes): super().__init__(pairs); self._codes = codes
    def index(self, code): return self._codes.index(code)

if __name__ == '__main__':
    main()
