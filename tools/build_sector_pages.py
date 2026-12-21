#!/usr/bin/env python3
"""Build one full guide page for each of the 70 sector worlds: site/sector-<name>.html.

Sources, all in this repo:
  site/assets/worlds/sectors70.json   name, family, welcome text, scene, Industry 4.0 and 5.0 lines
  data/sector-worlds/library.json     free reading on the Internet Archive, with the reason each item is free to read
  data/sector-worlds/family-NN.json   the depth text for each sector: the work, tasks, tools, standards, first jobs, questions
  data/sector-worlds/brief.json       the In brief block (answer, three points, example, next step), more questions, and the
                                      plain note shown on health, finance, law and safety-critical sectors
  site/sector-worlds.html             the course and career pathway links already shown for each sector
Each page has its own address, title, description, breadcrumb and question data for search engines, and links to its
family, its neighbours, the pathways atlas and the 3D world. The overview page gets one link per sector to its guide.
Deterministic: a second run changes nothing. Run from anywhere:  python3 tools/build_sector_pages.py"""
import json, re, html, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]; SITE = ROOT / 'site'; BASE = 'https://houseforlearning.com/'
E_ = lambda s: html.escape(s, quote=True)

def slug(name):
    return 'sector-' + re.sub(r'[^a-z0-9]+', '-', name.lower().replace('&', 'and')).strip('-') + '.html'

def load():
    base = json.loads((SITE / 'assets/worlds/sectors70.json').read_text(encoding='utf-8'))
    deep = {}
    for f in sorted((ROOT / 'data/sector-worlds').glob('family-*.json')):
        for s in json.loads(f.read_text(encoding='utf-8')): deep[s['n']] = s
    lib = json.loads((ROOT / 'data/sector-worlds/library.json').read_text(encoding='utf-8'))['sectors']
    brief = json.loads((ROOT / 'data/sector-worlds/brief.json').read_text(encoding='utf-8'))['sectors']
    over = (SITE / 'sector-worlds.html').read_text(encoding='utf-8')
    paths = {int(n): ul for n, ul in re.findall(r'<article id="sector-(\d+)">.*?<div class="w70-path"><h4>[^<]*</h4>(<ul>.*?</ul>)</div>', over, re.S)}
    out = []
    for s in base['sectors']:
        n = s['n']
        if n not in deep: raise SystemExit(f'No depth text for sector {n}')
        if str(n) not in brief: raise SystemExit(f'No In brief text for sector {n}')
        b = brief[str(n)]
        out.append({**s, **deep[n], 'faq': [*deep[n]['faq'], *b['faq']], 'brief': b, 'family': base['families'][(n - 1) // 7], 'fam_n': (n - 1) // 7 + 1,
                    'file': slug(s['name']), 'paths': paths.get(n, ''), 'library': lib.get(str(n), [])})
    if len(out) != 70 or len({s['file'] for s in out}) != 70: raise SystemExit('Expected 70 sectors with 70 different addresses')
    return out, over

def title(name):
    for t in (f'{name}: jobs, skills and courses | House for Learning', f'{name}: jobs and skills | House for Learning', f'{name} | House for Learning'):
        if len(t) <= 70: return t
    return name[:70]

def describe(s):
    """A search description of its own for each sector: the name, what the field is about, then what the page covers."""
    for tail in (' Daily tasks, tools, standards, first jobs and courses.', ' Tasks, tools, standards, first jobs and courses.', ''):
        d = f"{s['name']}: {s['brief']['hook']}.{tail}"
        if len(d) <= 160: return d
    d = f"{s['name']}: what the work is, daily tasks, tools, standards, first jobs and the courses that lead in."
    return d if len(d) <= 160 else f"{s['name']}: the work, daily tasks, tools, standards, first jobs and courses."

def brief_block(s):
    """The In brief block: answer first, three points, an example, the next step, a one-line recap, and the plain note where one applies."""
    b = s['brief']
    note = f'<p class="sec-note">{E_(b["note"])}</p>\n' if b.get('note') else ''
    return ('<section class="sec-brief" aria-labelledby="brief-h">\n<h2 id="brief-h">In brief</h2>\n'
            f'<p>{E_(b["answer"])}</p>\n{ul(b["points"])}\n<p><b>Example:</b> {E_(b["example"])}</p>\n'
            f'<p><b>Next step:</b> <a href="#sector-pathways">Follow the course and career pathways</a> for {E_(b["focus"])}.</p>\n'
            f'<p>In short, this field is about {E_(b["hook"])}.</p>\n{note}</section>\n')

def library(s):
    if not s['library']: return ''
    rows = ''.join(f'<li><a href="{E_(b["url"])}" rel="noopener">{E_(b["title"])}</a>' + (f', {E_(b["author"])}' if b['author'] else '') +
                   f', {b["year"]}. Internet Archive. {E_(b["basis"])}.</li>' for b in s['library'])
    return ('<h2>Free reading from the public library</h2>\n<p>Older books and public reports show how this field was built. Read them for background, '
            'and check current practice before you rely on a method or a figure.</p>\n<ul>' + rows + '</ul>\n')

def ul(items): return '<ul>' + ''.join(f'<li>{E_(i)}</li>' for i in items) + '</ul>'

def page(s, all_):
    n, name, url = s['n'], s['name'], BASE + s['file']
    fam = [x for x in all_ if x['fam_n'] == s['fam_n'] and x['n'] != n]
    prev, nxt = all_[(n - 2) % 70], all_[n % 70]
    crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'House for Learning', 'item': BASE},
        {'@type': 'ListItem', 'position': 2, 'name': '70 sector worlds', 'item': BASE + 'sector-worlds.html'},
        {'@type': 'ListItem', 'position': 3, 'name': name, 'item': url}]}
    faq = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in s['faq']]}
    ld = lambda d: '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False).replace('</', '<\\/') + '</script>'
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="messages-api" content="/api/messages">
<meta name="contact-url" content="contact.html">
<title>{E_(title(name))}</title>
<meta name="description" content="{E_(describe(s))}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article">
<meta property="og:title" content="{E_(title(name))}">
<meta property="og:description" content="{E_(describe(s))}">
<meta property="og:url" content="{url}">
<link rel="icon" href="assets/brand/favicon.ico" sizes="any">
<meta name="assist-bottom" content="20">
<link rel="stylesheet" href="assets/welcome.css">
<link rel="stylesheet" href="assets/hearyou/hearyou.css"><link rel="stylesheet" href="assets/hearyou/theme.css">
<script src="assets/hearyou/settings.js" defer></script>
<script src="assets/hearyou/hearyou.js" defer></script>
<script src="assets/site.js" defer></script>
<script src="assets/assist.js" defer></script>
<link rel="stylesheet" href="assets/worlds/worlds.css">
<link rel="stylesheet" href="assets/worlds/sector.css">
{ld(crumbs)}
{ld(faq)}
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
<main id="main" class="sec70">
<nav class="sec-crumb" aria-label="You are here"><a href="index.html">Home</a> / <a href="sector-worlds.html">70 sector worlds</a> / <a href="sector-worlds.html#sector-{n}">{E_(s['family'])}</a></nav>
<p class="sec-k">Sector {n} of 70 &middot; {E_(s['family'])}</p>
<h1>{E_(name)}</h1>
<p class="sec-lead">{E_(s['say'])}</p>
{brief_block(s)}<h2>What the work is</h2>
<p>{E_(s['work'])}</p>
<h2>What people do day to day</h2>
{ul(s['tasks'])}
<h2>Tools and methods you will meet</h2>
{ul(s['tools'])}
<h2>Standards and good practice</h2>
{ul(s['standards'])}
<h2>First jobs in this sector</h2>
{ul(s['first_jobs'])}
<h2 id="sector-pathways">Course and career pathways</h2>
<div class="w70-path">{s['paths'] or '<p>See the <a href="pathways-atlas.html">pathways atlas</a> for the routes into this sector.</p>'}</div>
<p><a href="pathways-atlas.html">See every pathway in the atlas</a> or <a href="catalogue.html">browse the course catalogue</a>.</p>
<p>New to working life? Start with the <a href="foundation.html">Foundation course</a>: seven short lessons for any sector, and lesson 1 is free to read.</p>
<h2>Industry 4.0 and Industry 5.0 here</h2>
<p><b>Industry 4.0:</b> {E_(s['i4'])}</p>
<p><b>Industry 5.0:</b> {E_(s['i5'])}</p>
<p><b>In the 3D world:</b> {E_(s['scene'])} <a href="sector-worlds.html#sector-{n}">Step inside from the sector worlds page</a>.</p>
{library(s)}<h2>Questions people ask</h2>
{''.join(f'<h3>{E_(q)}</h3><p>{E_(a)}</p>' for q, a in s['faq'])}
<h2>More in {E_(s['family'])}</h2>
<ul class="sec-fam">{''.join(f'<li><a href="{x["file"]}">{E_(x["name"])}</a></li>' for x in fam)}</ul>
<p class="sec-nav"><a href="{prev['file']}" rel="prev">Sector {prev['n']}: {E_(prev['name'])}</a><a href="{nxt['file']}" rel="next">Sector {nxt['n']}: {E_(nxt['name'])}</a></p>
</main>
<footer>Ajan: timeless learning, rising together. <a href="index.html">See the full site</a></footer>
</body>
</html>
'''

CSS = '''/* Sector guide pages: one page for each of the 70 sector worlds */
.sec70{max-width:860px;margin:0 auto;padding:24px 16px 120px;line-height:1.6}
.sec70 h1{margin:4px 0 12px}.sec70 h2{margin:28px 0 8px}.sec70 h3{margin:16px 0 4px;font-size:1.05rem}
.sec-crumb,.sec-k{font-size:.95rem;color:#4a5b6e;margin:0 0 6px}
.sec-lead{font-size:1.1rem}
.sec-brief{background:#f6f8fa;border:1px solid #d7dee6;border-radius:12px;padding:4px 18px 8px;margin:18px 0 8px}
.sec-brief h2{margin:12px 0 8px}
.sec-note{font-size:.95rem;color:#4a5b6e}
.sec70 li{margin:0 0 6px}
.sec-fam{columns:2;column-gap:32px;padding-left:18px}
.sec-nav{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:28px;border-top:1px solid #d7dee6;padding-top:14px}
@media (max-width:600px){.sec-fam{columns:1}}
'''

def write(f, text):
    if not f.exists() or f.read_text(encoding='utf-8') != text: f.write_text(text, encoding='utf-8')

def main():
    sectors, over = load()
    for s in sectors: write(SITE / s['file'], page(s, sectors))
    write(SITE / 'assets/worlds/sector.css', CSS)
    over = re.sub(r'<p class="w70-more">.*?</p>', '', over)
    for s in sectors:
        over = over.replace(f'<button type="button" data-world="{s["n"]}">',
                            f'<p class="w70-more"><a href="{s["file"]}">Full guide: the work, tools, standards and first jobs</a></p><button type="button" data-world="{s["n"]}">', 1)
    write(SITE / 'sector-worlds.html', over)
    print(len(sectors), 'sector guide pages')
if __name__ == '__main__': main()
