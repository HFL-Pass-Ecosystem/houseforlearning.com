"""Audience layers: one space on the site for each kind of visitor (customers, each type of partner, and the people who work with us).

The words of a site live in audience_layers_data.py beside this file. This file only turns them into page parts, so every
layer has the same shape: its own menu, what you can do, how it works, what opens after sign-in, questions, other spaces.

These pages are public. They describe a space and lead to it. They never hold private content and never grant access:
the sign-in service decides what a person may open.
"""
import html

GROUPS = (("customers", "Customers"), ("partners", "Partners"), ("people", "People who work with us"))
e = lambda s: html.escape(str(s), quote=True)

# Words shared by every site. A site or a layer may replace any part of them.
DEFAULTS = {
    "customers": {
        "steps": [("Tell us", "Say what you need in your own words, or pick from the lists."), ("Get a written answer", "A person reads it and replies in writing."),
                  ("Agree", "You see what is included before you accept anything."), ("Follow it", "Your order, course or request stays in one record.")],
        "private": "Your own records open only to you. This public page shows none of them.",
        "qa": [("Do I need an account to look around?", "No. Everything on this page is open. You need an account only for your own orders, courses and records."),
               ("Who can see my details?", "You, and the members of our team who handle your request.")]},
    "partners": {
        "steps": [("Introduce yourself", "Your company or trade, your country and what you do."), ("Checks", "A person checks the details, scope and any permission your work needs."),
                  ("Written agreement", "Scope, shares and responsibilities are written down before any work starts."), ("Start and review", "Work begins, and we look at results together.")],
        "private": "You see your own work and the customers you have been given, and nobody else's.",
        "qa": [("Can I join as more than one type of partner?", "Yes. Ask for each space you need. Each one is checked on its own."),
               ("Will other partners see my terms or my customers?", "No. Commercial details stay between you and us."),
               ("Does filling in a form make me a partner?", "No. You are a partner once the checks are done and a written agreement is signed.")]},
    "people": {
        "steps": [("Join with your own details", "One person, one account. We do not use shared sign-ins."), ("Approval", "Our team confirms who you are and how you work with us."),
                  ("Your tools open", "You see the tools for your kind of work, and not the rest."), ("Changes and leaving", "When your role changes or ends, your access changes the same way.")],
        "private": "Everything about people, pay and internal work stays behind sign-in. This public page shows none of it.",
        "qa": [("Why can I not see internal pages here?", "This page is public, so it only shows the way in. Internal pages open after you sign in and are approved."),
               ("Who approves me?", "A named person on our team. A page or a computer never approves an account by itself."),
               ("I have the wrong space. What do I do?", "Choose \u201cChange space\u201d at the top, or write to us and we will move you.")]},
}

CSS = """/* Written by audience_layers.py. --ly-a: accent, --ly-t: text on the accent, --ly-s: soft background. */
.ly{--ly-a:@A@;--ly-t:@T@;--ly-s:@S@;--ly-l:#d5d7db;color:#1b2430;font-size:1rem;line-height:1.6}
.ly *,.ly *::before{box-sizing:border-box}
.ly .ly-w{max-width:1160px;margin:0 auto;padding:0 20px}
.ly a{color:var(--ly-a);text-underline-offset:3px}
.ly .ly-menu{background:var(--ly-a);color:var(--ly-t)}
.ly .ly-menu .ly-w{display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;padding-top:8px;padding-bottom:8px}
.ly .ly-menu b{margin-right:auto;padding:8px 0}
.ly .ly-menu a{color:var(--ly-t);text-decoration:none;padding:10px 0;min-height:44px;display:inline-flex;align-items:center}
.ly .ly-menu a:hover,.ly .ly-menu a:focus-visible{text-decoration:underline}
.ly .ly-menu a.ly-all{border:1px solid currentColor;padding:10px 14px}
.ly .ly-sec{padding:44px 0;background:#fff}
.ly .ly-sec.ly-soft{background:var(--ly-s)}
.ly h2{font-size:clamp(1.35rem,2.4vw,1.8rem);line-height:1.25;margin:0 0 8px;color:#1b2430;max-width:none}
.ly h3{font-size:1.08rem;line-height:1.35;margin:0 0 6px;color:#1b2430}
.ly p{margin:0 0 12px;max-width:68ch}
.ly .ly-grid{list-style:none;margin:20px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:16px}
.ly .ly-grid>li{margin:0;padding:0;list-style:none;display:flex}
.ly .ly-grid>li::before{content:none}
.ly .ly-card{display:block;width:100%;background:#fff;border:1px solid var(--ly-l);padding:18px;color:#1b2430;text-decoration:none}
.ly a.ly-card h3{color:var(--ly-a);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.ly a.ly-card:hover,.ly a.ly-card:focus-visible{border-color:var(--ly-a);box-shadow:inset 0 0 0 1px var(--ly-a)}
.ly .ly-card p{margin:0;color:#424c59}
.ly ol.ly-steps{list-style:none;counter-reset:ly;margin:20px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:20px}
.ly ol.ly-steps>li{counter-increment:ly;margin:0;padding:12px 0 0;border-top:2px solid var(--ly-a);list-style:none}
.ly ol.ly-steps>li::before{content:counter(ly);display:block;font-weight:700;color:var(--ly-a);font-size:1.2rem;position:static;background:none;width:auto;height:auto;border:0}
.ly .ly-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px 40px;margin-top:20px}
.ly .ly-two ul{margin:0 0 12px;padding-left:1.2em;list-style:disc}
.ly .ly-two li{margin:0 0 6px;padding:0;list-style:inherit}
.ly .ly-two li::before{content:none}
.ly details{border-top:1px solid var(--ly-l);padding:0;margin:0;background:none}
.ly details:last-of-type{border-bottom:1px solid var(--ly-l)}
.ly summary{cursor:pointer;font-weight:600;padding:14px 0;min-height:44px}
.ly .ly-btns{display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}
.ly .ly-btn{display:inline-flex;align-items:center;min-height:44px;padding:10px 20px;background:var(--ly-a);color:var(--ly-t);border:1px solid var(--ly-a);text-decoration:none;font-weight:600}
.ly .ly-btn.ly-line{background:transparent;color:var(--ly-a)}
.ly .ly-btn:hover,.ly .ly-btn:focus-visible{text-decoration:underline}
@media(max-width:700px){.ly .ly-menu b{width:100%}.ly .ly-sec{padding:32px 0}}
"""


def css(site):
    a, t, s = site["colours"]
    return CSS.replace("@A@", a).replace("@T@", t).replace("@S@", s)


def layers(site):
    return site["layers"]


def _grid(cards, tag="h3"):
    out = ""
    for title, text, to in cards:
        inner = f"<{tag}>{e(title)}</{tag}><p>{e(text)}</p>"
        out += f'<li><a class="ly-card" href="{e(to)}">{inner}</a></li>' if to else f'<li><div class="ly-card">{inner}</div></li>'
    return f'<ul class="ly-grid">{out}</ul>'


def _wrap(inner, more=""):
    return f'<div class="ly{more}">{inner}</div>'


def _sec(inner, soft=False, id_=""):
    return f'<section class="ly-sec{" ly-soft" if soft else ""}"{f" id={chr(34)}{id_}{chr(34)}" if id_ else ""}><div class="ly-w">{inner}</div></section>'


def _group_cards(site, group, but=None):
    return [(l["name"], l["who"], site["address"](l["slug"])) for l in layers(site) if l["group"] == group and l["slug"] != but]


def chooser(site):
    """The page that lists every space."""
    body = ""
    for n, (key, title) in enumerate(GROUPS):
        body += _sec(f"<h2>{e(title)}</h2><p>{e(site['groups'][key])}</p>" + _grid(_group_cards(site, key)), n % 2 == 1, key)
    body += _sec('<h2>Not sure which one is yours?</h2><p>Tell us in a line or two what you do and what you need. A person reads it and points you to the right space.</p>'
                 f'<div class="ly-btns"><a class="ly-btn" href="{e(site["contact"])}">Ask us</a><a class="ly-btn ly-line" href="{e(site["signin"])}">I already have an account</a></div>', True)
    return {"slug": "", "title": "Choose your space", "desc": f"One space on {site['name']} for customers, one for each type of partner, and one each for direct, indirect and co-working employees.",
            "kicker": "Choose your space", "h1": "Which one is you?", "lead": site["lead"], "ctas": [], "body": _wrap(body)}


def layer(site, l):
    """One space. l: slug, group, name, who, h1, lead, cards, and optional steps, opens, soon, cta, qa (else those of its group)."""
    own, base = site["defaults"][l["group"]], DEFAULTS[l["group"]]
    get = lambda k: l.get(k, own.get(k, base.get(k, [])))
    cta = get("cta")
    menu = (f'<div class="ly-menu" role="navigation" aria-label="{e(l["name"])} space"><div class="ly-w"><b>{e(l["name"])}</b><a href="#do">What you can do</a><a href="#how">How it works</a>'
            f'<a href="#inside">After sign-in</a><a href="#questions">Questions</a><a class="ly-all" href="{e(site["address"](""))}">Change space</a></div></div>')
    body = menu + _sec(f'<h2>What you can do here</h2><p>{e(l["who"])}</p>' + _grid(l["cards"]), False, "do")
    if l["slug"] == "partners":
        body += _sec("<h2>Find your type of partner</h2><p>Each type has its own space, because each one needs different things from us.</p>"
                     + _grid([c for c in _group_cards(site, "partners", "partners")]), True, "types")
    body += _sec("<h2>How it works</h2><ol class=\"ly-steps\">" + "".join(f"<li><h3>{e(t)}</h3><p>{e(x)}</p></li>" for t, x in get("steps")) + "</ol>", l["slug"] != "partners", "how")
    opens, soon = get("opens"), get("soon")
    two = "<div><h3>Opens once your access is approved</h3><ul>" + "".join(f"<li>{e(x)}</li>" for x in opens) + "</ul></div>"
    if soon:
        two += "<div><h3>Planned, not open yet</h3><ul>" + "".join(f"<li>{e(x)}</li>" for x in soon) + "</ul></div>"
    body += _sec(f'<h2>After you sign in</h2><p>{e(get("private"))}</p><div class="ly-two">{two}</div>'
                 f'<div class="ly-btns"><a class="ly-btn" href="{e(site["signin"])}">Sign in</a><a class="ly-btn ly-line" href="{e(cta[1])}">{e(cta[0])}</a></div>', l["slug"] == "partners", "inside")
    body += _sec("<h2>Questions</h2>" + "".join(f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in get("qa")), l["slug"] != "partners", "questions")
    others = "".join(f'<a class="ly-btn ly-line" href="{e(site["address"](o["slug"]))}">{e(o["name"])}</a>' for o in layers(site) if o["slug"] != l["slug"])
    body += _sec(f'<h2>Other spaces</h2><div class="ly-btns">{others}</div>', l["slug"] == "partners")
    return {"slug": l["slug"], "title": l["name"], "desc": l["lead"], "kicker": dict(GROUPS)[l["group"]], "h1": l["h1"], "lead": l["lead"],
            "ctas": [cta, ("Sign in", site["signin"])], "body": _wrap(body)}


def pages(site):
    check(site)
    return [chooser(site)] + [layer(site, l) for l in layers(site)]


def strip(site):
    """The short entry block placed on the home, sign-in and partner pages."""
    links = "".join(f'<a class="ly-btn ly-line" href="{e(site["address"](s))}">{e(n)}</a>' for s, n in
                    (("customers", "Customers"), ("partners", "Partners"), ("employees", "Direct employees"), ("indirect", "Indirect employees"), ("cowork", "Co-working employees")))
    return _wrap(_sec(f'<h2>Choose your space</h2><p>Customers, each type of partner, and everyone who works with us have a space of their own.</p><div class="ly-btns"><a class="ly-btn" href="{e(site["address"](""))}">See every space</a>{links}</div>', True), " ly-strip")


def check(site):
    """Stops the build when a layer the owner asked for is missing, or a page would be empty."""
    slugs = [l["slug"] for l in layers(site)]
    if len(set(slugs)) != len(slugs):
        raise SystemExit("audience layers: two layers share an address")
    for need in ("customers", "partners", "employees", "indirect", "cowork"):
        if need not in slugs:
            raise SystemExit(f"audience layers: {need} is missing")
    if len(slugs) < 7 or sum(l["group"] == "partners" for l in layers(site)) < 3:
        raise SystemExit("audience layers: a site needs at least seven layers, with one for each type of partner")
    for l in layers(site):
        if not 3 <= len(l["cards"]) <= 9:
            raise SystemExit(f"audience layers: {l['slug']} needs three to nine cards")
