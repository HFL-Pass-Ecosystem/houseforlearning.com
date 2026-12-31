#!/usr/bin/env python3
"""Opens the pathway courses that are written in full: what each lesson teaches and, where the text needs no
specialist reader, the whole first lesson, free to read, with its check questions.

Data: data/pathway-lessons.json, made from the course texts by export.py in the project folder. It holds the outline of
every written course and the first lesson of the open ones. This repository is public: the other lessons belong to the
members' area and are never put here.
Run after build_atlas_courses.py, from anywhere:  python3 tools/add_pathway_lessons.py
A second run changes nothing. Nothing that is on the page today is taken away.
"""
import json, pathlib, re, sys
from urllib.parse import quote

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import open_course_parts as parts  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[1]; SITE = ROOT / 'site'
E = parts.e
HEAD = '<!-- pathway-lessons --><link rel="stylesheet" href="assets/open-courses.css"><script src="assets/open-course.js" defer></script>'
OWN = re.compile(r'<!--pl-->.*?<!--/pl-->', re.S)   # everything this tool puts into the body
own = lambda s: f'<!--pl-->{s}<!--/pl-->'
CSS = parts.CSS.replace('var(--oc-card)', 'var(--card,#fff)').replace('var(--line)', 'var(--line,#b9c4d1)') + '''p,li,dd,td{overflow-wrap:break-word}
.sw .oc h3{font-size:20px}.sw .oc-next h2{border-top:0;padding-top:0}.sw-chain ul.oc-aims{margin:6px 0 0;padding-inline-start:20px}
.sw-chain .oc-aims li{counter-increment:none;padding:0;margin:3px 0;background:none}.sw-chain .oc-aims li::before{content:none}
'''
REQUEST_JS = '''/* "Ask for a start date" on a course page: name the course in the message form. The visitor can change every word before sending. */
(function () {
  var name = (new URLSearchParams(location.search).get('course') || '').slice(0, 120);
  var topic = document.getElementById('f-route'), text = document.getElementById('f-details');
  if (!name || !topic || !text || text.value) return;
  topic.value = 'Find a course for me';
  text.value = 'Please send me a start date for this course: ' + name;
})();
'''


def read(name): return (SITE / name).read_text(encoding='utf-8')


def write(name, text):
    f = SITE / name
    if f.exists() and read(name) == text: return 0
    f.write_text(text, encoding='utf-8'); return 1


def once(old, new, text, name):
    if text.count(old) != 1: raise SystemExit(f'{name}: "{old[:50]}" stands {text.count(old)} times, 1 expected')
    return text.replace(old, new)


def address(c): return f'pathway-course-{c["id"]}.html'


def aims(l, cls=''): return f'<ul{cls}>' + ''.join('<li>%s</li>' % parts.txt(x) for x in l['do']) + '</ul>'


def page(c, group):
    name = address(c); t = OWN.sub('', read(name)).replace(HEAD + '\n', '')
    t = once('<!-- course-data -->', HEAD + '\n<!-- course-data -->', t, name)
    start, rest = t.split('<ol class="sw-chain">', 1); chain, rest = rest.split('</ol>', 1)
    lessons = iter(c['lessons'])
    if chain.count('</li>') != len(c['lessons']): raise SystemExit(f'{name}: the page and the text differ in their number of lessons')
    chain = re.sub('</li>', lambda m: own(aims(next(lessons), ' class="oc-aims"')) + '</li>', chain)
    ask = f'<a class="sw-btn" href="contact.html?course={quote(c["title"])}#f-details">Ask for a start date</a>'
    if 'first' in c:
        start = once('<nav class="sw-toc" aria-label="On this page">', own(f'<p><a class="sw-btn" href="#lesson-1">Read lesson 1 now</a></p><p>Lesson 1 is free and open to everyone, no sign-in needed. About {parts.minutes(c["first"])} minutes to read.</p>')
                     + '<nav class="sw-toc" aria-label="On this page">', start, name)
        start = once('<a href="#lessons">Lessons</a>', '<a href="#lessons">Lessons</a>' + own('<a href="#lesson-1">Lesson 1, free</a>'), start, name)
        two = c['lessons'][1]; more = [x for x in group if 'first' in x and x is not c][:3]
        add = (parts.picture(c) + parts.first(c).replace('<h3>What you will be able to do</h3>', '<h3>In this lesson you will</h3>')
               + f'<section class="oc-next"><h2>Well done, that was lesson 1</h2><p>Keep what you wrote for your task: it is the start of your own work record.</p><p><b>Next, lesson 2: {E(two["t"])}</b><br>You will learn to:</p>{aims(two)}<p>{ask}</p>'
               + ('<p><b>More first lessons in this pathway, free to read</b></p><ul>%s</ul>' % ''.join(f'<li><a href="{address(x)}">{E(x["title"])}</a></li>' for x in more) if more else '') + '</section>')
    else:
        add = f'<p>{ask}</p>'
    marks = parts.raw_marks(chain + add)
    if marks: raise SystemExit(f'{name}: a reader would see formatting marks: {marks[:3]}')
    return write(name, start + '<ol class="sw-chain">' + chain + '</ol>' + own(add) + rest)


def main():
    courses = json.loads((ROOT / 'data' / 'pathway-lessons.json').read_text(encoding='utf-8')); groups = {}
    for c in courses: groups.setdefault(c['id'].split('-')[0], []).append(c)
    n = write('assets/open-courses.css', CSS) + write('assets/open-course.js', parts.JS) + write('assets/course-request.js', REQUEST_JS)
    form = read('contact.html')
    if 'assets/course-request.js' not in form: n += write('contact.html', once('</head>', '<script src="assets/course-request.js" defer></script>\n</head>', form, 'contact.html'))
    n += sum(page(c, groups[c['id'].split('-')[0]]) for c in courses)
    print(f'add_pathway_lessons: {len(courses)} courses, {sum("first" in c for c in courses)} with a free first lesson, {n} files written')


if __name__ == '__main__': main()
