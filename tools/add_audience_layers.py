"""Writes the audience layers into a site whose pages are kept in git as they are served.

A real page of the site is the shell, so the header, menu, footer and scripts of every layer are the site's own.
Run from the repository root after changing the layers:  python3 -I tools/add_audience_layers.py
A second run changes nothing.
"""
import html
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audience_layers as al  # noqa: E402
from audience_layers_data import SITE  # noqa: E402

STRIP = re.compile(r'<div class="ly ly-strip">.*?</section></div>\n?', re.S)  # the block that al.strip() writes
e = lambda s: html.escape(s, quote=True)


def one(pattern, new, text, need=True):
    out, n = re.subn(pattern, lambda m: new, text, count=1, flags=re.S)
    if need and not n:
        raise SystemExit("audience layers: the shell page has no " + pattern[:50])
    return out


def page(shell, p, site, opt):
    """The shell with this layer's title, description, addresses and main part."""
    title, desc, url = e(f'{p["title"]} | {opt["title"]}'), e(p["desc"]), opt["base"] + site["address"](p["slug"])
    t = one(r"<title>.*?</title>", f"<title>{title}</title>", shell)
    t = one(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{desc}">', t)
    t = one(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url}">', t)
    for key, value in (("og:title", title), ("og:description", desc), ("og:url", url)):
        t = one(rf'<meta property="{key}" content="[^"]*">', f'<meta property="{key}" content="{value}">', t)
    for key, value in (("twitter:title", title), ("twitter:description", desc)):
        t = one(rf'<meta name="{key}" content="[^"]*">', f'<meta name="{key}" content="{value}">', t, need=False)
    t = re.sub(r'<script type="application/ld\+json"[^>]*>.*?</script>\n?', "", t, flags=re.S)
    t = t.replace(' aria-current="page"', "")
    here = "" if not p["slug"] else f'<li><a href="{site["address"]("")}">Choose your space</a></li>'
    t = one(r'(?<=<li><a href="index.html">Home</a></li>)<li>[^<]*</li>', f'{here}<li aria-current="page">{e(p["title"])}</li>', t)
    t = t.replace("</head>", f'<link rel="stylesheet" href="{opt["css"]}">\n</head>', 1)
    ctas = "".join(f'<a class="btn{" btn-ghost" if n else ""}" href="{e(to)}">{e(label)}</a>' for n, (label, to) in enumerate(p["ctas"]))
    hero = opt["hero"].format(kicker=e(p["kicker"]), h1=e(p["h1"]), lead=e(p["lead"]), ctas=f'<div class="ctas">{ctas}</div>' if ctas else "")
    return one(r'<main id="main"[^>]*>.*?</main>', f'<main id="main" tabindex="-1">\n{hero}\n{p["body"]}\n</main>', t)


def write(path, text):
    old = open(path, encoding="utf-8", newline="").read() if os.path.exists(path) else None
    if old != text:
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(text)


def apply(site, opt):
    folder = opt["folder"]
    read = lambda name: open(os.path.join(folder, name), encoding="utf-8", newline="").read()
    shell = STRIP.sub("", read(opt["shell"]))
    shell = re.sub(r'<link rel="stylesheet" href="' + re.escape(opt["css"]) + r'">\n?', "", shell)
    names = []
    for p in al.pages(site):
        for to in re.findall(r'href="([^"#?:]+)', p["body"]):
            if not to.startswith("/") and not os.path.exists(os.path.join(folder, to)) and to not in [site["address"](l["slug"]) for l in site["layers"]] + [site["address"]("")]:
                raise SystemExit(f'audience layers: {p["title"]} links to {to}, which is not in this site')
        name = site["address"](p["slug"])
        write(os.path.join(folder, name), page(shell, p, site, opt))
        names.append(name)
    write(os.path.join(folder, opt["css"]), al.css(site))
    for name in opt["strips"]:  # the short "Choose your space" block on the pages people arrive on
        t = STRIP.sub("", read(name))
        if opt["css"] not in t:
            t = t.replace("</head>", f'<link rel="stylesheet" href="{opt["css"]}">\n</head>', 1)
        i = t.rindex("</main>")
        write(os.path.join(folder, name), t[:i] + al.strip(site) + "\n" + t[i:])
    if opt.get("sitemap"):
        s = open(opt["sitemap"], encoding="utf-8", newline="").read()
        add = "".join(f"  <url><loc>{opt['base']}{n}</loc></url>\n" for n in names if f"<loc>{opt['base']}{n}</loc>" not in s)
        write(opt["sitemap"], s.replace("</urlset>", add + "</urlset>"))
    print(f"audience layers: {len(names) - 1} layers and the page that lists them, in {os.path.relpath(folder)}")


ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
apply(SITE, {
    "folder": os.path.join(ROOT, "site"), "shell": "partner.html", "title": "House for Learning", "base": "https://houseforlearning.com/", "css": "assets/layers.css",
    "strips": ['index.html', 'login.html', 'partner.html', 'organisations.html'], "sitemap": None,
    "hero": '<section class="hero" aria-labelledby="h1"><div class="wrap hero-grid solo"><div><p class="kicker">{kicker}</p><h1 id="h1">{h1}</h1><p>{lead}</p>{ctas}</div></div></section>',
})
