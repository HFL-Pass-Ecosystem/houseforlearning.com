#!/usr/bin/env python3
"""Builds the Pravesha foundation course: site/foundation.html (hub), foundation-1..6.html (core lessons),
foundation-7.html (choose your sector) and foundation-s-<sector>.html (one sector lesson for each sector).
Content: tools/foundation_data.py and data/foundation/sector_copy.json (96 sectors, same slugs as the
marketplace sector pages). Own words, no outside brand, tool or engine names. Lesson 1 is the free preview;
assets/access.js reads data-series on <main>. DRAFT: no payment is taken. Run: python3 tools/build_foundation.py"""
import os, re, html, json, sys
sys.path.insert(0, os.path.dirname(__file__))
import foundation_data as F

ROOT = os.path.join(os.path.dirname(__file__), '..')
SITE = os.path.join(ROOT, 'site')
SECTORS = json.load(open(os.path.join(ROOT, 'data', 'foundation', 'sector_copy.json'), encoding='utf-8'))
skel = open(os.path.join(SITE, 'career-pathways.html'), encoding='utf-8').read()
i = skel.find('<main'); j = skel.find('</main>')
HEAD, TAIL = skel[:i], skel[j:]
e = html.escape
HUB = 'foundation.html'
N = 7
NOTE = ('<p class="lux-note">This is learning material. For legal, financial, tax or medical decisions, ask a qualified professional. Prove your skill, and you earn and keep your place. '
        'Use practice data only. Check the rules where you live before you sell, hire or start work on a site.</p>')
DRAFT = '<p class="ws-note">Ask to join, and our team confirms the price with you before you pay.</p>'


def page(slug, title, desc, body, prev, nxt, lesson=None):
    h = HEAD.replace('Course and Career Pathways | House for Learning', f'{title} | House for Learning')
    h = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{e(desc)}">', h)
    h = h.replace('career-pathways.html">', slug + '.html">')
    crumb = (f'<li><a href="{HUB}">{e(F.SHORT)}</a></li><li aria-current="page">{e(title)}</li>' if slug != HUB[:-5]
             else f'<li aria-current="page">{e(F.SHORT)}</li>')
    h = h.replace('<li aria-current="page">Career pathways</li>', crumb)
    pager = ('<nav class="pager" aria-label="Previous and next page"><div class="wrap pager-row">'
             f'<a class="pager-link pager-prev" href="{prev[0]}"><span class="pager-k">&larr; Previous</span><span class="pager-n">{e(prev[1])}</span></a>'
             f'<a class="pager-link pager-next" href="{nxt[0]}"><span class="pager-k">Next &rarr;</span><span class="pager-n">{e(nxt[1])}</span></a></div></nav>\n')
    gate = f' data-series="{HUB}" data-lesson="{lesson}" data-lessons="{N}" data-title="{e(F.SHORT)}"' if lesson else ''
    out = h + f'<main id="main" tabindex="-1"{gate}>\n' + body + pager + TAIL
    if lesson:
        if 'assets/courses.css' not in out:
            out = out.replace('<link rel="stylesheet" href="assets/site.css">', '<link rel="stylesheet" href="assets/site.css">\n<link rel="stylesheet" href="assets/courses.css">', 1)
        if 'assets/access.js' not in out:
            out = out.replace('</body>', '<script src="assets/access.js" defer></script>\n</body>', 1)
    open(os.path.join(SITE, slug + '.html'), 'w', encoding='utf-8').write(out)


def sec(cls, i, kick, h2, inner):
    return (f'<section class="sec {cls}" aria-labelledby="{i}"><div class="wrap"><div class="sec-head"><p class="kicker">{e(kick)}</p>'
            f'<h2 id="{i}">{e(h2)}</h2></div><div class="sec-body">{inner}</div></div></section>\n')


def ul(items):
    return '<ul class="lux-list one">' + ''.join(f'<li><strong>{e(a)}.</strong> {e(b)}</li>' for a, b in items) + '</ul>'


def checks(rows, back=True):
    qs = ''.join(f'<details class="lux-panel"><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in rows)
    cta = f'<div class="ctas"><a class="btn" href="{HUB}">{e(F.SHORT)}</a><a class="btn btn-ghost" href="start-a-course.html">Start a course</a></div>' if back else ''
    return '<p>Think of your answer first, then open the question.</p>' + qs + cta


def tcs(task, cond, std):
    return ul([('Task', task), ('Condition', cond), ('Standard', std)])


def hero(kick, title, lede, extra=''):
    return (f'<section class="hero" aria-labelledby="h1"><div class="wrap hero-grid"><div><p class="kicker">{e(kick)}</p>'
            f'<h1 id="h1">{e(title)}</h1><p>{e(lede)}</p>{NOTE}{extra}</div></div></section>\n')


def lesson_body(k):
    slug, title, lede, aim, task, cond, std, steps, practice, paver, chk = F.LESSONS[k]
    n = k + 1
    b = hero(f'{F.SHORT.lower()} · lesson {n} of {N}', title, lede)
    b += sec('', 'ob', 'your aim', 'What you will be able to do', f'<p>{e(aim)}</p>' + tcs(task, cond, std))
    for q, (h2, txt) in enumerate(steps):
        b += sec('alt' if q % 2 == 0 else '', f's{q}', f'step {q + 1}', h2, f'<p>{e(txt)}</p>')
    b += sec('alt', 'pr', 'try it now', 'Practice', f'<p>{e(practice)}</p>')
    b += sec('', 'pv', 'your profile', 'Read it through your own lens', f'<p>{e(paver)}</p>')
    b += sec('alt', 'vk', 'learn your way', 'See it, hear it, write it, do it', ul(F.VARK))
    b += sec('', 'chk', 'check yourself', 'Three quick questions', checks(chk))
    return b


def closing(s):
    core = [F.LESSONS[k][10][0] for k in range(6)] + [F.LESSONS[3][10][1]]
    return [(c['q'], c['a']) for c in s['checks']] + core


def sector_body(s):
    ft = s['first_task']
    b = hero(f'{F.SHORT.lower()} · lesson 7 of {N} · your sector', s['name'], s['intro'])
    b += sec('', 'ob', 'your aim', 'Do one real piece of work in this sector',
             '<p>This lesson puts the six lenses to work in one sector. Read the four views, then do the task to its standard.</p>'
             + tcs(ft['task'], ft['condition'], ft['standard']))
    b += sec('alt', 'vc', 'lesson 1 lens', 'The value chain', '<ol class="lux-list one">' + ''.join(f'<li>{e(x)}</li>' for x in s['value_chain']) + '</ol>')
    roles = ''.join(f'<li><strong>Level {n + 1}.</strong> {e(r)}</li>' for n, r in enumerate(s['roles']))
    b += sec('', 'wf', 'lesson 2 lens', 'Workforce: the people and the levels', f'<p>{e(s["workforce"])}</p><ul class="lux-list one">{roles}</ul>')
    b += sec('alt', 'fl', 'lesson 3 lens', 'Workflow: how the work runs', f'<p>{e(s["workflow"])}</p><p><strong>Measures to watch:</strong> {e(", ".join(s["measures"]))}.</p>')
    b += sec('', 'mk', 'lesson 4 lens', 'Marketplace: what is bought and sold', f'<p>{e(s["marketplace"])}</p>'
             '<p>Before you list an offer here, work out its cost and floor price as in lesson 4, and show the full price with tax.</p>')
    b += sec('alt', 'wp', 'lesson 5 lens', 'Workplace: where the work happens', f'<p>{e(s["workplace"])}</p><p><strong>Before you start:</strong> {e(s["rules"])}</p>')
    b += sec('', 'pl', 'lesson 6 lens', 'Put it in your 30-day plan',
             '<p>Add this task as the "author" or "earn" step of your plan from lesson 6, then pick your learn step from the next level of the ladder above.</p>')
    b += sec('alt', 'chk', 'closing check', 'Ten questions to finish the course',
             f'<p>{e(F.PASS_RULE)}</p>' + checks(closing(s)))
    return b


def main():
    titles = [r[1] for r in F.LESSONS]
    for k in range(6):
        prev = (HUB, F.SHORT) if k == 0 else (f'foundation-{k}.html', titles[k - 1])
        nxt = (f'foundation-{k + 2}.html', titles[k + 1] if k < 5 else 'Choose your sector')
        page(f'foundation-{k + 1}', titles[k], F.LESSONS[k][2], lesson_body(k), prev, nxt, lesson=k + 1)
    # lesson 7: the sector picker, then one page per sector
    clusters = {}
    for s in SECTORS:
        clusters.setdefault(s.get('cluster') or 'Other', []).append(s)
    pick = ''
    for cl, rows in clusters.items():
        pick += f'<h3>{e(cl)}</h3><ul class="cards">' + ''.join(
            f'<li class="card"><h3>{e(s["name"])}</h3><p>{e(s["first_task"]["task"])}</p><a class="more" href="foundation-s-{s["slug"]}.html">Open this sector</a></li>' for s in rows) + '</ul>'
    b7 = hero(f'{F.SHORT.lower()} · lesson 7 of {N}', 'Choose your sector and do one real task',
              'Pick the sector you work in, or want to. Each has its own value chain, roles, rules to check and a practice task with a clear standard.')
    b7 += sec('', 'pk', 'choose one', f'{len(SECTORS)} sectors', pick)
    page('foundation-7', 'Choose your sector', 'Lesson 7 of the foundation course: pick a sector and do one real task.', b7,
         ('foundation-6.html', titles[5]), (HUB, F.SHORT), lesson=7)
    for s in SECTORS:
        page(f'foundation-s-{s["slug"]}', f'{s["name"]}: foundation lesson', s['intro'], sector_body(s),
             ('foundation-7.html', 'Choose your sector'), (HUB, F.SHORT), lesson=7)
    # hub
    road = '<ol class="lux-list one">' + ''.join(
        f'<li><strong><a href="foundation-{k + 1}.html">Lesson {k + 1}: {e(t)}</a>.</strong> {"Free to read now." if k == 0 else "Opens when you join."}</li>' for k, t in enumerate(titles))
    road += f'<li><strong><a href="foundation-7.html">Lesson 7: your sector</a>.</strong> Choose one of {len(SECTORS)} sectors and do one real task to a clear standard.</li></ol>'
    who = ul([('Professional', 'Grow in the job you have and see the whole chain you work in.'),
              ('Academic', 'Connect what you study to how work is really done.'),
              ('Vocational', 'Learn by doing, with a hands-on task in your trade.'),
              ('Entrepreneur', 'Price, list and deliver your first offer honestly.'),
              ('Employer and employee', 'Share one language for roles, records and a safe workplace.'),
              ('Resilience and recreation', 'Build a steady plan, and keep room for what you enjoy.')])
    fee = ul([('Fee', F.PRICE), ('Time', F.HOURS), ('How', 'Online, at your own pace, on phone or computer. Each lesson has a practice task and three quick questions.'),
              ('Finish', F.PASS_RULE), ('Refund', 'If the course is not for you, ask for a refund within 14 days of joining.')])
    hub = hero('start here', 'Pravesha: the foundation course',
               'Seven short lessons to start well in any sector: see how the work runs, where you fit, how orders become money, how to price honestly, how to work safely, and how to plan your next 30 days.',
               '<div class="ctas"><a class="btn" href="foundation-1.html">Read lesson 1 free</a><a class="btn btn-ghost" href="start-a-course.html">How to join</a></div>')
    hub += sec('', 'rm', 'the course', 'Seven lessons', '<p>Six lessons give you four lenses on any sector: workforce, workflow, marketplace and workplace. Lesson 7 puts them to work in the sector you choose.</p>' + road)
    hub += sec('alt', 'fe', 'fee and time', 'What it costs and how long it takes', fee + DRAFT)
    hub += sec('', 'wh', 'who it is for', 'Whoever you are, start here', who)
    hub += sec('alt', 'vk', 'learn your way', 'For every kind of learner', ul(F.VARK))
    hub += sec('', 'nx', 'after this course', 'What comes next', '<p>Go on to a practitioner course in your sector, a team workshop for your organisation, or ask for the work to be done for you. Your certificate and the evidence you kept stay in your learning record.</p>'
               '<div class="ctas"><a class="btn" href="career-pathways.html">Course and career pathways</a><a class="btn btn-ghost" href="catalogue.html">Course catalogue</a></div>')
    page('foundation', 'Pravesha: the foundation course', 'Seven short lessons to start well in any sector. Learn the work, the workflow, honest prices and a safe workplace, then do one real task in your sector.',
         hub, ('catalogue.html', 'Course catalogue'), ('foundation-1.html', titles[0]))
    print(6, 'core lessons,', len(SECTORS), 'sector lessons, 1 picker and 1 hub written')


if __name__ == '__main__':
    main()
