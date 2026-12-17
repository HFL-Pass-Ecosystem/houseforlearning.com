"""Builds site/stories.html and site/story-<id>.html from the page frame of contact.html. Run from the repo root:  python3 tools/make_stories.py
Pictures: site/assets/stories/img. Book texts: site/assets/stories/books. Reader: site/assets/stories/stories.js. FAMILY: HFL."""
import re, html, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / 'site'
sys.path.insert(0, str(ROOT / 'tools'))
from stories_data import SHELVES, STORIES
e = html.escape
T = (SITE / 'contact.html').read_text(encoding='utf-8')
FORMS = 'Read · Listen · Watch · Hybrid'

def frame(title, desc, url, crumbs, main):
    t = T
    t = re.sub(r'<title>.*?</title>', '<title>%s | House for Learning</title>' % e(title), t, 1, flags=re.S)
    t = re.sub(r'(<meta name="description" content=")[^"]*(")', lambda m: m.group(1) + e(desc, True) + m.group(2), t, 1)
    t = re.sub(r'(<link rel="canonical" href=")[^"]*(")', lambda m: m.group(1) + 'https://houseforlearning.com/' + url + m.group(2), t, 1)
    for k in ('og:title', 'twitter:title'):
        t = re.sub(r'(<meta (?:property|name)="%s" content=")[^"]*(")' % k, lambda m: m.group(1) + e(title) + ' | House for Learning' + m.group(2), t, 1)
    for k in ('og:description', 'twitter:description'):
        t = re.sub(r'(<meta (?:property|name)="%s" content=")[^"]*(")' % k, lambda m: m.group(1) + e(desc, True) + m.group(2), t, 1)
    t = re.sub(r'(<meta property="og:url" content=")[^"]*(")', lambda m: m.group(1) + 'https://houseforlearning.com/' + url + m.group(2), t, 1)
    t = re.sub(r'<script type="application/ld\+json">.*?</script>', '', t, flags=re.S)
    t = t.replace('</head>', '<link rel="stylesheet" href="assets/stories/stories.css"><script src="assets/stories/stories.js" defer></script></head>', 1)
    t = re.sub(r'<ol class="crumbs">.*?</ol>', '<ol class="crumbs">%s</ol>' % crumbs, t, 1, flags=re.S)
    t = re.sub(r'<main .*?</main>', lambda m: '<main id="main" tabindex="-1" class="st-pg">%s</main>' % main, t, 1, flags=re.S)
    return t

def pic(sid, n, w, sizes, alt, eager=False):
    return ('<img src="assets/stories/img/%s-%d-%d.webp" srcset="assets/stories/img/%s-%d-720.webp 720w, assets/stories/img/%s-%d-1440.webp 1440w" sizes="%s" alt="%s" width="%d" height="%d"%s decoding="async">'
            % (sid, n, w, sid, n, sid, n, sizes, e(alt), w, w * 9 // 16, '' if eager else ' loading="lazy"'))

SH = {s[0]: s for s in SHELVES}
body = '<h1>Story library</h1><p class="lead">Original stories, fables, comics, film strips and novels, written for House for Learning. Read them, listen to them, watch them, or ask for a printed copy with a code.</p><p>All stories are our own writing. The fables are retold in our own words from very old Indian animal tales.</p>'
for sid, name, about, age in SHELVES:
    body += '<section class="st-shelf" id="%s"><h2>%s</h2><p>%s <span class="st-chip">%s</span></p><div class="st-grid">' % (sid, e(name), e(about), e(age))
    for s in [x for x in STORIES if x[1] == sid]:
        body += ('<div class="st-card"><a href="story-%s.html">%s</a><h3><a href="story-%s.html">%s</a></h3><p>%s</p><p class="st-chip">%s</p></div>'
                 % (s[0], pic(s[0], 1, 720, '(max-width:760px) 100vw, 280px', 'Cover picture for ' + s[2]), s[0], e(s[2]), e(s[3]), FORMS))
    body += '</div></section>'
body += '<div class="st-cta"><a class="btn" href="contact.html?topic=Printed+or+video+edition+of+a+story">Ask for a printed or video edition</a> <a class="btn btn-ghost" href="workplace.html">Offer your work: author, illustrator, narrator</a></div>'
(SITE / 'stories.html').write_text(frame('Story library', 'Original stories, fables, comics, film strips and novels to read, listen to and watch.', 'stories.html',
    '<li><a href="index.html">Home</a></li><li aria-current="page">Story library</li>', body), encoding='utf-8')
for sid, sh, title, about, scenes in STORIES:
    m = ('<p><a href="stories.html#%s">Story library › %s</a></p><h1>%s</h1><p class="lead">%s</p><p class="st-chip">%s · %s</p><figure class="st-hero">%s</figure><div id="story" data-id="%s"></div>'
         % (sh, e(SH[sh][1]), e(title), e(about), e(SH[sh][3]), FORMS, pic(sid, 1, 1440, '(max-width:760px) 100vw, 900px', 'Cover picture for ' + title, True), sid))
    m += '<div class="st-cta"><a class="btn" href="contact.html?topic=%s">Ask for a printed or video edition</a> <a class="btn btn-ghost" href="stories.html">More stories</a></div>' % re.sub(r'\s', '+', 'Edition of ' + title)
    (SITE / ('story-%s.html' % sid)).write_text(frame(title + ' | Story library', about, 'story-%s.html' % sid,
        '<li><a href="index.html">Home</a></li><li><a href="stories.html">Story library</a></li><li aria-current="page">%s</li>' % e(title), m), encoding='utf-8')
print('wrote stories.html and', len(STORIES), 'story pages')
