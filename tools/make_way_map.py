#!/usr/bin/env python3
"""Find my way, House for Learning member area (site/member-home/way/).

  python3 tools/make_way_map.py           write way-map.js from the real menu and links, and put the two way files on every member page
  python3 tools/make_way_map.py --check   only check: fails when the map or a page is out of date, or a step has no page

Run it after adding a menu line, a tool or a link in the member area. The processes and their words are in way-data.json."""
import html, json, os, re, sys

HOME = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site', 'member-home')
BASE = '/member-home/'
TAGS = '<link rel="stylesheet" href="/member-home/way/way.css"><script src="/member-home/way/way-map.js" defer></script><script src="/member-home/way/way.js" defer></script>'
OLD = re.compile(r'\n?<link rel="stylesheet" href="/member-home/way/way\.css">.*?way/way\.js" defer></script>')
read = lambda *p: open(os.path.join(HOME, *p), encoding='utf-8').read()


def build():
    """pages: {address: {n: name, l: {address: words to press}}}; a screen of the member home is #name after its address."""
    js = read('home.js')
    menu = {}
    for key, name in re.findall(r"\['([a-z]+)','[^']+','([^']+)'(?:,\d+)?\]", js[js.index('var MENU=['):js.index('var SYSTEMS=')]):
        if key != 'out':  # signing out is not a place
            menu.setdefault(BASE if key == 'home' else BASE + ('tools/karma/' if key == 'karma' else '#/' + key), name)
    names = dict(re.findall(r"^ ([a-z]+):\{t:'([^']+)'", js, re.M))
    pages = {p: {'n': names.get(p.split('#/')[-1], n), 'l': {}} for p, n in menu.items() if 'tools/' not in p}
    pages[BASE]['n'] = 'Member home'
    pages[BASE + '#/tools']['n'] = 'Tools (from the menu)'
    opens = re.search(r'href="tools/">([^<]+)</a>', js)
    if opens:
        pages[BASE + '#/tools']['l'][BASE + 'tools/'] = opens.group(1)
    hub = read('tools', 'index.html')
    pages[BASE + 'tools/'] = {'n': 'All tools', 'l': {BASE: 'Member home'}}
    for tag, name, href in re.findall(r'<li class="hub-card"><span class="hub-tag">([^<]+)</span><h2>([^<]+)</h2>.*?<a class="hub-open" href="([^"]+)/index\.html"', hub):
        if tag == 'Staff only':  # does not open for a member, so it is on no map and no way
            continue
        p, name = BASE + 'tools/' + href + '/', html.unescape(name)
        pages[BASE + 'tools/']['l'][p] = name
        pages[p] = {'n': name, 'l': {BASE + 'tools/': 'Tools'} if '_hub/bar.js' in read('tools', href, 'index.html') else {}}
    return {'menu': menu, 'pages': pages, 'data': json.loads(read('way', 'way-data.json'))}


def files(m):
    return ['index.html', 'way/index.html'] + [p[len(BASE):] + 'index.html' for p in m['pages'] if '#' not in p and p != BASE]


def problems(m):
    out, d, seen = [], m['data'], set()
    for a in [a for p in d['processes'] for s in p['steps'] for a in s['at']]:
        if BASE + a not in m['pages']:
            out.append('a step names a page that is not there: ' + a)
    for z in d['zones']:
        for a in z['at']:
            if BASE + a not in m['pages'] or a in seen:
                out.append('an area names a page that is not there, or twice: ' + a)
            seen.add(a)
    out += ['this page is in no area of the map: ' + p for p in m['pages'] if p[len(BASE):] not in seen]
    # every page can be reached from the home, and the home from every page
    for start in m['pages']:
        got, todo = {start}, [start]
        while todo:
            p = todo.pop()
            for q in list(m['pages'][p]['l']) + (list(m['menu']) if p == BASE or '#' in p else []):
                if q not in got:
                    got.add(q); todo.append(q)
        if start == BASE:
            out += ['no way from the home to ' + p for p in m['pages'] if p not in got]
        elif BASE not in got:
            out.append('no way back to the home from ' + start)
    return out


def main():
    check, m = '--check' in sys.argv, build()
    bad = problems(m)
    want = {'way/way-map.js': '// Made by tools/make_way_map.py from the real menu and links. Do not edit.\nwindow.HFL_WAY=' + json.dumps(m, ensure_ascii=False, separators=(',', ':')) + ';\n'}
    for f in files(m):
        t = OLD.sub('', read(*f.split('/')))
        want[f] = re.sub(r'(<title>.*?</title>)', lambda x: x.group(1) + '\n' + TAGS, t, count=1, flags=re.S)
    for f, t in want.items():
        path = os.path.join(HOME, f)
        if not os.path.exists(path) or open(path, encoding='utf-8').read() != t:
            if check:
                bad.append('out of date: ' + f)
            else:
                with open(path, 'w', encoding='utf-8') as out:
                    out.write(t)
    print('\n'.join(bad) or 'Find my way: %d pages, %d in the menu, all in order' % (len(m['pages']), len(m['menu'])))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
