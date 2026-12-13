#!/usr/bin/env python3
"""Builds the linked ecosystem catalog pages (site/ecosystem-catalog.html and site/eco-*.html) from
data/ecosystem/catalog.public.json, and adds a short linked section to the marketplace, workplace, pathways,
career pathways and electrical academy pages.

The data file is the public copy of the ecosystem catalog (product lines, free knowledge, courses, course pathways,
career pathways and earning offers). Prices are never shown: a priced line shows its status only. Staff-only rows are
already removed from the public file. Run after build_org_pages and before build_nav (see rebuild_all.py)."""
import html, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from eco_articles_data import A as ARTICLES

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SITE = os.path.join(ROOT, 'site')
C = json.load(open(os.path.join(ROOT, 'data', 'ecosystem', 'catalog.public.json'), encoding='utf-8'))

skel = open(os.path.join(SITE, 'career-pathways.html'), encoding='utf-8').read()
i = skel.find('<main'); j = skel.find('</main>')
HEAD, TAIL = skel[:i], skel[j:]
e = lambda s: html.escape(str(s), quote=True)

LINES = {x['id']: x for x in C['product_catalog']}
KNOW = {x['id']: x for x in C['knowledge']}
COURSES = {x['id']: x for x in C['learning_catalog']['courses']}
PATHS = C['learning_catalog']['course_pathways']
ROLES = {x['id']: x for x in C['career_pathways']}
TYPES = {t['code']: t for t in C['earning_catalog']['types']}
OFFERS = C['earning_catalog']['offers']
FAM = {f['id']: f for f in C['families']}

PAGES = {  # slug: (title, short name)
    'ecosystem-catalog': ('Learn, work and earn catalogue', 'Ecosystem catalogue'),
    'eco-products': ('Product lines', 'Product lines'),
    'eco-knowledge': ('Free knowledge', 'Free knowledge'),
    'eco-courses': ('Courses linked to products', 'Courses'),
    'eco-pathways': ('Course and career ladders', 'Course and career ladders'),
    'eco-earning': ('Ways to earn', 'Ways to earn'),
}
ORDER = list(PAGES)
NOTE = ('<p class="lux-note">Status: the catalogue is open to read. Courses open for enrolment one by one; product lines are '
        'quoted through the contact form, and members see list prices after sign-in. Earning work is offered to members who have '
        'passed the linked courses, and every job is checked by a second person before payment.</p>')
SAFE = ('<p class="lux-note">Learning material, not a design or safety instruction. Electrical work must be done by qualified '
        'people following the maker\'s instructions and local rules.</p>')


OFFER_IDS = {o['id'] for o in OFFERS}
PATH_BY_ID = {p['id']: p for p in PATHS}


def slug(id_):
    """File name of the detail page of a catalogue id (None when the id has no published record)."""
    if id_ in LINES or id_ in KNOW or id_ in COURSES or id_ in ROLES or id_ in PATH_BY_ID or id_ in TYPES:
        return 'eco-' + id_.lower() + '.html'
    return None


def where(id_):
    """Detail page for any published catalogue id."""
    return slug(id_)


def name(id_):
    for t in (LINES, KNOW, COURSES, ROLES):
        if id_ in t: return t[id_].get('name') or t[id_].get('title')
    if id_ in PATH_BY_ID: return PATH_BY_ID[id_]['name']
    if id_ in TYPES: return TYPES[id_]['name']
    return None


def links(ids):
    """Links to detail pages. An id with no published record is shown plainly as not yet published, never as a link."""
    out = []
    for x in ids:
        n = name(x)
        if n is None:
            out.append(f'<span class="tag tag-wait" title="This item is planned and has not been published yet">{e(x)}: not yet published</span>')
        else:
            out.append(f'<a href="{where(x)}">{e(n)}</a>')
    return ', '.join(out) if out else 'none yet'


def offers_of(line_id):
    return [o for o in OFFERS if o['line'] == line_id]


def planned_only(line):
    """Earning ids listed on a product line that have no published offer record."""
    return [x for x in line['earning'] if x not in OFFER_IDS]


def sec(alt, sid, kick, h2, inner):
    return (f'<section class="sec{" alt" if alt else ""}" aria-labelledby="{sid}"><div class="wrap"><div class="sec-head">'
            f'<p class="kicker">{kick}</p><h2 id="{sid}">{h2}</h2></div><div class="sec-body">{inner}</div></div></section>\n')


def hero(kick, h1, lede, extra=''):
    return (f'<section class="hero" aria-labelledby="h1"><div class="wrap hero-grid"><div><p class="kicker">{kick}</p>'
            f'<h1 id="h1">{h1}</h1><p>{lede}</p>{extra}</div></div></section>\n')


def table(caption, head, rows):
    th = ''.join(f'<th scope="col">{h}</th>' for h in head)
    def first(r):
        d = slug(r[0])
        return f'<a class="row-open" href="{d}">{r[1]}</a>' if d else r[1]
    body = ''.join('<tr id="{0}"><th scope="row">{1}</th>{2}</tr>'.format(r[0], first(r), ''.join(f'<td>{c}</td>' for c in r[2:])) for r in rows)
    return f'<div class="scroll-x" tabindex="0" role="region" aria-label="{e(caption)} (scrolls sideways on small screens)"><table class="ws-table"><caption>{caption}</caption><thead><tr>{th}</tr></thead><tbody>{body}</tbody></table></div>'


def page(slug, desc, body, title=None, short=None, parent=None, pager_on=True):
    if title is None: title, short = PAGES[slug]
    h = HEAD.replace('Course and Career Pathways | House for Learning', f'{title} | House for Learning')
    hi = h.find('</head>')
    top, rest = h[:hi] + '<link rel="stylesheet" href="assets/eco.css"><script src="assets/eco.js" defer></script>\n', h[hi:]
    top = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{e(desc)}">', top)
    top = re.sub(r'content="[^"]*" name="description"', f'content="{e(desc)}" name="description"', top)
    top = top.replace('houseforlearning.com/career-pathways.html', f'houseforlearning.com/{slug}.html')
    if slug == 'ecosystem-catalog': crumb = f'<li aria-current="page">{short}</li>'
    elif parent: crumb = (f'<li><a href="ecosystem-catalog.html">Ecosystem catalogue</a></li><li><a href="{parent}.html">{PAGES[parent][1]}</a></li>'
                          f'<li aria-current="page">{short}</li>')
    else: crumb = f'<li><a href="ecosystem-catalog.html">Ecosystem catalogue</a></li><li aria-current="page">{short}</li>'
    rest = rest.replace('<li aria-current="page">Career pathways</li>', crumb)
    if not pager_on:
        open(os.path.join(SITE, slug + '.html'), 'w', encoding='utf-8').write(top + rest + '<main id="main" tabindex="-1">\n' + body + TAIL)
        return
    k = ORDER.index(slug)
    prev = ORDER[k - 1] if k else 'catalogue'
    nxt = ORDER[k + 1] if k + 1 < len(ORDER) else 'marketplace'
    pn = lambda s: PAGES[s][1] if s in PAGES else {'catalogue': 'Course catalogue', 'marketplace': 'Marketplace'}[s]
    pager = ('<nav class="pager" aria-label="Previous and next page"><div class="wrap pager-row">'
             f'<a class="pager-link pager-prev" href="{prev}.html"><span class="pager-k">&larr; Previous</span><span class="pager-n">{pn(prev)}</span></a>'
             f'<a class="pager-link pager-next" href="{nxt}.html"><span class="pager-k">Next &rarr;</span><span class="pager-n">{pn(nxt)}</span></a></div></nav>\n')
    out = top + rest + '<main id="main" tabindex="-1">\n' + body + pager + TAIL
    open(os.path.join(SITE, slug + '.html'), 'w', encoding='utf-8').write(out)


def earn_cell(l):
    n = len(offers_of(l['id'])); w = len(planned_only(l))
    t = f'<a href="eco-earning.html#for-{l["id"]}">{n} ways</a>'
    return t + (f' <span class="tag tag-wait">{w} more not yet published</span>' if w else '')


def status(l):
    return 'Listed (member price list)' if l['priced'] else 'Built to order (quote per project)'


def hub():
    n = lambda k: len(k)
    flow = ('<ol class="lux-list one"><li><strong>Product.</strong> Each product line has free knowledge that explains it.</li>'
            '<li><strong>Course.</strong> Courses teach the product line, level by level from L1 to L4.</li>'
            '<li><strong>Career.</strong> Passing the courses opens a role on the career ladder.</li>'
            '<li><strong>Earning.</strong> Each role unlocks paid work: referring, building, testing, servicing, auditing or teaching.</li>'
            '<li><strong>Back to product.</strong> That work sells and supports the next product line.</li></ol>')
    cards = [
        ('eco-products', 'product side', f'{n(LINES)} product lines', 'Protection devices, boards and enclosures, and motor control. Status shown, prices for members.'),
        ('eco-knowledge', 'always free', f'{n(KNOW)} free knowledge items', 'Definitions, application notes, templates and forms anyone can read.'),
        ('eco-courses', 'learning catalogue', f'{n(COURSES)} courses', 'Low-voltage and quality, safety and environment courses from L1 to L4.'),
        ('eco-pathways', 'course and career', f'{len(PATHS)} course pathways, {n(ROLES)} roles', 'Which courses to take in which order, and the roles they open.'),
        ('eco-earning', 'earning catalogue', f'{len(TYPES)} ways to earn', 'Paid work for members, each one unlocked by the courses behind it.'),
    ]
    cl = ''.join(f'<li class="card"><span class="tag">{t}</span><h3>{h}</h3><p>{p}</p><a class="more" href="{s}.html">Open</a></li>' for s, t, h, p in cards)
    body = hero('learn, work and earn', 'One catalogue for learning, work and earning',
                'Every product line here is joined to the free knowledge that explains it, the courses that teach it, the careers those courses open and the paid work a member can then take on.',
                NOTE + '<div class="ctas"><a class="btn" href="eco-courses.html">See the courses</a><a class="btn btn-ghost" href="eco-earning.html">See the ways to earn</a></div>')
    body += sec(False, 'flow', 'how it links', 'One loop, five steps', flow)
    body += sec(True, 'parts', 'five parts', 'Open a part of the catalogue', f'<ul class="cards">{cl}</ul>')
    body += sec(False, 'where', 'where it sits', 'Also in the marketplace and the workplace',
                '<p>Product lines and earning work appear in the <a href="marketplace.html">marketplace</a>. Paid jobs appear in the '
                '<a href="workplace.html">workplace</a>. The ladders appear on <a href="pathways.html">pathways</a> and '
                '<a href="career-pathways.html">career pathways</a>.</p>')
    page('ecosystem-catalog', 'One linked catalogue: product lines, free knowledge, courses, course and career pathways, and ways to earn.', body)


def products():
    body = hero('product side', 'Product lines',
                'Low-voltage power distribution and protection, from a home consumer unit to a main switchboard and motor control. '
                'Each line shows whether it is listed or built to order, never a price.',
                NOTE + SAFE + '<div class="ctas"><a class="btn" href="contact.html#message-form">Ask for a quote</a><a class="btn btn-ghost" href="ecosystem-catalog.html">Back to the catalogue</a></div>')
    for k, f in enumerate(C['families']):
        rows = [(l['id'], e(l['name']), e(l['rating']), status(l), e(', '.join(l['items'])), e(', '.join(l['segments'])),
                 links(l['knowledge']), links(l['courses']), earn_cell(l))
                for l in C['product_catalog'] if l['family'] == f['id']]
        body += sec(k % 2 == 0, f['id'], f'family {k + 1} of {len(FAM)}', e(f['name']),
                    f'<p>{e(f["about"])}</p>' + table(f['name'], ['Product line', 'Rating', 'Status', 'Items', 'Used in', 'Free knowledge', 'Courses', 'Earn'], rows))
    page('eco-products', 'Low-voltage product lines with status, free knowledge, courses and ways to earn. Prices for members only.', body)


def knowledge():
    body = hero('always free', 'Free knowledge',
                'Definitions, product notes, application notes, templates and forms. Free to read, and each one points to the product lines and courses it supports.',
                SAFE)
    body += "<section class=\"sec\" aria-labelledby=\"indus-link\"><div class=\"wrap\"><div class=\"sec-head\"><p class=\"kicker\">Living library</p><h2 id=\"indus-link\">INDUS: what’s new to learn and practise</h2></div><div class=\"sec-body\"><p>Keep using the foundation material below. INDUS adds dated, sourced practice and career links without replacing it.</p><p><a class=\"btn\" href=\"indus.html\">Browse INDUS updates</a></p></div></div></section>\n"
    kinds = []
    for k in C['knowledge']:
        if k['kind'] not in kinds: kinds.append(k['kind'])
    for n_, kind in enumerate(kinds):
        rows = [(k['id'], e(k['title']), e(k['standard'] or 'general'), links(k['lines']),
                 links([c['id'] for c in C['learning_catalog']['courses'] if k['id'] in c['knowledge']])) for k in C['knowledge'] if k['kind'] == kind]
        body += sec(n_ % 2 == 1, 'k-' + kind, f'{len(rows)} items', e(kind.replace('-', ' ').capitalize() + 's'),
                    table(kind, ['Item', 'Standard', 'Product lines', 'Used in courses'], rows))
    page('eco-knowledge', 'Free definitions, application notes, templates and forms for low-voltage work and quality systems.', body)


def courses():
    body = hero('learning catalogue', 'Courses linked to products',
                'Each course teaches named product lines or a quality skill, sits on the L1 to L4 ladder, counts towards roles and unlocks ways to earn. L1 courses are free.',
                NOTE)
    tracks = [('lvp', 'Low-voltage power and protection', [c for c in C['learning_catalog']['courses'] if c.get('track') != 'qms']),
              ('qms', 'Quality, safety and environment', [c for c in C['learning_catalog']['courses'] if c.get('track') == 'qms'])]
    for n_, (tid, tname, cs) in enumerate(tracks):
        rows = [(c['id'], e(c['title']), c['level'], f'{c["hours"]} hours', 'Free' if c['free'] else 'Paid seat',
                 links(c['lines']), links(c['knowledge']), links(c['roles']), links(sorted({o['type'] for o in OFFERS if c['id'] in o['unlock_courses']})))
                for c in cs]
        body += sec(n_ % 2 == 1, 't-' + tid, f'{len(cs)} courses', tname,
                    table(tname, ['Course', 'Level', 'Length', 'Access', 'Product lines', 'Free knowledge', 'Counts for roles', 'Unlocks'], rows))
    page('eco-courses', 'Courses on low-voltage products and on quality, safety and environment, linked to roles and ways to earn.', body)


def path_hours(p):
    hours = {c['id']: c['hours'] for c in C['learning_catalog']['courses']}
    known = [c for c in p['courses'] if c in hours]
    total = sum(int(str(hours[c]).split()[0]) for c in known)
    return f'{total} learning hours' + ('' if len(known) == len(p['courses']) else ' so far')


def ladders():
    body = hero('course and career', 'Course and career ladders',
                'A course pathway tells you which courses to take, in order. A career ladder shows the role each step opens and the paid work that role unlocks.', NOTE)
    pl = ''.join(f'<li class="card" id="{p["id"]}"><span class="tag">{len(p["courses"])} steps · {path_hours(p)}</span><h3><a href="{slug(p["id"])}">{e(p["name"])}</a></h3><ol>'
                 + ''.join(f'<li>{links([c])}</li>' for c in p['courses']) + '</ol></li>' for p in PATHS)
    body += sec(False, 'cp', f'{len(PATHS)} course pathways', 'Course pathways', f'<ul class="cards">{pl}</ul>')
    rows = [(r['id'], e(r['title']), r['level'], links(r['needs']), links(r['next']), links(r['earning'])) for r in C['career_pathways']]
    body += sec(True, 'cr', f'{len(ROLES)} roles', 'Career ladder', table('Career ladder', ['Role', 'Level', 'Courses needed', 'Next roles', 'Ways to earn'], rows))
    page('eco-pathways', 'Course pathways and the career ladder: which courses to take, the roles they open and the work they unlock.', body)


def earning():
    body = hero('earning catalogue', 'Ways to earn',
                'Members earn by doing checked work linked to a product line or a quality skill. Each way to earn lists the level, the role and the courses that unlock it. Shares are agreed per job before work starts.',
                NOTE)
    rows = []
    for code, t in TYPES.items():
        offs = [o for o in OFFERS if o['type'] == code]
        ln = [o['line'] for o in offs if o['line']]
        unlock = sorted({c for o in offs for c in o['unlock_courses']})
        rows.append((code, e(t['name']), t['min_level'], links([t['role']]), e(t['how']), links(unlock), links(ln) if ln else 'any member business'))
    body += sec(False, 'types', f'{len(TYPES)} ways', 'Ways to earn', table('Ways to earn', ['Way to earn', 'From level', 'Role', 'How it works', 'Unlocked by', 'Product lines'], rows))
    by = ''.join(f'<li class="card" id="for-{l["id"]}"><span class="tag">{e(FAM[l["family"]]["name"])}</span><h3><a href="{slug(l["id"])}">{e(l["name"])}</a></h3><p>{len(offers_of(l["id"]))} ways to earn: '
                 + links(sorted({o['type'] for o in offers_of(l['id'])})) + (f' <span class="tag tag-wait">{len(planned_only(l))} more not yet published</span>' if planned_only(l) else '') + '</p></li>' for l in C['product_catalog'])
    body += sec(True, 'by-line', 'by product line', 'What you can earn on each product line', f'<ul class="cards">{by}</ul>')
    page('eco-earning', 'Paid work for members: refer, specify, build, service, inspect, audit, estimate and teach, each unlocked by courses.', body)


# ------------------------------------------------------------------ detail pages: one per published record
WAIT = ('<p class="lux-note wait-note"><strong>Not yet published:</strong> {0} The details above are what the catalogue holds today. '
        'Nothing has been added to fill the gap.</p>')


def dl(pairs):
    return '<dl class="eco-dl">' + ''.join(f'<dt>{k}</dt><dd>{v}</dd>' for k, v in pairs) + '</dl>'


def back(parent):
    return (f'<p class="eco-back"><a class="btn btn-ghost" href="{parent}.html">&larr; Back to {PAGES[parent][1].lower()}</a> '
            '<a class="btn btn-ghost" href="ecosystem-catalog.html">Whole catalogue</a></p>')


def detail(id_, parent, kick, h1, lede, blocks, wait, first='', status_html=None):
    body = hero(kick, e(h1), lede, back(parent)) + first
    for k, (hid, h2, inner) in enumerate(blocks):
        body += sec(k % 2 == 0, hid, '', h2, inner)
    body += sec(False, 'status', 'status', 'What is published', (status_html or WAIT.format(wait)) + back(parent))
    page(slug(id_)[:-5], f'{h1}: linked product lines, knowledge, courses, roles and ways to earn.', body,
         title=h1, short=e(id_), parent=parent, pager_on=False)


SIGN = '<a class="btn" href="login.html">Sign in free</a>'
LEARN_NOTE = ('<p class="lux-note">A plain-language summary written for learning. It is not a design or safety instruction: '
              'the standard and the maker\'s data decide, and qualified people do the work.</p>')


def clip(id_):
    f = id_.lower()
    if not os.path.exists(os.path.join(SITE, 'assets', 'clips', f + '.mp4')): return ''
    return (f'<figure class="eco-clip"><video controls muted playsinline preload="none" poster="assets/clips/{f}.jpg" '
            f'aria-label="Short clip: {e(KNOW[id_]["title"] if id_ in KNOW else id_)}"><source src="assets/clips/{f}.mp4" type="video/mp4"></video>'
            '<figcaption>Short clip, under 10 seconds. Share it.</figcaption></figure>')


def screens(id_):
    a = ARTICLES[id_]
    n = len(a['screens'])
    li = ''.join(f'<li class="sc" tabindex="-1"><p class="sc-n">{i + 1} of {n}</p><h3>{e(h)}</h3><p>{e(t)}</p></li>' for i, (h, t) in enumerate(a['screens']))
    return ('<div class="eco-screens" data-screens><ol class="screens" tabindex="0" aria-label="Short screens: swipe, or use the buttons">' + li +
            '</ol><p class="sc-ctl"><button type="button" class="btn btn-ghost btn-sm" data-sc="prev">&larr; Previous</button>'
            '<button type="button" class="btn btn-sm" data-sc="next">Next screen &rarr;</button></p>'
            f'<p class="sc-take"><strong>Remember:</strong> {e(a["takeaway"])}</p></div>')


def fields_table(id_):
    a = ARTICLES[id_]
    if not a['fields']: return ''
    th = ''.join(f'<th scope="col">{e(f)}</th>' for f in a['fields'])
    blank = '<tr>' + ''.join('<td>&nbsp;</td>' for _ in a['fields']) + '</tr>'
    return (f'<div class="scroll-x" tabindex="0" role="region" aria-label="Template columns (scrolls sideways on small screens)"><table class="ws-table eco-form">'
            f'<caption>Template layout: print it or copy the columns</caption><thead><tr>{th}</tr></thead><tbody>{blank * 3}</tbody></table></div>')


def teaser_card(k):
    a = ARTICLES.get(k)
    if not a: return ''
    return f'<li class="card"><span class="tag">free</span><h3><a href="{slug(k)}">{e(KNOW[k]["title"])}</a></h3><p>{e(a["lead"])}</p></li>'


def detail_pages():
    n = 0
    for l in C['product_catalog']:
        offs = offers_of(l['id'])
        ow = ''.join(f'<li><strong>{e(o["name"])}</strong> (from {e(o["min_level"])}, role {links([o["role"]])}). {e(o["how"])} Unlocked by: {links(o["unlock_courses"])}.</li>' for o in offs)
        if planned_only(l): ow += '<li><span class="tag tag-wait">' + e(', '.join(planned_only(l))) + ': not yet published</span></li>'
        pfirst = sec(False, 'learn30', 'learn first, free', 'Understand this product in 30 seconds',
                     f'<ul class="cards">{"".join(teaser_card(k) for k in l["knowledge"])}</ul>' +
                     '<p class="eco-cta">' + SIGN + ' <a class="btn btn-ghost" href="contact.html#message-form">Ask for a quote</a></p>') if any(k in ARTICLES for k in l['knowledge']) else ''
        detail(l['id'], 'eco-products', 'product line', l['name'],
               f'{e(FAM[l["family"]]["name"])}. {status(l)}. Prices are never shown here: members see list prices after sign-in.',
               [('spec', 'Specification as published', dl([('Rating', e(l['rating'])), ('Items', e(', '.join(l['items']))), ('Used in', e(', '.join(l['segments']))),
                                                           ('Family', e(FAM[l['family']]['name']))]) +
                '<p><a class="btn" href="contact.html#message-form">Ask for a quote</a></p>'),
                ('know', 'Free knowledge', f'<p>{links(l["knowledge"])}</p>'),
                ('learn', 'Courses', f'<p>{links(l["courses"])}</p>'),
                ('roles', 'Roles', f'<p>{links(l["roles"])}</p>'),
                ('earn', f'Ways to earn ({len(offs)})', f'<ul>{ow}</ul>')],
               'product images, drawings, datasheets and variant tables for this line.', first=pfirst)
        n += 1
    for k in C['knowledge']:
        cs = [c['id'] for c in C['learning_catalog']['courses'] if k['id'] in c['knowledge']]
        art = ARTICLES[k['id']]
        first = sec(False, 'read', 'free to read', 'Read it in ' + str(len(art['screens'])) + ' short screens',
                    clip(k['id']) + screens(k['id']) + fields_table(k['id']) + LEARN_NOTE +
                    '<p class="eco-cta">' + SIGN + ' <a class="btn btn-ghost" href="ecosystem-catalog.html">More free knowledge</a></p>')
        detail(k['id'], 'eco-knowledge', 'free knowledge: ' + k['kind'].replace('-', ' '), k['title'], e(art['lead']),
               [('about', 'About this item', dl([('Kind', e(k['kind'].replace('-', ' '))), ('Standard', e(k['standard'] or 'general')), ('Access', 'Free to read')])),
                ('lines', 'Product lines it supports', f'<p>{links(k["lines"])}</p>'),
                ('courses', 'Courses that use it', f'<p>{links(cs)}</p>')],
               '', first=first,
               status_html=('<p class="lux-note">Published: a plain-language summary. Maker data sheets and the full standards are not reproduced here. '
                            'Check them for any design or safety decision.</p>'))
        n += 1
    for c in C['learning_catalog']['courses']:
        detail(c['id'], 'eco-courses', f'course, level {c["level"]}', c['title'],
               f'{c["hours"]} hours. {"Free" if c["free"] else "Paid seat"}. Enrolment opens course by course.',
               [('about', 'About this course', dl([('Level', e(c['level'])), ('Length', f'{c["hours"]} hours'), ('Access', 'Free' if c['free'] else 'Paid seat'),
                                                    ('Pathways', links(c.get('pathways', [])))])),
                ('lines', 'Product lines it teaches', f'<p>{links(c["lines"])}</p>'),
                ('know', 'Free knowledge it uses', f'<p>{links(c["knowledge"])}</p>'),
                ('roles', 'Counts for roles', f'<p>{links(c["roles"])}</p>'),
                ('earn', 'Unlocks', f'<p>{links(sorted({o["type"] for o in OFFERS if c["id"] in o["unlock_courses"]}))}</p>')],
               'the full lessons and assessments of this course. Sign in to be told when enrolment opens. See the <a href="electrical-academy.html">Electrical academy</a> for lessons that are open today.',
               first=sec(False, 'preview', 'try before you sign in', 'Free lessons from this course',
                         (f'<ul class="cards">{"".join(teaser_card(k) for k in c["knowledge"])}</ul>' if c['knowledge'] else '<p>The lesson list is not yet published.</p>') +
                         '<p class="eco-cta">' + SIGN + ' <span class="tag">' + ('Free course' if c['free'] else 'Paid seat: sign in to see the price') + '</span></p>'))
        n += 1
    for p in PATHS:
        detail(p['id'], 'eco-pathways', 'course pathway', p['name'], f'{len(p["courses"])} courses, in this order. {path_hours(p)}, practice included.',
               [('steps', 'Courses in order', '<ol>' + ''.join(f'<li>{links([c])}</li>' for c in p['courses']) + '</ol>')],
               'enrolment and assessment for this pathway; each course page says what is open.')
        n += 1
    for r in C['career_pathways']:
        detail(r['id'], 'eco-pathways', f'role, level {r["level"]}', r['title'], 'A step on the career ladder.',
               [('needs', 'Courses needed', f'<p>{links(r["needs"])}</p>'), ('next', 'Next roles', f'<p>{links(r["next"])}</p>'),
                ('earn', 'Ways to earn', f'<p>{links(r["earning"])}</p>')],
               'the full role description and assessment for this role.')
        n += 1
    for code, t in TYPES.items():
        offs = [o for o in OFFERS if o['type'] == code]
        lines = ''.join(f'<li><a href="{slug(o["line"])}">{e(LINES[o["line"]]["name"])}</a></li>' for o in offs if o['line'])
        detail(code, 'eco-earning', 'way to earn', t['name'], e(t['how']),
               [('about', 'About this work', dl([('From level', e(t['min_level'])), ('Role', links([t['role']])), ('Share', 'Agreed per job before work starts'),
                                                 ('Unlocked by', links(sorted({c for o in offs for c in o['unlock_courses']})))])),
                ('lines', f'Product lines ({len(offs)})', f'<ul>{lines}</ul>' if lines else '<p>Any member business.</p>')],
               'job sheets and open jobs for this work; jobs are offered to members after sign-in.')
        n += 1
    return n


MARK_A, MARK_B = '<!-- eco-catalog:start -->', '<!-- eco-catalog:end -->'
INJECT = {
    'marketplace.html': ('in the marketplace', 'Low-voltage product lines and earning work',
                         f'<p>{len(LINES)} product lines are listed with their status, the free knowledge behind them and the courses that teach them. Members can also take on {len(TYPES)} kinds of paid work linked to them.</p>',
                         [('eco-products.html', 'Product lines'), ('eco-earning.html', 'Ways to earn'), ('ecosystem-catalog.html', 'Whole catalogue')]),
    'workplace.html': ('in the workplace', 'Paid work unlocked by courses',
                       '<p>Refer a buyer, assemble a board, test a panel, audit a partner or teach a lesson. Each job names the level, the role and the courses that unlock it, and a second person checks it before payment.</p>',
                       [('eco-earning.html', 'Ways to earn'), ('eco-pathways.html', 'Career ladder'), ('ecosystem-catalog.html', 'Whole catalogue')]),
    'pathways.html': ('linked pathways', 'Low-voltage and quality pathways',
                      f'<p>{len(PATHS)} course pathways, from home installer to quality and audit professional, each joined to product lines and paid work.</p>',
                      [('eco-pathways.html', 'Course and career ladders'), ('eco-courses.html', 'Courses'), ('ecosystem-catalog.html', 'Whole catalogue')]),
    'career-pathways.html': ('linked careers', 'From trainee to auditor and product manager',
                             f'<p>A career ladder of {len(ROLES)} roles. Each role names the courses it needs, the next roles and the paid work it unlocks.</p>',
                             [('eco-pathways.html', 'Career ladder'), ('eco-earning.html', 'Ways to earn'), ('ecosystem-catalog.html', 'Whole catalogue')]),
    'electrical-academy.html': ('linked catalogue', 'Courses joined to product lines',
                                f'<p>{len(COURSES)} courses link each lesson topic to product lines, free knowledge, roles and paid work.</p>',
                                [('eco-courses.html', 'Courses'), ('eco-knowledge.html', 'Free knowledge'), ('ecosystem-catalog.html', 'Whole catalogue')]),
}


def inject():
    for f, (kick, h2, p, btns) in INJECT.items():
        path = os.path.join(SITE, f)
        s = open(path, encoding='utf-8').read()
        s = re.sub(re.escape(MARK_A) + '.*?' + re.escape(MARK_B) + '\n?', '', s, flags=re.S)
        b = '<div class="ctas">' + ''.join(f'<a class="btn{" btn-ghost" if k else ""}" href="{h}">{t}</a>' for k, (h, t) in enumerate(btns)) + '</div>'
        block = MARK_A + sec(True, 'eco-' + f.split('.')[0], kick, h2, p + b).rstrip('\n') + MARK_B + '\n'
        at = s.find('<nav class="pager"')
        if at < 0: at = s.find('</main>')
        s = s[:at] + block + s[at:]
        open(path, 'w', encoding='utf-8').write(s)


if __name__ == '__main__':
    hub(); products(); knowledge(); courses(); ladders(); earning(); nd = detail_pages(); inject()
    print(f'ecosystem catalogue: 6 pages, {nd} detail pages, 5 linked sections')
