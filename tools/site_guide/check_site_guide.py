#!/usr/bin/env python3
"""Check the Site guide (site-guide*.js) against the menu that the built pages really have.

The site map and the tour pictures are drawn in the browser from the page's own menu, so they follow the site.
What can go stale is the tour's wording. This check reads the same menu from the HTML and fails when:
  1. a tour step points at a menu entry that no longer exists (the browser would skip that step), or
  2. the menu changed since the tour was last reviewed (compared with the saved outline next to the settings), or
  3. a page is missing the guide's script tag (only with --pages).
After reading the tour text against the new menu, accept the new outline with --accept.

  python3 check_site_guide.py --js SITE/assets/site-guide.js --page SITE/index.html --outline guide-menu.json [--pages SITE] [--accept]
Standard library only. No network."""
import argparse, json, os, re, sys
from html.parser import HTMLParser

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent, self.children, self.text = tag, dict(attrs), parent, [], []

    def classes(self):
        return (self.attrs.get('class') or '').split()

    def all_text(self):
        out = []
        skip = {'count', 'badge', 'sr-only', 'sr', 'visually-hidden'}
        def go(n):
            for c in n.children:
                if isinstance(c, str):
                    out.append(c)
                elif not (skip & set(c.classes()) or 'data-count' in c.attrs):
                    go(c)
        go(self)
        return ' '.join(' '.join(out).split())

    def elements(self):
        return [c for c in self.children if isinstance(c, Node)]

    def descendants(self):
        for c in self.elements():
            yield c
            yield from c.descendants()


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node('#root', [], None)
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.cur)
        self.cur.children.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.cur.children.append(Node(tag, attrs, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not None and n.tag != tag:
            n = n.parent
        if n is not None and n.parent is not None:
            self.cur = n.parent

    def handle_data(self, data):
        if self.cur.tag not in ('script', 'style'):
            self.cur.children.append(data)


def parse(path):
    t = Tree()
    t.feed(open(path, encoding='utf-8', errors='replace').read())
    return t.root


SIMPLE = re.compile(r'^(?P<tag>[a-z0-9]+)?(?P<rest>(?:[#.][\w-]+|\[[^\]]+\])*)$', re.I)


def match_simple(n, sel):
    m = SIMPLE.match(sel)
    if not m:
        return False
    if m.group('tag') and n.tag != m.group('tag').lower():
        return False
    for part in re.findall(r'[#.][\w-]+|\[[^\]]+\]', m.group('rest')):
        if part[0] == '#' and n.attrs.get('id') != part[1:]:
            return False
        if part[0] == '.' and part[1:] not in n.classes():
            return False
        if part[0] == '[':
            k, _, v = part[1:-1].partition('=')
            v = v.strip('"\'')
            if k not in n.attrs or (v and n.attrs.get(k) != v):
                return False
    return True


def select(root, selector):
    out = []
    for sel in [s.strip() for s in selector.split(',') if s.strip()]:
        parts = sel.split()
        for n in root.descendants():
            if not match_simple(n, parts[-1]):
                continue
            p, i = n.parent, len(parts) - 2
            while i >= 0 and p is not None:
                if match_simple(p, parts[i]):
                    i -= 1
                p = p.parent
            if i < 0 and n not in out:
                out.append(n)
    return out


def label(n):
    t = n.all_text() or n.attrs.get('aria-label') or n.attrs.get('title') or ''
    t = re.sub(r'[▾▼›»→←]', ' ', t)
    return ' '.join(t.split())


def is_trigger(e):
    if 'data-lang-toggle' in e.attrs or 'data-menu-toggle' in e.attrs:
        return False
    sib = e.parent.elements()
    i = sib.index(e)
    nxt = sib[i + 1] if i + 1 < len(sib) else None
    if nxt is None or nxt.tag == 'a' or not any(d.tag == 'a' for d in nxt.descendants()):
        return False
    return e.tag == 'summary' or (e.tag == 'button' and ('aria-expanded' in e.attrs or 'aria-haspopup' in e.attrs or re.search(r'dd|sub|more|drop', e.attrs.get('class') or '', re.I)))


def heading(a, stop):
    p = a
    while p is not None and p is not stop:
        sib = p.parent.elements() if p.parent else []
        i = sib.index(p) if p in sib else -1
        s = sib[i - 1] if i > 0 else None
        if s is not None and s.tag in ('p', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b') and not any(d.tag == 'a' for d in s.descendants()):
            return label(s)
        p = p.parent
    return ''


def link(a, extra=False):
    cls = (a.attrs.get('class') or '') + ' ' + (a.parent.attrs.get('class') or '' if a.parent else '')
    return {'type': 'link', 'label': label(a), 'href': a.attrs.get('href') or '', 'action': extra or bool(re.search(r'\bbtn\b|button|cta', cls))}


def walk(node, out):
    for c in node.elements():
        if c.tag == 'a':
            if label(c):
                out.append(link(c))
            continue
        if 'data-lang-toggle' in c.attrs or ('lang' in c.classes() and c.tag in ('select', 'button')):
            out.append({'type': 'lang', 'label': 'Language'})
            continue
        if c.tag in ('input', 'label', 'select', 'script', 'style', 'svg'):
            continue
        trig = next((x for x in c.elements() if is_trigger(x)), None)
        if trig is not None and any(d.tag == 'a' for d in c.descendants()):
            cols, by, seen = [], {}, set()
            for a in [d for d in c.descendants() if d.tag == 'a']:
                if not label(a) or a.attrs.get('href') in seen:
                    continue
                seen.add(a.attrs.get('href'))
                h = heading(a, c)
                if h not in by:
                    by[h] = {'h': h, 'links': []}
                    cols.append(by[h])
                by[h]['links'].append(link(a))
            out.append({'type': 'group', 'label': label(trig), 'cols': cols})
            continue
        walk(c, out)


def read_menu(root, cfg):
    nav = None
    for s in (cfg.get('nav') or 'nav[aria-label="Main"]').split(','):
        found = select(root, s.strip())
        if found:
            nav = found[0]
            break
    items = []
    if nav is not None:
        walk(nav, items)
    for s in cfg.get('extra') or []:
        for e in select(root, s):
            p, inside = e, False
            while p is not None:
                if p is nav:
                    inside = True
                p = p.parent
            if inside:
                continue
            got = []
            if e.tag == 'a':
                if label(e):
                    got.append(link(e, True))
            else:
                walk(e, got)
            for g in got:
                if g['type'] == 'link':
                    g['action'] = True
                if not any(x.get('href') and x.get('href') == g.get('href') for x in items):
                    items.append(g)
    foot = []
    for f in select(root, cfg.get('footer') or 'footer nav, footer .foot-col, footer .cols, footer .flinks'):
        for a in [d for d in f.descendants() if d.tag == 'a']:
            if label(a) and not any(x['href'] == a.attrs.get('href') for x in foot):
                foot.append(link(a))
    search = select(root, cfg.get('search') or 'form[role="search"], header a[href*="search"]')
    if not search:
        search = [n for n in select(root, 'header a') if 'search' in (n.attrs.get('href') or '')]
    return {
        'nav': nav is not None,
        'main': [i for i in items if i['type'] == 'group' or (i['type'] == 'link' and not i['action'])],
        'actions': [i for i in items if i['type'] == 'link' and i['action']],
        'lang': any(i['type'] == 'lang' for i in items) or bool(select(root, '[data-lang-toggle]')),
        'foot': foot,
        'trail': bool(select(root, cfg.get('trail') or '.trail, .navstrip, [data-hist], [data-nav="back"]')),
        'crumbs': bool(select(root, 'nav[aria-label="You are here"], nav[aria-label="Breadcrumb"], .crumbs')),
        'search': bool(search),
    }


def norm(s):
    return ' '.join(str(s or '').lower().replace('&amp;', '&').split())


def href_eq(a, want):
    a2 = re.sub(r'^(\./|/|(\.\./)+)', '', norm(a))
    w2 = re.sub(r'^(\./|/)', '', norm(want))
    return a2 == w2 or a2.rstrip('/') == w2.rstrip('/') or a2 in (w2 + 'index.html', w2 + '/index.html')


def resolves(key, m, cfg):
    if key in ('intro', 'end', '', None):
        return True
    k, _, v = key.partition(':')
    if k == 'menu':
        return bool(m['main'])
    if k in ('group', 'item'):
        return any(norm(i['label']) == norm(v) or norm(i['label']).startswith(norm(v)) for i in m['main'])
    if k == 'href':
        links = [i for i in m['main'] if i['type'] == 'link'] + m['actions']
        for g in m['main']:
            if g['type'] == 'group':
                for c in g['cols']:
                    links += c['links']
        return any(href_eq(l['href'], v) for l in links)
    if k in ('lang', 'trail', 'crumbs', 'search'):
        return bool(m[k])
    if k == 'footer':
        return bool(m['foot'])
    if k in ('assistant', 'guide'):
        return True  # added by scripts; the browser skips the assistant step when a page has none
    return False


def outline(m):
    out = []
    for i in m['main']:
        if i['type'] == 'link':
            out.append('%s -> %s' % (i['label'], i['href']))
        else:
            for c in i['cols']:
                for l in c['links']:
                    out.append('%s%s > %s -> %s' % (i['label'], (' > ' + c['h']) if c['h'] else '', l['label'], l['href']))
    for a in m['actions']:
        out.append('[button] %s -> %s' % (a['label'], a['href']))
    return out


def config_from(js_path):
    s = open(js_path, encoding='utf-8').read()
    m = re.search(r'/\*SG-CONFIG\*/(.*?)/\*SG-END\*/', s, re.S)
    if not m:
        sys.exit('No SG-CONFIG block in %s' % js_path)
    return json.loads(m.group(1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--js', required=True, help='the site-guide*.js file the pages load')
    ap.add_argument('--page', required=True, help='a built page whose menu is the site menu (usually the home page)')
    ap.add_argument('--outline', required=True, help='saved menu outline the tour was last reviewed against')
    ap.add_argument('--pages', help='folder of built pages that must all load the guide')
    ap.add_argument('--tag', default='site-guide', help='text that marks the guide script tag in a page')
    ap.add_argument('--skip', default='', help='regular expression of page paths that need no guide')
    ap.add_argument('--accept', action='store_true', help='save the current menu outline as reviewed')
    a = ap.parse_args()
    cfg = config_from(a.js)
    m = read_menu(parse(a.page), cfg)
    problems = []
    if not m['nav']:
        problems.append('The menu (%s) was not found on %s.' % (cfg.get('nav'), a.page))
    for st in cfg.get('steps', []):
        if not resolves(st.get('k'), m, cfg):
            problems.append('Tour step "%s" points at %s, which is no longer in the menu. Browsers skip it; update the step.' % (st.get('t'), st.get('k')))
    for w in cfg.get('ways', []):
        for x in w.get('links', []):
            h = x if isinstance(x, str) else x.get('href')
            if isinstance(x, dict) and x.get('label'):
                continue
            if not resolves('href:' + h, m, cfg):
                problems.append('"%s" links to %s, which is no longer in the menu. Browsers leave it out; update the link.' % (w.get('t'), h))
    now = outline(m)
    if a.accept:
        json.dump(now, open(a.outline, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('Saved the reviewed menu outline (%d entries) to %s' % (len(now), a.outline))
    elif os.path.exists(a.outline):
        old = json.load(open(a.outline, encoding='utf-8'))
        if old != now:
            add = [x for x in now if x not in old]
            gone = [x for x in old if x not in now]
            problems.append('The menu changed since the tour was last reviewed (%d added, %d removed). The site map and the tour pictures follow the menu by themselves; '
                            'read the tour text in the settings, then run this check again with --accept.' % (len(add), len(gone)))
            problems += ['    + ' + x for x in add[:20]] + ['    - ' + x for x in gone[:20]]
    else:
        problems.append('No reviewed menu outline yet at %s. Run with --accept once the tour text is right.' % a.outline)
    if a.pages:
        miss = []
        for dp, _, fs in os.walk(a.pages):
            for f in fs:
                if f.endswith('.html'):
                    p = os.path.join(dp, f)
                    rel = os.path.relpath(p, a.pages).replace(os.sep, '/')
                    if a.skip and re.search(a.skip, rel):
                        continue
                    s = open(p, encoding='utf-8', errors='replace').read()
                    if '</body>' in s and a.tag not in s:
                        miss.append(rel)
        if miss:
            problems.append('%d page(s) do not load the guide, for example: %s' % (len(miss), ', '.join(sorted(miss)[:8])))
    if problems:
        print('Site guide check (%s):' % cfg.get('name'))
        print('\n'.join('  ' + p for p in problems))
        sys.exit(1)
    print('Site guide check (%s): %d tour steps match the menu; menu unchanged since review.' % (cfg.get('name'), len(cfg.get('steps', []))))


if __name__ == '__main__':
    main()
