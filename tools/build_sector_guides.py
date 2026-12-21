#!/usr/bin/env python3
"""Build the public sector guides: site/sector-guides.html and one site/guide-<sector>.html for each sector in
data/sector-guides/sectors.json. Each guide has one full free lesson, what the course covers, careers, services and
workplace jobs, and common questions, with its own search title, description and page data.
The data file is written by ahfl-systems/tools/build_sector_courses.py in the workspace repository: edit the words there.
Run from the repo root: python3 tools/build_sector_guides.py   (only the guides and the sitemap change)"""
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_org_pages import SITE, read, hero, split, rows, grid, bullets, cta, btn

BASE = 'https://houseforlearning.com/'
E = html.escape
KINDS = {'service': 'Service', 'product': 'Product', 'project': 'Project'}


def page(name, title, desc, crumbs, main, data):
    """Head, menu and footer come from an existing sector page; the words, address and search tags are this page's own."""
    s = read('sector-water.html')
    s = re.sub(r'<meta name="robots"[^>]*>\n?', '', s)
    s = s.replace('sector-water.html', name)
    s = re.sub(r'<title>.*?</title>', lambda m: '<title>%s</title>' % E(title), s, count=1, flags=re.S)
    for tag, val in (('property="og:title"', title), ('name="twitter:title"', title), ('name="description"', desc),
                     ('property="og:description"', desc), ('name="twitter:description"', desc)):
        s = re.sub(r'(<meta %s content=")[^"]*' % re.escape(tag), lambda m: m.group(1) + E(val), s)
    s = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', s, flags=re.S)
    block = json.dumps({'@context': 'https://schema.org', '@graph': data}, ensure_ascii=False).replace('</', '<\\/')
    s = s.replace('</head>', '<script type="application/ld+json">%s</script>\n</head>' % block, 1)
    trail = '<li><a href="index.html">Home</a></li>' + ''.join('<li><a href="%s">%s</a></li>' % (h, E(t)) for h, t in crumbs[:-1])
    s = re.sub(r'<ol class="crumbs">.*?</ol>', lambda m: '<ol class="crumbs">%s<li aria-current="page">%s</li></ol>' % (trail, E(crumbs[-1][1])), s, count=1, flags=re.S)
    s = re.sub(r'<main.*?</main>', lambda m: '<main id="main" tabindex="-1">%s</main>' % main, s, flags=re.S)
    with open(SITE + name, 'w', encoding='utf-8') as f:
        f.write(s)


def crumb_data(crumbs):
    items = [('index.html', 'Home')] + crumbs
    return {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i, 'name': t, 'item': BASE + ('' if h == 'index.html' else h)} for i, (h, t) in enumerate(items, 1)]}


def lesson(l):
    out = '<p>%s</p>' % E(l['outcome'])
    out += ''.join('<h3>%s</h3><p>%s</p>' % (E(t), E(x)) for t, x in l['ideas'])
    out += '<h3>Worked example</h3><p>%s</p><h3>Practice task</h3><p>%s</p><h3>Check yourself</h3>' % (E(l['example']), E(l['task']))
    for q in l['quiz']:
        out += '<p><strong>%s</strong></p>%s' % (E(q['q']), bullets([E(o) for o in q['options']]))
        out += '<details><summary>Show the answer</summary><p><strong>%s</strong> %s</p></details>' % (E(q['options'][q['answer']].rstrip('.') + '.'), E(q['why']))
    return out


def name_of(s):
    return 'guide-%s.html' % s['code']


def guide(s, family):
    n, crumbs = name_of(s), [('sector-guides.html', 'Sector guides'), (name_of(s), s['sector'])]
    m = hero(E(s['group'].lower()), E(s['title']), E(s['summary']), btn('join.html', 'Join to learn') + btn('#free-lesson', 'Read a full lesson', True))
    m += split('the course', '%d lessons' % len(s['lessons']), rows([(E(l['title']), E(l['outcome'])) for l in s['lessons']]))
    m += split('free lesson', E(s['lessons'][0]['title']), lesson(s['lessons'][0]), alt=True, sid='free-lesson')
    m += split('careers', 'Roles, and how to show you are ready', grid([(E(c['role']), '%s. <strong>Show:</strong> %s.' % (E(c['does'].rstrip('.')), E(c['proof'][0].lower() + c['proof'][1:].rstrip('.')))) for c in s['careers']]), full=True)
    m += split('marketplace', 'Work people pay for', grid([(E(x['name']), '<strong>%s.</strong> %s.' % (KINDS[x['kind']], E(x['gets'].rstrip('.')))) for x in s['market']])
               + '<p class="o-note">Need one of these, or want to offer one? <a href="contact.html#message-form">Write to us</a>. Scope and price are always agreed in writing first.</p>', alt=True, full=True)
    m += split('workplace', 'Regular jobs a team can start this week', rows([(E(w['job']), E(w['result'].rstrip('.')) + '.') for w in s['work']]))
    m += split('questions', 'Common questions', ''.join('<h3>%s</h3><p>%s</p>' % (E(f['q']), E(f['a'])) for f in s['faq']), alt=True)
    others = [x for x in family if x['code'] != s['code']]
    if others:
        m += split('next', 'More guides in this group', bullets(['<a href="%s">%s</a>' % (name_of(x), E(x['sector'])) for x in others]))
    m += cta('start', 'Learn it, then use it', 'Join as a learner, or tell us what your team needs.', btn('join.html', 'Join') + btn('contact.html', 'Contact', True))
    url = BASE + n
    data = [crumb_data(crumbs),
            {'@type': 'Course', 'name': s['title'], 'description': s['seo_description'], 'url': url, 'inLanguage': 'en',
             'provider': {'@type': 'Organization', 'name': 'House for Learning', 'url': BASE},
             'teaches': [l['outcome'] for l in s['lessons']]},
            {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': f['q'], 'acceptedAnswer': {'@type': 'Answer', 'text': f['a']}} for f in s['faq']]}]
    page(n, s['seo_title'], s['seo_description'], crumbs, m, data)


def main():
    ss = json.load(open('data/sector-guides/sectors.json', encoding='utf-8'))['sectors']
    groups = {}
    for s in ss:
        groups.setdefault(s['group'], []).append(s)
    for s in ss:
        guide(s, groups[s['group']])
    crumbs = [('sector-guides.html', 'Sector guides')]
    m = hero('sector guides', 'Learn how a sector really works', 'Each guide has a full free lesson with a worked example, the roles you can grow into, the work people pay for and answers to common questions.',
             btn('join.html', 'Join') + btn('sector-worlds.html', 'See all 70 sector worlds', True))
    for i, (g, xs) in enumerate(groups.items()):
        m += split('guides', E(g), grid([(E(x['sector']), E(x['summary']), name_of(x)) for x in xs]), alt=bool(i % 2), full=True)
    page('sector-guides.html', 'Sector guides: free lessons, careers and work | House for Learning',
         'Free lessons with worked examples, career roles, paid work ideas and answers to common questions, sector by sector, from House for Learning.', crumbs, m,
         [crumb_data(crumbs), {'@type': 'ItemList', 'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': x['sector'], 'url': BASE + name_of(x)} for i, x in enumerate(ss, 1)]}])
    print(len(ss), 'guides')


if __name__ == '__main__':
    main()
