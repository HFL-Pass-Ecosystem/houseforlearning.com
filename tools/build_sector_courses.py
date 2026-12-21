#!/usr/bin/env python3
"""Sector courses: one full course for each of the 70 sectors, plus the hub page sector-courses.html.
Text: tools/sector_data/sector_courses.json. Sector list: site/assets/worlds/sectors70.json.
Career pathways: read from the pathway lists on site/sector-worlds.html.
The final-check questions are NOT here and must never be added to this repository (docs/assessment-key-incident.md).
Also keeps marked links up to date: on sector-worlds.html (one per sector), on each sector guide page and on courses-hub.html.
Idempotent.  Run from the repo root:  python3 tools/build_sector_courses.py"""
import html, json, pathlib, re
import build_full_courses as B
import seo_pass

S = B.S
e = html.escape
BASE = 'https://houseforlearning.com/'
HUB = 'sector-courses.html'
WORLD = json.load(open(S / 'assets/worlds/sectors70.json', encoding='utf-8'))
FAMILIES = WORLD['families']
SECTORS = {s['n']: s for s in WORLD['sectors']}
COURSES = json.load(open(B.R / 'tools/sector_data/sector_courses.json', encoding='utf-8'))
WORLDS_PAGE = S / 'sector-worlds.html'
LEVELS = ['L1 Basic', 'L2 Awareness', 'L3 Foundation', 'L4 Practitioner', 'L5 Specialist', 'L6 Advanced', 'L7 Super expert']


def family_of(n):
    return FAMILIES[(n - 1) // 7]


def low(t):
    """Lower-case the first letter for use inside a sentence, unless the first word is an abbreviation."""
    return t if t[:2].isalpha() and t[:2].isupper() else t[0].lower() + t[1:]


def pathways(page):
    """{sector number: [(href, name, 'role -> role -> role')]} from the sector worlds page."""
    out = {}
    for n, art in re.findall(r'<article id="sector-(\d+)">(.*?)</article>', page, re.S):
        rows = re.findall(r'<li><a href="(pathways-atlas\.html[^"]*)">(.*?)</a>: (.*?)\. \d+ courses?', art, re.S)
        out[int(n)] = [(href, html.unescape(name), [html.unescape(r) for r in roles.split(' &rarr; ')]) for href, name, roles in rows]
    return out


def module_html(i, m):
    return (f'<details class="mod"{" open" if i == 1 else ""}><summary><span class="mn">Module {i}</span> {e(m["title"])} '
            f'<span class="pill">{m["hours"]} h</span><span class="pill bz">{e(m["verb"])}</span></summary>'
            f'<p>{e(m["intro"])}</p><ul>' + ''.join(f'<li>{e(p)}</li>' for p in m['points']) + '</ul>'
            f'<div class="evi"><strong>Worked example.</strong> {e(m["example"])}</div>'
            f'<p><strong>Activity.</strong> {e(m["activity"])}</p><p><strong>Standard to meet.</strong> {e(m["standard"])}</p></details>')


def table(caption, head, rows):
    return ('<div class="scroll-x"><table class="ws-table"><caption>' + e(caption) + '</caption><thead><tr>'
            + ''.join(f'<th scope="col">{e(h)}</th>' for h in head) + '</tr></thead><tbody>'
            + ''.join('<tr><th scope="row">' + e(r[0]) + '</th>' + ''.join(f'<td>{e(c)}</td>' for c in r[1:]) + '</tr>' for r in rows)
            + '</tbody></table></div>')


def rubric(c):
    m = c['modules']
    return table('Marking rubric', ['Criterion', 'Not yet', 'Meets', 'Exceeds'], [
        ['The task', 'Parts of the task are missing', c['standard'], 'Also explains one better alternative and why it was not chosen'],
        ['Facts and figures', 'Numbers or claims have no source or working', 'Each figure shows its unit, source and working', 'Also shows how the result changes when one figure is wrong'],
        ['Judgement', 'Choices are made without a reason', f'Choices use the ideas from "{m[2]["title"]}" and "{m[4]["title"]}"', 'Also names a trade-off and who is affected by it'],
        ['Care for people and place', 'Risks are not mentioned', f'Risks are listed and handled as in "{m[6]["title"]}"', 'Also asks the people affected and acts on one answer'],
        ['Clear handover', 'Another person cannot follow the work', 'Another person can follow the work without asking', 'Another person can repeat the work and improve it'],
    ])


def ladder(c, paths):
    t = [low(m['title']) for m in c['modules']]
    role = lambda i: '; '.join(dict.fromkeys(p[2][i] for p in paths if len(p[2]) > i)) or 'see the pathway atlas'
    rows = [
        [LEVELS[0], f'Explain {t[0]} in everyday words', 'Learner or visitor'],
        [LEVELS[1], f'Recognise good and poor practice in {t[1]}', 'Volunteer or trainee'],
        [LEVELS[2], f'Do the activities on {t[2]} and {t[3]} with a mentor checking', role(0)],
        [LEVELS[3], 'Finish all eight modules, meet the course standard and pass the final check. This course takes you here', role(0)],
        [LEVELS[4], f'Repeat the course task in three different settings and guide another learner through {t[5]}', role(1)],
        [LEVELS[5], f'Lead a team, set the standard for {t[6]} and review the work of others', role(2)],
        [LEVELS[6], 'Improve the method itself, publish what you learned and train the people who assess', role(2)],
    ]
    # A list, not a table: the join gate (access.js) hides tables until the learner has joined.
    return '<ul class="blm">' + ''.join(f'<li><span class="bz">{e(a)}</span> {e(b)}. <strong>Roles to look at:</strong> {e(r)}.</li>' for a, b, r in rows) + '</ul>'


def careers(c, paths):
    if not paths:
        return '<p>See the <a href="pathways-atlas.html">pathway atlas</a> for careers in this sector.</p>'
    return '<ul>' + ''.join(f'<li><a href="{h}">{e(n)}</a>: {e(", then ".join(r))}.</li>' for h, n, r in paths) + '</ul>'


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
    n, name, w = c['n'], c['name'], SECTORS[c['n']]
    hours = sum(m['hours'] for m in c['modules'])
    facts = (f'<div class="cb-facts"><span class="pill lv">Up to L4 Practitioner</span><span class="pill">8 modules, {hours} hours</span>'
             '<span class="pill">Self-paced with peer circle</span><span class="pill">No earlier course needed</span></div>')
    about = B.sec('', 'ab', 'about this course', 'What you will be able to do', facts
        + '<ul class="blm">' + ''.join(f'<li><span class="bz">{e(m["verb"])}</span> {e(m["title"])}: {e(low(m["standard"]))}</li>' for m in c['modules']) + '</ul>'
        + '<h3 class="ws-h3">Your final task</h3><div class="tcs">'
        + f'<div><h4>Task</h4><p>{e(c["task"])}.</p></div><div><h4>Condition</h4><p>{e(c["condition"])}.</p></div><div><h4>Standard</h4><p>{e(c["standard"])}.</p></div></div>'
        + f'<p><strong>Who it is for:</strong> {e(c["who"])}.</p>')
    lessons = B.sec('alt', 'md', 'lesson by lesson', '8 modules with worked examples',
        '<p>People, firms and figures in the worked examples are invented for practice.</p>' + ''.join(module_html(i, m) for i, m in enumerate(c['modules'], 1)))
    check = B.sec('', 'as', 'assessment', 'How you are checked',
        '<p>Two peers and one mentor mark your final task with this rubric. You pass when no line stays at "Not yet".</p>' + rubric(c)
        + f'<h3 class="ws-h3">Ten-question final check</h3><p>After the modules, answer ten questions in your member account. You need 70 percent and may try again. '
        + f'<a href="quiz.html?course={c["file"]}">Open the final check</a>.</p>')
    grow = B.sec('alt', 'lad', 'levels L1 to L7', 'Your ladder in this sector', ladder(c, paths))
    jobs = B.sec('', 'jb', 'careers and work', 'Where this can take you',
        '<h3 class="ws-h3">Career pathways</h3>' + careers(c, paths)
        + '<h3 class="ws-h3">Use your final task at work</h3>'
        + f'<p>Keep the finished work as proof of skill: "{e(c["task"])}". Show it on your <a href="workplace.html">Workplace</a> page, or shape it into a small service for the <a href="marketplace.html">Marketplace</a>. '
        + 'A course does not guarantee a job or income.</p>')
    today = B.sec('alt', 'nw', 'the sector today', 'Technology and people',
        f'<div class="tcs"><div><h3>Connected technology</h3><p>{e(w["i4"])}</p></div><div><h3>People first</h3><p>{e(w["i5"])}</p></div>'
        f'<div><h3>Step inside</h3><p><a href="sector-worlds.html#sector-{n}">Visit this sector in 3D</a> or <a href="{guide(c)}">read the free sector guide</a></p></div></div>'
        '<p class="ws-note">General education, version 1, December 2026. It is not a licence and does not replace professional, legal, medical or financial advice. '
        'Rules differ by country, so check yours with a qualified local professional before you act.</p>')
    fam = [k for k in by_n if (k - 1) // 7 == (n - 1) // 7 and k != n]
    more = B.sec('', 'nx', 'next', 'More in ' + family_of(n), '<ul class="cgrid">' + ''.join(
        f'<li class="cc"><a href="{by_n[k]["file"]}"><h3>{e(by_n[k]["name"])}</h3><p>{e(by_n[k]["task"])}</p></a></li>' for k in fam)
        + f'</ul><p><a class="btn" href="{HUB}">All 70 sector courses</a></p>')
    B.page(c['file'], name, c['desc'], name, e(c['desc']), about + lessons + check + grow + jobs + today + more,
           B.crumb(('Courses', 'courses-hub.html'), ('Sector courses', HUB), (name, None)), kicker=f'sector course {n} of 70')
    url = BASE + c['file']
    set_head(c['file'], page_title(name), c['desc'], [
        {'@type': 'Course', '@id': url + '#course', 'url': url, 'name': name, 'description': c['desc'], 'inLanguage': 'en',
         'provider': {'@type': 'Organization', 'name': 'House for Learning', 'url': BASE},
         'educationalLevel': 'Beginner to practitioner', 'about': name, 'teaches': [m['title'] for m in c['modules']],
         'audience': {'@type': 'EducationalAudience', 'audienceType': c['who']},
         'hasCourseInstance': {'@type': 'CourseInstance', 'courseMode': 'Online', 'courseWorkload': f'PT{hours}H'},
         'isAccessibleForFree': False, 'hasPart': {'@type': 'WebPageElement', 'isAccessibleForFree': False, 'cssSelector': '.mod'}},
        crumbs_ld([('Home', ''), ('Sector courses', HUB), (name, c['file'])])])


def crumbs_ld(items):
    return {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i, 'name': t, 'item': BASE + f} for i, (t, f) in enumerate(items, 1)]}


def hub_page():
    title = '70 sector courses: skills and careers | House for Learning'
    desc = 'Seventy full courses, one for every sector from farming to space: eight modules each, worked examples, a career ladder and a final check.'
    body = ''
    for i, fam in enumerate(FAMILIES):
        rows = [c for c in COURSES if (c['n'] - 1) // 7 == i]
        body += B.sec('alt' if i % 2 else '', f'f{i + 1}', f'sectors {rows[0]["n"]} to {rows[-1]["n"]}', fam, '<ul class="cgrid">' + ''.join(
            f'<li class="cc"><a href="{c["file"]}"><h3>{c["n"]}. {e(c["name"])}</h3><p>{e(c["desc"])}</p></a></li>' for c in rows) + '</ul>')
    B.page(HUB, '70 sector courses', desc, 'One full course for every sector',
           'Seventy courses in ten families. Each has eight modules with worked examples, a practical final task, a ladder from L1 to L7 and the careers it can lead to.',
           body, B.crumb(('Courses', 'courses-hub.html'), ('Sector courses', None)), kicker='sector courses')
    set_head(HUB, title, desc, [
        {'@type': 'ItemList', 'name': '70 sector courses', 'numberOfItems': len(COURSES), 'itemListElement': [
            {'@type': 'ListItem', 'position': c['n'], 'url': BASE + c['file'], 'name': c['name']} for c in COURSES]},
        crumbs_ld([('Home', ''), ('Sector courses', HUB)])])


def guide(c):
    """The sector's free guide page, built by build_sector_pages.py."""
    return re.sub(r'^learn-sector-\d\d-', 'sector-', c['file'])


def link_pages(page):
    """One marked course link per sector on the sector worlds page and its guide page, and one card on the courses hub."""
    page = re.sub(r'<p class="w70-course">.*?</p>', '', page)
    for c in COURSES:
        page = re.sub(r'(<article id="sector-%d"><h3>.*?</h3>)' % c['n'],
                      lambda m: m.group(1) + f'<p class="w70-course"><a href="{c["file"]}">Take the full {e(c["name"])} course</a></p>', page, count=1, flags=re.S)
        g = S / guide(c)
        t = re.sub(r'<p class="w70-course">.*?</p>\n', '', g.read_text(encoding='utf-8'))
        g.write_text(t.replace('<h2>Course and career pathways</h2>\n', '<h2>Course and career pathways</h2>\n'
                     f'<p class="w70-course"><a href="{c["file"]}">Take the full {e(c["name"])} course</a></p>\n', 1), encoding='utf-8')
    WORLDS_PAGE.write_text(page, encoding='utf-8')
    hub = S / 'courses-hub.html'
    h = re.sub(r'<li class="cc" data-sector-courses>.*?</li>', '', hub.read_text(encoding='utf-8'), flags=re.S)
    card = f'<li class="cc" data-sector-courses><a href="{HUB}"><h3>70 sector courses</h3><p>One full course for every sector, from farming to space</p></a></li>'
    hub.write_text(h.replace('<ul class="cgrid">', '<ul class="cgrid">' + card, 1), encoding='utf-8')


def main():
    assert [c['n'] for c in COURSES] == sorted(SECTORS), 'the course list and the sector list differ'
    for c in COURSES:
        assert c['name'] == SECTORS[c['n']]['name'] and len(c['modules']) == 8, c['n']
        assert not {'quiz', 'answers', 'answer_key'} & set(c), 'final-check content must stay out of the repository'
    page = WORLDS_PAGE.read_text(encoding='utf-8')
    paths = pathways(page)
    by_n = {c['n']: c for c in COURSES}
    for c in COURSES:
        course_page(c, paths.get(c['n'], []), by_n)
    hub_page()
    link_pages(page)
    print(len(COURSES), 'sector courses and', HUB)
    return paths


if __name__ == '__main__':
    main()
