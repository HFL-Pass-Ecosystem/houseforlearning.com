#!/usr/bin/env python3
"""Build site/course-space.html and site/partner-path.html from data/course-space.json and data/partner-path.json.
Run from the repo root:  python3 tools/build_course_space.py
Every course link is looked up by exact title in site/assets/course-index.json. A missing page stops the build."""
import html
import json
import pathlib

R = pathlib.Path(__file__).resolve().parent.parent
E = html.escape


def read(p):
    return json.loads((R / p).read_text(encoding='utf-8'))


def page(name, title, desc, h1, lead, nav, body):
    menu = ''.join(f'<a href="{h}">{E(t)}</a>' for h, t in nav)
    out = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)} | House for Learning</title><meta name="description" content="{E(desc)}"><link rel="canonical" href="https://houseforlearning.com/{name}.html"><link rel="icon" href="assets/brand/favicon.ico" sizes="any"><link rel="stylesheet" href="how-we-work.css"><link rel="stylesheet" href="course-space.css"></head><body>
<a class="skip" href="#m1">Skip to content</a><div class="bar"><div class="in"><a href="/">House for Learning</a><a class="back" href="/">Back to the website</a></div></div><nav aria-label="{E(title)}"><div class="in">{menu}</div></nav>
<header class="hero"><div class="in"><h1>{E(h1)}</h1><p>{E(lead)}</p></div></header><main class="in" id="m1" tabindex="-1">
{body}
</main>
<footer><div class="in"><p><a href="terms.html">Terms</a> <a href="privacy.html">Privacy</a> <a href="support.html">Support</a> <a href="contact.html">Contact</a></p></div></footer><script src="course-space.js" defer></script></body></html>
'''
    (R / 'site' / f'{name}.html').write_text(out, encoding='utf-8', newline='\n')


def courses():
    d = read('data/course-space.json')
    index = read('site/assets/course-index.json')
    rows, full = [], 0
    for code, cluster in d['clusters'].items():
        items = []
        for c in (x for x in d['courses'] if x['cluster'] == code):
            live = [x['c'] for x in index if x['t'] == c['title'] and (R / 'site' / x['c']).exists()]
            look = [x for x in live if x.startswith('course-')]
            deep = [x for x in live if x.startswith('learn-flagship-')]
            learn = [x for x in live if x.startswith('learn-') and x not in deep]
            assert look and learn, c['title']
            full += bool(deep)
            doors = [(look[0], 'Preview'), (learn[0], 'Guided course')] + ([(deep[0], 'Full course')] if deep else [])
            links = ''.join(f'<a href="{h}" aria-label="{E(t)}: {E(c["title"])}">{t}</a>' for h, t in doors)
            note = '<p class="limit">For awareness only. This is not professional training or advice.</p>' if c['limit'] else ''
            items.append(f'<li class="course" data-id="{c["id"]}"><h3>{E(c["title"])}</h3>{note}<p class="doors">{links}</p></li>')
        rows.append(f'<section class="cluster" id="{code.lower()}"><h2>{E(cluster)}</h2><p class="count">{len(items)} courses</p><ul class="courses">{"".join(items)}</ul></section>')
    n = len(d['courses'])
    body = f'''<div class="tools" id="tools" hidden><label for="q">Find a course<input id="q" type="search" autocomplete="off" placeholder="For example: solar, robots, food"></label><label for="show">Show<select id="show"><option value="">All courses</option><option value="doing">Courses I have started</option><option value="done">Courses I have finished</option></select></label></div>
<p class="now" id="now" role="status">{n} courses in {len(d["clusters"])} groups. {full} of them have a full course.</p>
<p>Start with the preview. Move to the guided course when you are ready. The full course has more lessons and practice. Some pages may ask you to sign in.</p>
<div class="space"><div>{"".join(rows)}</div></div>
<section id="together"><h2>Learn with other people</h2><ul class="ways"><li><h3>Learner</h3><p>Share your practice and ask other learners.</p><p><a href="community.html">Open the community</a></p></li><li><h3>Author</h3><p>Suggest a lesson, or improve one that is here.</p><p><a href="author-a-module.html">Write a module</a></p></li><li><h3>Trainer or expert</h3><p>Guide learners and check their practice.</p><p><a href="partner-path.html">See the partner path</a></p></li></ul></section>
<section id="keep"><h2>Where your progress is kept</h2><p>The marks you make on this page stay on this device. We do not receive them. Your member record is separate.</p><p><a href="record.html">Open my learning record</a></p><p><button id="clear" class="plain" type="button" hidden>Clear my marks on this device</button></p></section>'''
    nav = [(f'#{k.lower()}', v) for k, v in d['short'].items()] + [('#together', 'Learn together')]
    page('course-space', 'Course space', f'Find {n} courses in one place, choose a preview, guided or full course, and keep your own progress.',
         'Your course space', f'{n} courses in one place. Choose one, start small and keep your own pace.', nav, body)
    return n, full


def partners():
    d = read('data/partner-path.json')
    parts, k = [], 0
    for g in d['groups']:
        li = []
        for s in g['steps']:
            k += 1
            li.append(f'<li><span class="no" aria-hidden="true">{k}</span><div><h3>{E(s["title"])}</h3><p>{E(s["says"])}</p><details><summary>What you give, and what happens if it goes wrong</summary><p><b>You give:</b> {E(s["give"])}</p><p><b>If it goes wrong:</b> {E(s["wrong"])}</p></details></div></li>')
        parts.append(f'<section id="{g["id"]}"><h2>{E(g["title"])}</h2><p>{E(g["lead"])}</p><ol class="path" start="{k - len(li) + 1}">{"".join(li)}</ol></section>')
    areas = ''.join(f'<li><h3>{E(a)}</h3><p>{E(t)}</p></li>' for a, t in d['areas'].items())
    body = f'''<p class="now">The online partner account is still being built. Today you can write to us, and a person will answer.</p>
<section id="offer"><h2>What you can bring</h2><p>We welcome organisations from India, the countries of the Global South and everywhere else. Local law and sanctions checks always apply.</p><ul class="ways">{areas}</ul></section>
{"".join(parts)}
<section id="start"><h2>Start here</h2><p>Tell us who you are, where you work and what you offer. Please do not send bank, identity or passport details.</p><p><a class="go" href="contact.html">Write to us</a></p><p><a href="partner.html">Read about the partner programme</a></p></section>'''
    nav = [('#offer', 'What you bring')] + [(f'#{g["id"]}', g['title']) for g in d['groups']] + [('#start', 'Start here')]
    page('partner-path', 'Partner path', 'See each step for partners, suppliers and channels, from first contact to payment and after-care.',
         'Every step, from hello to thank you', 'For partners, suppliers and channels. See what we ask, what you get and what happens if something goes wrong.', nav, body)
    return k


if __name__ == '__main__':
    print('courses %d, with a full course %d' % courses(), '| partner steps', partners())
