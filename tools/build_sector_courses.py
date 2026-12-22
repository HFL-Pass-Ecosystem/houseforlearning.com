#!/usr/bin/env python3
"""Sector courses: the free first module of each of the 70 sector courses, plus the hub page sector-courses.html.
Owner decision, 22 December 2026: the first module is free to read, the rest of the course is paid.
This repository is public, so tools/sector_data/sector_first_modules.json holds only the free module and the lesson TITLES of the
full course. Never add the text of the paid lessons, the checks or their answers here. The full text is in the private course system.
Also keeps marked links up to date: on sector-worlds.html (one per sector), on each sector guide page and on courses-hub.html.
Idempotent.  Run from the repo root:  python3 tools/build_sector_courses.py"""
import html, json, re
import build_full_courses as B
import seo_pass

S = B.S
e = html.escape
BASE = 'https://houseforlearning.com/'
HUB = 'sector-courses.html'
# Set SHOP_OPEN to True when the full courses have a price and are on sale. Until then the button leads to the message form.
SHOP, SHOP_OPEN = 'https://hfl-pass.com/courses/', False
WORLD = json.load(open(S / 'assets/worlds/sectors70.json', encoding='utf-8'))
FAMILIES = WORLD['families']
SECTORS = {s['n']: s for s in WORLD['sectors']}
COURSES = json.load(open(B.R / 'tools/sector_data/sector_first_modules.json', encoding='utf-8'))
WORLDS_PAGE = S / 'sector-worlds.html'


def family_of(n):
    return FAMILIES[(n - 1) // 7]


def stop(t):
    """End a text with exactly one full stop."""
    return t.rstrip('. ') + '.'


def describe(c):
    d = f'Free first module: {c["module"]["title"]}. Read it in full, then see all {len(c["full"]["lessons"])} lessons of the {c["name"]} course.'
    return d if len(d) <= 158 else f'Free first module: {c["module"]["title"]}. Part of our {c["name"]} course.'


def pathways(page):
    """{sector number: [(href, name, 'role -> role -> role')]} from the sector worlds page."""
    out = {}
    for n, art in re.findall(r'<article id="sector-(\d+)">(.*?)</article>', page, re.S):
        rows = re.findall(r'<li><a href="(pathways-atlas\.html[^"]*)">(.*?)</a>: (.*?)\. \d+ courses?', art, re.S)
        out[int(n)] = [(href, html.unescape(name), [html.unescape(r) for r in roles.split(' &rarr; ')]) for href, name, roles in rows]
    return out


def module_html(m):
    # Not a details.mod block: assets/access.js would add a join gate and a final check to it.
    return (f'<p>{e(m["intro"])}</p><h3 class="ws-h3">Key points</h3><ul>' + ''.join(f'<li>{e(p)}</li>' for p in m['points']) + '</ul>'
            f'<h3 class="ws-h3">Worked example</h3><p>{e(m["example"])}</p>'
            f'<h3 class="ws-h3">Try it yourself</h3><p>{e(m["activity"])}</p><p><strong>Standard to meet:</strong> {e(m["standard"])}</p>'
            '<p class="ws-note">People, firms and figures in the example are invented for practice.</p>')


def careers(paths):
    if not paths:
        return '<p>See the <a href="pathways-atlas.html">pathway atlas</a> for careers in this sector.</p>'
    return '<ul>' + ''.join(f'<li><a href="{h}">{e(n)}</a>: {e(", then ".join(r))}.</li>' for h, n, r in paths) + '</ul>'


def offer(c):
    if SHOP_OPEN:
        return f'<p><a class="btn" href="{SHOP}{c["full"]["id"]}">See the full course and its price</a></p>'
    return ('<p>The full course is paid. It is not on sale yet, so no price is shown.</p>'
            '<p><a class="btn" href="contact.html#message-form">Ask us about the full course</a></p>')


def set_head(fn, title, desc, graph):
    """The shared template carries the catalogue's own search tags and a noindex tag: write this page's own."""
    f = S / fn
    h = f.read_text(encoding='utf-8')
    h = re.sub(r'<meta name="robots"[^>]*>\n?', '', h)
    h = re.sub(r'<!-- seo-pass -->.*?<script type="application/ld\+json">.*?</script>\n?', '', h, count=1, flags=re.S)
    for prop, val in (('og:title', title), ('og:description', desc), ('og:url', BASE + fn)):
        h = re.sub(r'(<meta property="%s" content=")[^"]*' % prop, lambda m: m.group(1) + e(val), h, count=1)
    h = re.sub(r'<title>.*?</title>', lambda m: f'<title>{e(title)}</title>', h, count=1, flags=re.S)
    data = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False)
    h = h.replace('</head>', f'<script type="application/ld+json" data-course>{data}</script>\n</head>', 1)
    f.write_text(seo_pass.fix(fn, h), encoding='utf-8')


def page_title(name):
    for t in (f'{name} course | House for Learning', f'{name} course | HFL', f'{name} | HFL'):
        if len(t) <= 70:
            return t
    return name[:63].rsplit(' ', 1)[0] + '… | HFL'


def course_page(c, paths, by_n):
    n, name, w, m, full = c['n'], c['name'], SECTORS[c['n']], c['module'], c['full']
    count, desc = len(full['lessons']), describe(c)
    first = B.sec('', 'fm', 'free first module', m['title'], module_html(m))
    rest = B.sec('alt', 'fc', 'the full course', full['title'],
        f'<p>The full course has {count} lessons and a final project. Every lesson has a worked example and a practice task. It gives a certificate of completion, not a degree or a licence.</p>'
        + '<ol>' + ''.join(f'<li>{e(t)}</li>' for t in full['lessons']) + '</ol>'
        + '<h3 class="ws-h3">The final project</h3><div class="tcs">'
        + f'<div><h4>Task</h4><p>{e(stop(c["task"]))}</p></div><div><h4>Condition</h4><p>{e(stop(c["condition"]))}</p></div><div><h4>Standard</h4><p>{e(stop(c["standard"]))}</p></div></div>'
        + f'<p><strong>Who it is for:</strong> {e(stop(c["who"]))}</p>' + offer(c))
    jobs = B.sec('', 'jb', 'careers and work', 'Where this can take you', careers(paths)
        + '<p>Finished work is proof of skill. Show it on your <a href="workplace.html">Workplace</a> page, or shape it into a small service for the <a href="marketplace.html">Marketplace</a>. A course does not guarantee a job or income.</p>')
    today = B.sec('alt', 'nw', 'the sector today', 'Technology and people',
        f'<div class="tcs"><div><h3>Connected technology</h3><p>{e(w["i4"])}</p></div><div><h3>People first</h3><p>{e(w["i5"])}</p></div>'
        f'<div><h3>Step inside</h3><p><a href="sector-worlds.html#sector-{n}">Visit this sector in 3D</a> or <a href="{guide(c)}">read the free sector guide</a></p></div></div>'
        '<p class="ws-note">General education, version 1, December 2026. It is not a licence and does not replace professional, legal, medical or financial advice. '
        'Rules differ by country, so check yours with a qualified local professional before you act.</p>')
    fam = [k for k in by_n if (k - 1) // 7 == (n - 1) // 7 and k != n]
    more = B.sec('', 'nx', 'next', 'More in ' + family_of(n), '<ul class="cgrid">' + ''.join(
        f'<li class="cc"><a href="{by_n[k]["file"]}"><h3>{e(by_n[k]["name"])}</h3><p>Free first module: {e(by_n[k]["module"]["title"])}</p></a></li>' for k in fam)
        + f'</ul><p><a class="btn" href="{HUB}">All 70 sector courses</a></p>')
    B.page(c['file'], name, desc, name, 'Read the first module free, then see what the full course covers.', first + rest + jobs + today + more,
           B.crumb(('Courses', 'courses-hub.html'), ('Sector courses', HUB), (name, None)), kicker=f'sector course {n} of 70')
    url = BASE + c['file']
    set_head(c['file'], page_title(name), desc, [
        {'@type': 'LearningResource', '@id': url + '#module', 'url': url, 'name': m['title'], 'description': desc, 'inLanguage': 'en',
         'learningResourceType': 'Lesson', 'about': name, 'isAccessibleForFree': True,
         'publisher': {'@type': 'Organization', 'name': 'House for Learning', 'url': BASE}},
        crumbs_ld([('Home', ''), ('Sector courses', HUB), (name, c['file'])])])


def crumbs_ld(items):
    return {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i, 'name': t, 'item': BASE + f} for i, (t, f) in enumerate(items, 1)]}


def hub_page():
    title = '70 sector courses: first module free | House for Learning'
    desc = 'One course for each of 70 sectors, from farming to space. Read the first module of every course free and see what the full course covers.'
    body = ''
    for i, fam in enumerate(FAMILIES):
        rows = [c for c in COURSES if (c['n'] - 1) // 7 == i]
        body += B.sec('alt' if i % 2 else '', f'f{i + 1}', f'sectors {rows[0]["n"]} to {rows[-1]["n"]}', fam, '<ul class="cgrid">' + ''.join(
            f'<li class="cc"><a href="{c["file"]}"><h3>{c["n"]}. {e(c["name"])}</h3><p>Free first module: {e(c["module"]["title"])}</p></a></li>' for c in rows) + '</ul>')
    B.page(HUB, '70 sector courses', desc, 'One course for every sector',
           'Seventy courses in ten families. The first module of each is free to read. The full courses are paid.',
           body, B.crumb(('Courses', 'courses-hub.html'), ('Sector courses', None)), kicker='sector courses')
    set_head(HUB, title, desc, [
        {'@type': 'ItemList', 'name': '70 sector courses', 'numberOfItems': len(COURSES), 'itemListElement': [
            {'@type': 'ListItem', 'position': c['n'], 'url': BASE + c['file'], 'name': c['name']} for c in COURSES]},
        crumbs_ld([('Home', ''), ('Sector courses', HUB)])])


def guide(c):
    """The sector's free guide page, built by build_sector_pages.py."""
    return re.sub(r'^sector-course-', 'sector-', c['file'])


def link_pages(page):
    """One marked link per sector on the sector worlds page and its guide page, and one card on the courses hub."""
    page = re.sub(r'<p class="w70-course">.*?</p>', '', page)
    for c in COURSES:
        a = f'<p class="w70-course"><a href="{c["file"]}">Read the first module of the {e(c["name"])} course free</a></p>'
        page = re.sub(r'(<article id="sector-%d"><h3>.*?</h3>)' % c['n'], lambda m: m.group(1) + a, page, count=1, flags=re.S)
        g = S / guide(c)
        t = re.sub(r'<p class="w70-course">.*?</p>\n', '', g.read_text(encoding='utf-8'))
        head = '<h2>Course and career pathways</h2>\n'
        assert head in t and a in page, c['file']
        g.write_text(t.replace(head, head + a + '\n', 1), encoding='utf-8')
    WORLDS_PAGE.write_text(page, encoding='utf-8')
    hub = S / 'courses-hub.html'
    h = re.sub(r'<li class="cc" data-sector-courses>.*?</li>', '', hub.read_text(encoding='utf-8'), flags=re.S)
    card = f'<li class="cc" data-sector-courses><a href="{HUB}"><h3>70 sector courses</h3><p>One course for every sector, from farming to space. First module free</p></a></li>'
    hub.write_text(h.replace('<ul class="cgrid">', '<ul class="cgrid">' + card, 1), encoding='utf-8')


def main():
    assert [c['n'] for c in COURSES] == sorted(SECTORS), 'the course list and the sector list differ'
    for c in COURSES:
        assert c['name'] == SECTORS[c['n']]['name'], c['n']
        assert set(c) == {'n', 'name', 'file', 'who', 'task', 'condition', 'standard', 'module', 'full'}, 'only the free module may be in this file'
        assert set(c['full']) == {'id', 'title', 'lessons'} and all(isinstance(t, str) for t in c['full']['lessons']), 'lesson titles only'
    page = WORLDS_PAGE.read_text(encoding='utf-8')
    paths = pathways(page)
    by_n = {c['n']: c for c in COURSES}
    for c in COURSES:
        course_page(c, paths.get(c['n'], []), by_n)
    hub_page()
    link_pages(page)
    print(len(COURSES), 'sector courses and', HUB)


if __name__ == '__main__':
    main()
