#!/usr/bin/env python3
"""One full page for each of the 70 sectors: site/sector-world-<slug>.html, and a link to it from site/sector-worlds.html.
Run from the repo root:  python3 tools/build_sector_worlds70.py   (idempotent and deterministic)
Reads:
  site/assets/worlds/sectors70.json      the 70 sectors and their ten families (name, tour text)
  data/sectors70-content.txt             our own words per sector: the work, value chain, ladder, measures, care, first task
  site/sector-worlds.html                which course and career pathways each sector shows (kept as the single mapping)
  site/assets/pathways/pathways-v2.json  the pathways and their courses (title, level, hours, outcomes)
  site/assets/course-index.json          finished course pages, matched to a sector by the keywords in the content file
Each page carries its own title, description, canonical address, share tags and structured data
(BreadcrumbList, ItemList of pathways, FAQPage). No prices and no dates are written."""
import html, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[1]; SITE = ROOT / 'site'; BASE = 'https://houseforlearning.com/'
E = lambda s: html.escape(str(s), quote=True)
LEVELS = ['Foundation', 'Diploma', 'Advanced', 'Professional']
FULL = ('learn-flagship-gl-', 'learn-flagship-in-', 'learn-flagship-ae-', 'learn-flagship-eu-', 'learn-flagship-sg-',
        'learn-flagship-au-', 'learn-flagship-nl-', 'learn-ca-', 'learn-brazil-', 'learn-ent-')

def slug(name):
    return re.sub(r'-+', '-', re.sub(r'[^a-z0-9]+', '-', name.lower().replace('&', 'and'))).strip('-')

def load():
    d = json.load(open(SITE / 'assets/worlds/sectors70.json', encoding='utf-8'))
    fams = d['families']; secs = {s['n']: s for s in d['sectors']}
    content = {}
    for line in open(ROOT / 'data/sectors70-content.txt', encoding='utf-8'):
        line = line.rstrip('\n')
        if not line or line.startswith('#'): continue
        n, what, chain, roles, measures, care, task, kw = line.split('|')
        content[int(n)] = dict(what=what, chain=chain.split(';'), roles=roles.split(';'), measures=measures.split(';'),
                               care=care.split(';'), task=task, kw=[k.strip().lower() for k in kw.split(',') if k.strip()])
    assert sorted(content) == sorted(secs) == list(range(1, 71)), 'content file and sectors70.json must both hold sectors 1 to 70'
    for c in content.values():
        assert len(c['chain']) == 6 and len(c['roles']) == 7 and len(c['measures']) == 4 and len(c['care']) == 3
    worlds = (SITE / 'sector-worlds.html').read_text(encoding='utf-8')
    paths = {p['code']: p for p in json.load(open(SITE / 'assets/pathways/pathways-v2.json', encoding='utf-8'))['pathways']}
    mapping = {}
    for n, body in re.findall(r'<article id="sector-(\d+)">(.*?)</article>', worlds, re.S):
        mapping[int(n)] = [paths[c] for c in re.findall(r'pathways-atlas\.html\?sector=S\d+#(P\d+)"', body)]
    full = {}
    for x in json.load(open(SITE / 'assets/course-index.json', encoding='utf-8')):
        c = x['c']
        if c.startswith(FULL) and (SITE / c).exists():
            t = x['t'].strip()
            if t.lower() not in full or FULL.index(next(p for p in FULL if c.startswith(p))) < full[t.lower()][2]:
                full[t.lower()] = (t, c, FULL.index(next(p for p in FULL if c.startswith(p))))
    return fams, secs, content, mapping, full

def matched(kws, full, limit=12):
    out = []
    for key in sorted(full):
        t, c, rank = full[key]
        if any(re.search(r'\b' + re.escape(k) + (r'\b' if len(k) <= 3 else ''), key) for k in kws):
            out.append((rank, t, c))
    out.sort()
    return [(t, c) for _, t, c in out[:limit]]

def ul(items, tag='ul', cls=''):
    return f'<{tag}{" class=" + chr(34) + cls + chr(34) if cls else ""}>' + ''.join(f'<li>{E(i)}</li>' for i in items) + f'</{tag}>'

def pathway_block(p):
    lad = ' &rarr; '.join(E(x) for x in p['ladder'])
    by = {}
    for c in p['courses']: by.setdefault(c['level'], []).append(c)
    rows = []
    for lv in LEVELS:
        if lv not in by: continue
        rows.append(f'<h4>{lv} courses ({len(by[lv])})</h4><ul class="sw-courses">' + ''.join(
            f'<li><b>{("<a href=" + chr(34) + E(c["page"]) + chr(34) + ">" + E(c["title"]) + "</a>") if c.get("page") else E(c["title"])}</b> <span>{c["hours"]} h</span><br>{E("; ".join(c["outcomes"]))}.</li>' for c in by[lv]) + '</ul>')
    return (f'<section class="sw-path" id="{p["code"]}"><h3>{E(p["name"])}</h3>'
            f'<p>Career ladder: {lad}. {p["course_count"]} courses, {p["hours"]} learning hours. '
            f'The first trade it prepares you for: {E(p["trade"])}.</p>'
            f'<details><summary>See all {p["course_count"]} courses and what you can do after each</summary>{"".join(rows)}</details>'
            f'<p><a href="pathways-atlas.html?sector={p["sector_code"]}">Open the pathway atlas for this group of pathways</a></p></section>')

def faqs(s, c, ps, courses):
    name = s['name']
    q = [(f'What jobs are there in {name.lower()}?',
          'The career ladder has seven levels: ' + ', '.join(f'{r} (level {i + 1})' for i, r in enumerate(c['roles'])) + '.')]
    if ps:
        firsts = [x['title'] for p in ps for x in p['courses'] if x['level'] == 'Foundation'][:4]
        total = sum(p['course_count'] for p in ps); hours = sum(p['hours'] for p in ps)
        q.append((f'Which courses start a career in {name.lower()}?',
                  'Start with the Foundation courses of the ' + ' and '.join(p['name'] for p in ps) + ' pathways'
                  + (': ' + '; '.join(firsts) + '.' if firsts else '.')))
        q.append((f'How much study does the {name.lower()} sector take?',
                  f'The {len(ps)} pathways on this page hold {total} courses and {hours} learning hours in all. '
                  'You take them one course at a time, from Foundation upwards, at your own pace.'))
    q.append((f'How is good work measured in {name.lower()}?', 'Four measures are used most: ' + '; '.join(m[0].lower() + m[1:] for m in c['measures']) + '.'))
    q.append((f'What can I do this week to begin?', c['task']))
    return q

def page(n, fams, secs, content, mapping, full, slugs):
    s, c, ps = secs[n], content[n], mapping.get(n, [])
    name = s['name']; fam = fams[(n - 1) // 7]; f = slugs[n]; url = BASE + f
    courses = matched(c['kw'], full)
    title = next((t for t in (f'{name}: career ladder and all courses | House for Learning', f'{name}: career ladder and all courses | HFL',
                              f'{name}: career ladder, courses | HFL', f'{name}: all courses | HFL') if len(t) <= 70), f'{name} | HFL')
    total = sum(p['course_count'] for p in ps)
    first = c['what'].split('. ')[0].rstrip('.') + '.'
    tail = f' Career ladder, {total} courses and a first task.'
    desc = first + tail if len(first + tail) <= 160 else (first if len(first) <= 160 else
           f'{name}: the work, the value chain, a seven-level career ladder, {total} courses in {len(ps)} pathways and a first task.')
    qa = faqs(s, c, ps, courses)
    sibs = [m for m in range((n - 1) // 7 * 7 + 1, (n - 1) // 7 * 7 + 8) if m != n]
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': BASE},
            {'@type': 'ListItem', 'position': 2, 'name': '70 sector worlds', 'item': BASE + 'sector-worlds.html'},
            {'@type': 'ListItem', 'position': 3, 'name': name, 'item': url}]},
        {'@type': 'ItemList', 'name': f'Course and career pathways in {name}', 'itemListElement': [
            {'@type': 'ListItem', 'position': i + 1, 'name': p['name'], 'url': url + '#' + p['code']} for i, p in enumerate(ps)]},
        {'@type': 'FAQPage', 'mainEntity': [
            {'@type': 'Question', 'name': a, 'acceptedAnswer': {'@type': 'Answer', 'text': b}} for a, b in qa]}]}
    main = [
        f'<nav class="sw-crumb" aria-label="You are here"><a href="index.html">Home</a> &rsaquo; <a href="sector-worlds.html">70 sector worlds</a> &rsaquo; <span>{E(name)}</span></nav>',
        f'<p class="sw-kicker">{E(fam)} &middot; sector {n} of 70</p><h1>{E(name)}: career ladder and all courses</h1><p class="sw-lead">{E(c["what"])}</p>'
        f'<p>New to this sector? <a href="sector-{f[len("sector-world-"):]}">Read the sector guide: the work, tools, standards and first jobs</a>.</p>',
        '<nav class="sw-toc" aria-label="On this page"><a href="#flow">How the work flows</a><a href="#ladder">Career ladder</a>'
        '<a href="#pathways">Courses</a><a href="#measures">Measures</a><a href="#care">Care</a><a href="#task">First task</a><a href="#questions">Questions</a></nav>',
        f'<h2 id="flow">How the work flows</h2><p>Every job in this sector sits at one of six steps. Knowing the whole chain shows you who depends on your work and whose work you depend on.</p>{ul(c["chain"], "ol", "sw-chain")}',
        '<h2 id="ladder">Career ladder, level 1 to level 7</h2><p>You can enter at level 1 with no experience. Each level adds responsibility: first for your own task, then for a team, then for a site or a business.</p>'
        '<ol class="sw-ladder">' + ''.join(f'<li><span>Level {i + 1}</span> {E(r)}</li>' for i, r in enumerate(c['roles'])) + '</ol>',
        f'<h2 id="pathways">Course and career pathways</h2>' + (
            f'<p>{len(ps)} pathways lead into this sector. Each one is a ladder of roles with its own courses, from Foundation upwards.</p>' + ''.join(pathway_block(p) for p in ps)
            if ps else ''),
    ]
    if courses:
        main.append('<h3 id="full">Full courses to read now</h3><p>These courses are written out in full, with modules, worked examples and a check at the end.</p><ul class="sw-full">'
                    + ''.join(f'<li><a href="{E(u)}">{E(t)}</a></li>' for t, u in courses) + '</ul>')
    main += [
        f'<h2 id="measures">What good work is measured by</h2>{ul(c["measures"])}',
        f'<h2 id="care">Working safely and correctly</h2>{ul(c["care"])}',
        f'<h2 id="task">Your first task this week</h2><p class="sw-task">{E(c["task"])}</p>',
        f'<h2 id="inside">Inside this world</h2><p>{E(s["say"])}</p><p>{E(s["scene"])}</p>'
        f'<p><b>Connected and automated:</b> {E(s["i4"])}</p><p><b>People in charge:</b> {E(s["i5"])}</p>'
        f'<p><a href="sector-worlds.html#sector-{n}">Step inside this world in 3D</a></p>',
        '<h2 id="questions">Common questions</h2>' + ''.join(f'<details class="sw-q"><summary>{E(a)}</summary><p>{E(b)}</p></details>' for a, b in qa),
        f'<h2 id="related">More in {E(fam.lower())}</h2><ul class="sw-rel">' + ''.join(
            f'<li><a href="{slugs[m]}">{E(secs[m]["name"])}</a></li>' for m in sibs) + '<li><a href="sector-worlds.html">All 70 sector worlds</a></li></ul>',
        '<p class="sw-cta"><a class="sw-btn" href="join.html">Join</a> <a class="sw-btn ghost" href="catalogue.html">All courses</a> <a class="sw-btn ghost" href="contact.html">Talk to us</a></p>',
    ]
    return f, f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="messages-api" content="/api/messages">
<meta name="contact-url" content="contact.html">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="House for Learning">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:locale" content="en_GB">
<link rel="icon" href="assets/brand/favicon.ico" sizes="any">
<meta name="assist-bottom" content="20">
<link rel="stylesheet" href="assets/welcome.css">
<link rel="stylesheet" href="assets/hearyou/hearyou.css"><link rel="stylesheet" href="assets/hearyou/theme.css">
<script src="assets/hearyou/settings.js" defer></script>
<script src="assets/hearyou/hearyou.js" defer></script>
<script src="assets/site.js" defer></script>
<script src="assets/assist.js" defer></script>
<link rel="stylesheet" href="assets/worlds/sector-page.css">
<!-- sector-data -->
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False).replace('</', '<' + chr(92) + '/')}</script>
</head>
<body class="learn">
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="logo" href="index.html" aria-label="House for Learning, home"><img src="assets/brand/hfl-sbs-300w.png" alt="" width="56" height="44"><span><b>House for Learning</b><small>One skill at a time, at your pace</small></span></a>
  <a class="signin" href="membership.html">Members<b>Join</b></a>
</header>
<nav class="bar" aria-label="Main">
  <a href="index.html">Home</a><a href="catalogue.html">Courses</a><a href="career-pathways.html">Career pathways</a><a href="how-learning-works.html">How it works</a><a href="contact.html">Contact</a>
</nav>
<main id="main" class="sw">
{chr(10).join(main)}
</main>
<footer>Ajan: timeless learning, rising together. <a href="index.html">See the full site</a> &middot; <a href="terms.html">Terms</a> &middot; <a href="privacy.html">Privacy</a></footer>
</body>
</html>
'''

def link_hub(slugs, secs):
    """Each sector heading on sector-worlds.html links to its own page; the page gets a canonical address."""
    f = SITE / 'sector-worlds.html'; h = f.read_text(encoding='utf-8'); o = h
    for n, s in secs.items():
        # the links to these pages are written by build_sector_pages (the "Career ladder and every course" link)
        h = h.replace(f'<h3><a href="{slugs[n]}">{n}. {E(s["name"])}</a></h3>', f'<h3>{n}. {E(s["name"])}</h3>')
    if 'rel="canonical"' not in h:
        h = h.replace('<link rel="icon"', f'<link rel="canonical" href="{BASE}sector-worlds.html">\n<link rel="icon"', 1)
    if h != o: f.write_text(h, encoding='utf-8')

def main():
    fams, secs, content, mapping, full = load()
    slugs = {n: 'sector-world-' + slug(s['name']) + '.html' for n, s in secs.items()}
    assert len(set(slugs.values())) == 70
    changed = 0
    for n in range(1, 71):
        f, h = page(n, fams, secs, content, mapping, full, slugs)
        p = SITE / f
        if not p.exists() or p.read_text(encoding='utf-8') != h:
            p.write_text(h, encoding='utf-8'); changed += 1
    link_hub(slugs, secs)
    print(f'70 sector pages, {changed} written')

if __name__ == '__main__':
    main()
