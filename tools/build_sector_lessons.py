#!/usr/bin/env python3
"""Build the free sector lessons: site/sector-lessons.html and one site/lesson-<sector>.html for each sector in
data/sector-lessons/sectors.json. A page opens with one full lesson on one practical skill, then shows what the sector
course goes on to, roles, paid work, workplace jobs and questions. The sector guides (sector-<name>.html, built by
build_sector_pages.py) say what a sector is; these pages teach one thing in it, so the two answer different searches.
SAME_AS names the guide for sectors that carry a different name in the two lists.
The data file is written by ahfl-systems/tools/build_sector_courses.py in the workspace repository: edit the words there.
Run from the repo root: python3 tools/build_sector_lessons.py   (then tools/build_sitemap.py)"""
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_org_pages import SITE, read, hero, split, rows, grid, bullets, cta, btn

BASE = 'https://houseforlearning.com/'
E = html.escape
DATA = 'data/sector-lessons/sectors.json'  # public repository: lesson 1 in full, the paid lessons by title and outcome only
SAME_AS = {
    'Accountants': 'Accounting and Financial Reporting', 'Agriculture technology': 'Agriculture and Precision Farming',
    'Arts': 'Arts, Design and Creative Production', 'Climate action': 'Climate Adaptation and Sustainability Management',
    'Digital customer experience and data': 'Data Science and Analytics', 'Doctors': 'Medicine and Clinical Healthcare',
    'Education technology': 'Educational Technology and Learning Design', 'Emerging technology': 'Advanced Computing and Emerging Technologies',
    'Energy technology': 'Renewable Energy', 'Financial technology': 'Banking and Financial Services',
    'Nature': 'Forestry and Biodiversity Management', 'Nurses and medical staff': 'Nursing and Allied Healthcare',
    'Oil and natural gas': 'Conventional Energy and Power Generation', 'Retail trade': 'Retail and Electronic Commerce',
    'Small and growing businesses': 'Business Management and Entrepreneurship', 'Smart cities and townships': 'Smart Cities and Urban Infrastructure',
    'Social sciences': 'Social Development and Community Services', 'Sport and fitness': 'Sports, Recreation and Event Management',
    'Teachers': 'Education and Professional Training', 'Water': 'Water Supply and Wastewater Management'}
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
    return 'lesson-%s.html' % s['code']


def guide_of(s):
    """The sector guide page for this sector, or None when the guides do not cover it."""
    f = 'sector-' + re.sub(r'[^a-z0-9]+', '-', SAME_AS.get(s['sector'], s['sector']).lower().replace('&', 'and')).strip('-') + '.html'
    return f if os.path.exists(SITE + f) else None


def search_title(s):
    first = s['lessons'][0]['title']
    for t in ('%s: free lesson, %s' % (first, s['sector']), '%s: a free lesson | House for Learning' % first, '%s: a free lesson' % first):
        if len(t) <= 70:
            return t
    raise SystemExit('Lesson title too long for search: ' + first)


def search_text(s):
    l = s['lessons'][0]
    for tail in (' A free lesson with a worked example, a practice task and answers.', ' Free lesson with a worked example and answers.', ' Free lesson with answers.', ''):
        d = '%s: %s%s' % (s['sector'], l['outcome'], tail)
        if len(d) <= 165:
            return d
    raise SystemExit('Lesson aim too long for search: ' + l['title'])


def lesson_page(s, family):
    first, n = s['lessons'][0], name_of(s)
    crumbs = [('sector-lessons.html', 'Free sector lessons'), (n, first['title'])]
    about = guide_of(s)
    m = hero('free lesson: ' + E(s['sector']), E(first['title']), E(first['outcome']),
             btn('#free-lesson', 'Start the lesson') + (btn(about, 'About this sector', True) if about else btn('join.html', 'Join to learn', True)))
    m += split('free lesson', 'The lesson', lesson(first), sid='free-lesson')
    m += split('go on', 'The other lessons in the course', '<p>%s</p>' % E(s['summary']) + rows([(E(l['title']), E(l['outcome'])) for l in s['lessons'][1:]]), alt=True)
    m += split('careers', 'Roles, and how to show you are ready', grid([(E(c['role']), '%s. <strong>Show:</strong> %s.' % (E(c['does'].rstrip('.')), E(c['proof'][0].lower() + c['proof'][1:].rstrip('.')))) for c in s['careers']]), full=True)
    m += split('marketplace', 'Work people pay for', grid([(E(x['name']), '<strong>%s.</strong> %s.' % (KINDS[x['kind']], E(x['gets'].rstrip('.')))) for x in s['market']])
               + '<p class="o-note">Need one of these, or want to offer one? <a href="contact.html#message-form">Write to us</a>. Scope and price are always agreed in writing first.</p>', alt=True, full=True)
    m += split('workplace', 'Regular jobs a team can start this week', rows([(E(w['job']), E(w['result'].rstrip('.')) + '.') for w in s['work']]))
    m += split('questions', 'Common questions', ''.join('<h3>%s</h3><p>%s</p>' % (E(f['q']), E(f['a'])) for f in s['faq']), alt=True)
    others = [x for x in family if x['code'] != s['code']]
    if others:
        m += split('next', 'More free lessons in this group', bullets(['<a href="%s">%s</a>' % (name_of(x), E('%s: %s' % (x['sector'], x['lessons'][0]['title']))) for x in others]))
    m += cta('start', 'Learn it, then use it', 'Join as a learner, or tell us what your team needs.', btn('join.html', 'Join') + btn('contact.html', 'Contact', True))
    url = BASE + n
    data = [crumb_data(crumbs),
            {'@type': 'LearningResource', 'name': first['title'], 'description': first['outcome'], 'url': url, 'inLanguage': 'en',
             'learningResourceType': 'Lesson', 'isAccessibleForFree': True, 'about': s['sector'],
             'provider': {'@type': 'Organization', 'name': 'House for Learning', 'url': BASE}},
            {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': f['q'], 'acceptedAnswer': {'@type': 'Answer', 'text': f['a']}} for f in s['faq']]}]
    page(n, search_title(s), search_text(s), crumbs, m, data)


def main():
    ss = json.load(open(DATA, encoding='utf-8'))['sectors']
    groups = {}
    for s in ss:
        groups.setdefault(s['group'], []).append(s)
    for s in ss:
        lesson_page(s, groups[s['group']])
    crumbs = [('sector-lessons.html', 'Free sector lessons')]
    m = hero('free sector lessons', 'One useful skill from every sector', 'Seventy full lessons, free to read. Each has a worked example, a practice task and a self-check with answers.',
             btn('join.html', 'Join') + btn('sector-worlds.html', 'About the 70 sectors', True))
    for i, (g, xs) in enumerate(groups.items()):
        m += split('lessons', E(g), grid([(E(x['lessons'][0]['title']), '<strong>%s.</strong> %s' % (E(x['sector']), E(x['lessons'][0]['outcome'])), name_of(x)) for x in xs]), alt=bool(i % 2), full=True)
    page('sector-lessons.html', 'Free lessons: one useful skill from every sector | House for Learning',
         'Seventy free lessons, one for each sector, from soil and stock control to cybersecurity. Each has a worked example, a practice task and answers.', crumbs, m,
         [crumb_data(crumbs), {'@type': 'ItemList', 'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': x['lessons'][0]['title'], 'url': BASE + name_of(x)} for i, x in enumerate(ss, 1)]}])
    print(len(ss), 'free lessons,', sum(1 for s in ss if guide_of(s)), 'linked to a sector guide')


if __name__ == '__main__':
    main()
