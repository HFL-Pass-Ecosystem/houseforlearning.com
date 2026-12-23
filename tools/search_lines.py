"""What search engines and shared links show for each page: one address, one picture, one clear line. Standard library.

Runs on a finished site folder, after everything else has written its pages, and can be run again without harm:
  python3 -I search_lines.py FOLDER https://www.example.com /social.png

For every page that is open to search:
  - a missing canonical address or share picture is added;
  - a line (meta description) that is missing or very short is completed with the first sentences a visitor reads on that
    page, so nothing is said there that the page does not say;
  - pages that share one line, or one title, get their own: the page's heading, or the name of its language.
Nothing a visitor sees on the page changes. Pages marked noindex, pages that only forward and legal pages keep their lines.
"""
import collections
import html
import pathlib
import re
import sys

FROZEN = {'family-story'}  # pages nobody may touch, not even their head, without the founder's word
SHORTEST, LONGEST = 50, 160
CLOSED = re.compile(r'<meta name="robots" content="[^"]*noindex|http-equiv="refresh"', re.I)
LEGAL = re.compile(r'(^|/)(terms|privacy|cookies|legal|data-protection)\b')
DROP = re.compile(r'<(script|style|nav|form|svg|table|aside|dialog|header|footer|button|select)\b.*?</\1>', re.S | re.I)
# Prices, breadcrumbs, planning notes and draft notes do not describe a page.
NOT_A_LINE = re.compile(r'[$€₹{}\[\]→…]|\b(AED|USD|INR|CAD)\b|^Home\b| / |\bdraft|not in force|\bwave \d|^Level \d|^No \w+ (is|are) |\bnot yet\b|\bfor now\b', re.I)
PLANNING = re.compile(r'^(\w+) app, wave \d+, [^.]*$')
LINES = {'energy/index.html': 'Learn, earn and trade in power and energy: short guides, field guides, working calculators and ten '
                              'pathways from learner to team leader.'}
LANGUAGES = {'ar': 'العربية', 'bn': 'বাংলা', 'es': 'Español', 'fr': 'Français', 'hi': 'हिन्दी', 'id': 'Bahasa Indonesia',
             'ml': 'മലയാളം', 'pt': 'Português', 'ru': 'Русский', 'sw': 'Kiswahili', 'ta': 'தமிழ்', 'te': 'తెలుగు',
             'tr': 'Türkçe', 'ur': 'اردو', 'vi': 'Tiếng Việt', 'zh': '中文', 'ja': '日本語', 'de': 'Deutsch', 'mr': 'मराठी',
             'gu': 'ગુજરાતી', 'kn': 'ಕನ್ನಡ', 'pa': 'ਪੰਜਾਬੀ', 'fa': 'فارسی', 'ko': '한국어', 'it': 'Italiano', 'th': 'ไทย'}


def plain(fragment):
    return re.sub(r'\s+([.,;:!?])', r'\1', html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', fragment)))).strip()


def shorten(text):
    if len(text) <= LONGEST:
        return text
    stop = max(text.rfind(mark, 0, LONGEST) for mark in ('. ', '? ', '! ', '। ', '。', '۔ '))
    if stop >= SHORTEST:
        return text[:stop + 1].strip()
    cut = text.rfind(' ', 0, LONGEST - 1)
    return re.sub(r'[\s,;:.–-]+$', '', text[:cut if cut > 0 else LONGEST - 1]) + '…'


def paragraphs(page):
    main = re.search(r'<main\b.*?</main>', page, re.S)
    seen = []
    for p in re.findall(r'<p\b[^>]*>(.*?)</p>', DROP.sub(' ', main.group(0) if main else page), re.S):
        t = plain(p)
        if len(t) >= 40 and t[-1] in '.!?।。۔' and t not in seen and not NOT_A_LINE.search(t):
            seen.append(t)
    return seen


def heading(page):
    m = re.search(r'<h1\b[^>]*>(.*?)</h1>', page, re.S)
    return plain(m.group(1)) if m else ''


def described(line, page):
    """The page's own line, completed from the page when it is too short."""
    planning = PLANNING.match(line)
    if planning:
        kind = planning.group(1).lower()
        return shorten(f'{heading(page)}: {"an" if kind[0] in "aeiou" else "a"} {kind} app in our app marketplace. '
                       'See what it is for, the roles around it and your next step.')
    if len(line) >= SHORTEST:
        return line
    if line.rstrip('.') in (heading(page), title_of(page).split(' | ')[0]):
        line = ''  # only repeats the title
    out = line and line + ('' if line[-1] in '.!?।。۔' else '.')
    for t in paragraphs(page):
        if line and t.startswith(line.rstrip('.')):
            out = ''
        joined = (out + ' ' + t).strip()
        if out and len(joined) > LONGEST and len(out) >= SHORTEST:
            break
        out = joined
        if len(out) >= 90 or '<html lang="en' not in page:
            break
    return shorten(out)


def title_of(page):
    m = re.search(r'<title>(.*?)</title>', page, re.S)
    return plain(m.group(1)) if m else ''


def line_of(page):
    m = re.search(r'<meta name="description" content="([^"]*)"', page)
    return html.unescape(m.group(1)).strip() if m else ''


def put(page, kind, name, value):
    """Sets one meta tag in the head; adds it after the title when the page has none."""
    tag = f'<meta {kind}="{name}" content="{html.escape(value)}">'
    find = rf'<meta {kind}="{re.escape(name)}" content="[^"]*"\s*/?>'
    if re.search(find, page):
        return re.sub(find, lambda m: tag, page, count=1)
    return page.replace('</title>', '</title>' + tag, 1)


def run(folder, site, picture):
    root, site = pathlib.Path(folder), site.rstrip('/')
    pages = {}
    for f in sorted(root.rglob('*.html')):
        if FROZEN & set(f.relative_to(root).parts):
            continue
        text = f.read_bytes().decode('utf-8')
        if '</title>' in text and not CLOSED.search(text) and f.name not in ('404.html', 'offline.html'):
            pages[f] = text
    before = dict(pages)
    old_line = {f: line_of(t) for f, t in pages.items()}
    line = {f: (old_line[f] if LEGAL.search(f.relative_to(root).as_posix()) else described(old_line[f], t)) or old_line[f]
            for f, t in pages.items()}
    line.update({f: LINES[f.relative_to(root).as_posix()] for f in pages
                 if f.relative_to(root).as_posix() in LINES and not old_line[f]})
    shared = collections.Counter(line.values())
    names = collections.Counter(title_of(t) for t in pages.values())
    for f, text in pages.items():
        rel = f.relative_to(root).as_posix()
        head = heading(text)
        if shared[line[f]] > 1 and line[f] and head and not LEGAL.search(rel) and not line[f].startswith(head):
            line[f] = shorten(f'{head}: {line[f]}')
        title = title_of(text)
        lang = (re.search(r'<html[^>]*\blang="([a-z]{2})', text) or ['', ''])[1]
        if names[title] > 1 and lang in LANGUAGES and ' | ' in title:
            first, last = title.rsplit(' | ', 1)
            new = f'{first} | {LANGUAGES[lang]} | {last}'
            text = text.replace(re.search(r'<title>.*?</title>', text, re.S).group(0), f'<title>{html.escape(new, quote=False)}</title>', 1)
            for kind, name in (('property', 'og:title'), ('name', 'twitter:title')):
                if f'{kind}="{name}"' in text:
                    text = put(text, kind, name, new)
        if line[f] and line[f] != old_line[f]:
            text = put(text, 'name', 'description', line[f])
            for kind, name in (('property', 'og:description'), ('name', 'twitter:description')):
                if f'{kind}="{name}"' in text:
                    text = put(text, kind, name, line[f])
        if 'rel="canonical"' not in text:
            address = f'{site}/' + re.sub(r'(^|/)index\.html$', r'\1', rel)
            text = text.replace('</title>', f'</title><link rel="canonical" href="{address}">', 1)
        if 'property="og:image"' not in text:
            text = put(text, 'property', 'og:image', site + picture)
        pages[f] = text
    changed = [f for f in pages if pages[f] != before[f]]
    for f in changed:
        f.write_bytes(pages[f].encode('utf-8'))
    print(f'search lines: {len(changed)} of {len(pages)} open pages completed')
    return changed


if __name__ == '__main__':
    run(*sys.argv[1:4])
