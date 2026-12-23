"""The at-a-glance part on top of the privacy page, and the joining part of the terms: the one place for the conditions.

Owner, 23 Dec 2026: people read the conditions once, before they join; the footer of every page links to them; no page repeats them.
The words are in your-data/privacy.html and your-data/terms.html beside this file. apply() puts them between two marks, so it can
run again after any change or after a build. Everything that was on the two pages stays.
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
OPEN, SHUT = '<!-- your-data -->', '<!-- /your-data -->'


def _read(p):
    with open(p, encoding='utf-8', newline='') as f:
        return f.read()


def _put(page, part, css, first, wrap):
    s = _read(page)
    s = re.sub(re.escape(OPEN) + r'.*?' + re.escape(SHUT) + r'\n?', '', s, flags=re.S)
    if css not in s:
        s = s.replace('</head>', '<link rel="stylesheet" href="%s">\n</head>' % css, 1)
    main = s.index('<main')
    end = s.index('</main>', main)
    if first:  # right under the page's title
        at = s.find('</section>', main, end)
        at = at + len('</section>') if at > 0 else s.index('</h1>', main) + len('</h1>')
    else:  # after the page's own text, before the previous and next links
        at = s.find('<nav class="pager"', main, end)
        at = at if at > 0 else end
    s = s[:at] + OPEN + (wrap % part.strip()) + SHUT + '\n' + s[at:]
    with open(page, 'w', encoding='utf-8', newline='') as f:
        f.write(s)


def apply(out, privacy, terms, css, words=None, wrap='<section class="sec" aria-label="In short"><div class="wrap">%s</div></section>', wrap_terms=None):
    """out: the folder of the site. privacy, terms: the two pages. css: the address of your-data.css as those pages write it."""
    words = words or os.path.join(HERE, 'your-data')
    _put(os.path.join(out, privacy), _read(os.path.join(words, 'privacy.html')), css, True, wrap)
    _put(os.path.join(out, terms), _read(os.path.join(words, 'terms.html')), css, False, wrap_terms or wrap)


def before(out, pages, css, terms, privacy):
    """The pages where people sign up or sign in: one line with the two links, above the first button or form. Only a line: the
    conditions themselves stand in the terms and nowhere else."""
    line = ('<p class="yd-first">Before you start, please read our <a href="%s">terms</a> and our <a href="%s">privacy notice</a>. '
            'You say yes once, for your whole membership.</p>' % (terms, privacy))
    for page in pages:
        p = os.path.join(out, page)
        s = _read(p)
        s = re.sub(re.escape(OPEN) + r'.*?' + re.escape(SHUT) + r'\n?', '', s, flags=re.S)
        if css not in s:
            s = s.replace('</head>', '<link rel="stylesheet" href="%s">\n</head>' % css, 1)
        main = s.index('<main')
        at = re.compile(r'<div class="(?:ctas|lx-ctas|acts)"|<div id="vp-box"|<form\b').search(s, main, s.index('</main>', main)).start()
        s = s[:at] + OPEN + line + SHUT + s[at:]
        with open(p, 'w', encoding='utf-8', newline='') as f:
            f.write(s)
