#!/usr/bin/env python3
"""Puts the short courses that are open for sale at the top of site/courses.html.
Edit data/short-courses.json, then run: python3 tools/add_short_courses.py [--check]
Runs after tools/build_courses.py and may be run again: it replaces its own block only."""
import html, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parents[1]
PAGE = R / 'site' / 'courses.html'
START, END = '<!-- short-courses -->', '<!-- /short-courses -->'

def block(data):
    e = html.escape
    out = [START, '<section class="sec " aria-labelledby="short-h"><div class="wrap"><div class="sec-head">',
           f'<p class="kicker">open now</p><h2 id="short-h">{len(data["courses"])} short courses, open now</h2></div><div class="sec-body">',
           f'<p data-note>Learn on your own, on a phone or a computer. {e(data["price"])} for a whole course, before tax, paid once. '
           'Each one ends with a certificate of completion. The course opens on HFL-Pass, our members site.</p>',
           '<ul class="ws-plist cl">']
    for c in data['courses']:
        facts = f'{c["lessons"]} lessons, {e(data["price"])}'
        out.append(f'<li><a href="{e(data["address"] + c["id"])}" data-cover="{e(c["cover"])}" data-tag="{facts}">{e(c["title"])}</a> <small>{facts}</small></li>')
    return ''.join(out) + '</ul></div></div></section>' + END

def apply(page, data):
    page = re.sub(re.escape(START) + '.*?' + re.escape(END), '', page, flags=re.S)
    mark = '<section class="sec " aria-labelledby="ch-h">'
    if page.count(mark) != 1:
        raise SystemExit('courses.html: the place for the short courses was not found')
    return page.replace(mark, block(data) + mark)

if __name__ == '__main__':
    old = PAGE.read_text()
    new = apply(old, json.loads((R / 'data' / 'short-courses.json').read_text()))
    if '--check' in sys.argv:
        sys.exit('courses.html is not up to date' if new != old else 0)
    PAGE.write_text(new)
