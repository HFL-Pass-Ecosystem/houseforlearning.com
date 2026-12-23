"""seo_fix.py: bundled from ahfl-workspace/seo-engine (do not edit here; edit seo-engine and re-run tools/bundle.py).
Post-build page fixer for a built site folder. Call run(root, base_url, site_name, tagline)."""

import json, re, urllib.parse
from html.parser import HTMLParser
def fetch(*_a, **_k):
    raise RuntimeError('network fetch is not available in the bundled build step')

class _P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = ""; self._in_title = False; self._title_done = False; self.meta = {}; self.links = []; self.canonical = ""
        self.h1 = []; self._in_h1 = False; self.imgs = 0; self.imgs_no_alt = 0; self.jsonld = []
        self._in_ld = False; self.html_lang = ""; self.hreflang = []; self.text = []; self._skip = 0
        self.viewport = False
    def handle_starttag(self, tag, a):
        a = {k: (v or "") for k, v in a}
        if tag == "html": self.html_lang = a.get("lang", "")
        elif tag == "title" and not self._title_done: self._in_title = True
        elif tag == "meta":
            k = (a.get("name") or a.get("property") or "").lower()
            if k: self.meta[k] = a.get("content", "")
            if k == "viewport": self.viewport = True
        elif tag == "link":
            rel = a.get("rel", "").lower()
            if rel == "canonical": self.canonical = a.get("href", "")
            if rel == "alternate" and a.get("hreflang"): self.hreflang.append(a["hreflang"])
        elif tag == "a" and a.get("href"): self.links.append(a["href"])
        elif tag == "h1": self._in_h1 = True; self.h1.append("")
        elif tag == "img":
            self.imgs += 1
            if not a.get("alt", "").strip(): self.imgs_no_alt += 1
        elif tag == "script":
            if a.get("type", "").lower() == "application/ld+json": self._in_ld = True; self.jsonld.append("")
            self._skip += 1
        elif tag == "style": self._skip += 1
    def handle_endtag(self, tag):
        if tag == "title" and self._in_title: self._in_title = False; self._title_done = True
        elif tag == "h1": self._in_h1 = False
        elif tag == "script": self._in_ld = False; self._skip = max(0, self._skip - 1)
        elif tag == "style": self._skip = max(0, self._skip - 1)
    def handle_data(self, d):
        if self._in_title: self.title += d
        if self._in_h1 and self.h1: self.h1[-1] += d
        if self._in_ld and self.jsonld: self.jsonld[-1] += d
        if not self._skip: self.text.append(d)

def parse(html):
    p = _P(); p.feed(html); return p

def page_text(p):
    return re.sub(r"\s+", " ", " ".join(p.text)).strip()

def check_page(url, html, status=200):
    """Return (issues, facts). Each issue: (severity, code, message, fix). Severity 3 high .. 1 low."""
    p = parse(html); I = []
    def add(sev, code, msg, fix): I.append({"sev": sev, "code": code, "msg": msg, "fix": fix})
    t = p.title.strip(); d = p.meta.get("description", "").strip(); words = len(page_text(p).split())
    if status != 200: add(3, "status", f"HTTP {status}", "Make the page return 200 or redirect it once")
    if not t: add(3, "title-missing", "No title", "Add a unique title of 30-60 characters")
    elif not 20 <= len(t) <= 75: add(1, "title-length", f"Title is {len(t)} characters", "Aim for 30-70 characters")
    if not d: add(2, "desc-missing", "No meta description", "Add a 70-160 character summary")
    elif not 50 <= len(d) <= 170: add(1, "desc-length", f"Description is {len(d)} characters", "Aim for 70-160 characters")
    if len(p.h1) == 0: add(2, "h1-missing", "No H1 heading", "Add exactly one H1 saying what the page is")
    elif len(p.h1) > 1: add(1, "h1-multiple", f"{len(p.h1)} H1 headings", "Keep one H1")
    if not p.canonical: add(2, "canonical-missing", "No canonical link", "Add rel=canonical to the preferred URL")
    if not p.html_lang: add(1, "lang-missing", "No html lang", "Set <html lang=\"en\"> (or the page language)")
    if not p.viewport: add(2, "viewport-missing", "No mobile viewport tag", "Add meta viewport")
    if p.imgs_no_alt: add(1, "alt-missing", f"{p.imgs_no_alt} of {p.imgs} images lack alt text", "Describe each image")
    for k in ("og:title", "og:description", "og:image"):
        if k not in p.meta: add(1, k.replace(":", "-") + "-missing", f"No {k}", "Add Open Graph tags for sharing")
    if words < 150: add(2, "thin-content", f"Only {words} words visible", "Add real answers; thin pages rank poorly and are not quoted by AI assistants")
    types = []
    for raw in p.jsonld:
        try:
            j = json.loads(raw); items = j if isinstance(j, list) else j.get("@graph", [j])
            types += [str(i.get("@type")) for i in items if isinstance(i, dict)]
        except Exception: add(2, "jsonld-invalid", "Structured data is not valid JSON", "Fix the JSON-LD block")
    if not types: add(1, "jsonld-missing", "No structured data", "Add Organization / WebSite / Course / FAQPage JSON-LD (see generate command)")
    if re.search(r"<meta[^>]+name=[\"']robots[\"'][^>]+noindex", html, re.I): add(3, "noindex", "Page is set to noindex", "Remove noindex if it should be found")
    facts = {"url": url, "title": t, "description": d, "words": words, "h1": [h.strip() for h in p.h1], "schema": types, "links": len(p.links)}
    return I, facts

def score(issues):
    return max(0, 100 - sum({3: 25, 2: 10, 1: 3}[i["sev"]] for i in issues))

def site_files(cfg, base):
    """robots.txt, sitemap.xml, llms.txt and whether AI/search bots may fetch the home page."""
    out = {"issues": []}
    def add(sev, code, msg, fix): out["issues"].append({"sev": sev, "code": code, "msg": msg, "fix": fix})
    st, _, robots = fetch(cfg, base + "/robots.txt")
    out["robots"] = st == 200
    blocked = []
    if st != 200: add(2, "robots-missing", "No robots.txt", "Publish robots.txt with the Sitemap line (generate command)")
    else:
        groups = {}; cur = []; prev_ua = False
        for line in robots.splitlines():
            line = line.split("#")[0].strip()
            if ":" not in line: continue
            k, v = [x.strip() for x in line.split(":", 1)]
            if k.lower() == "user-agent":
                cur = (cur if prev_ua else []) + [v.lower()]; prev_ua = True
                for c in cur: groups.setdefault(c, [])
            else:
                prev_ua = False
                if k.lower() == "disallow" and v:
                    for c in cur: groups[c].append(v)
        for bot in cfg.get("ai_bots", []):
            rules = groups.get(bot.lower(), groups.get("*", []))
            if "/" in rules: blocked.append(bot)
        if blocked: add(3, "bots-blocked", "robots.txt blocks: " + ", ".join(blocked), "Allow them unless you chose to block")
        if "sitemap:" not in robots.lower(): add(1, "robots-no-sitemap", "robots.txt has no Sitemap line", "Add the Sitemap URL")
    out["blocked_bots"] = blocked
    st, _, sm = fetch(cfg, base + "/sitemap.xml")
    out["sitemap_urls"] = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", sm) if st == 200 else []
    if st != 200: add(3, "sitemap-missing", "No sitemap.xml", "Publish sitemap.xml (generate command)")
    st, _, _ = fetch(cfg, base + "/llms.txt")
    out["llms"] = st == 200
    if st != 200: add(1, "llms-missing", "No llms.txt", "Publish llms.txt, a plain summary for AI assistants (generate command)")
    return out

def audit_site(cfg, key, limit=None):
    s = cfg["sites"][key]; base = s["base"].rstrip("/")
    files = site_files(cfg, base)
    pages = [base + "/"] + [u for u in files["sitemap_urls"] if u.rstrip("/") != base]
    pages = pages[: limit or cfg.get("max_pages_per_site", 60)]
    res = []
    for u in pages:
        st, _, html = fetch(cfg, u)
        iss, facts = check_page(u, html, st)
        res.append({"url": u, "score": score(iss), "issues": iss, "facts": facts})
    allp = [r["score"] for r in res] or [0]
    return {"site": key, "base": base, "files": files, "pages": res,
            "score": round((sum(allp) / len(allp)) * (1 - 0.1 * len([i for i in files["issues"] if i["sev"] >= 2]))),
            "fix_first": sorted(files["issues"] + [dict(i, url=r["url"]) for r in res for i in r["issues"]], key=lambda i: -i["sev"])[:15]}


def audit_dir(root, base, ai_bots=(), limit=None):
    """Audit built HTML files on disk (no network). Groups issues by code with counts and example files,
    so thousands of generated pages give one short fix list. base = the live address, for sitemap checks."""
    import os
    files = []
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in ("node_modules", ".git")]
        files += [os.path.join(dp, f) for f in fn if f.endswith(".html")]
    files.sort()
    if limit: files = files[:limit]
    groups, scores, titles, descs, indexable = {}, [], {}, {}, []
    for fp in files:
        rel = os.path.relpath(fp, root)
        html = open(fp, encoding="utf-8", errors="replace").read()
        iss, facts = check_page(base.rstrip("/") + "/" + rel, html)
        if "noindex" in [i["code"] for i in iss]:
            # hidden on purpose or a redirect stub: count once, do not pile other findings on it
            kind = "redirect stub (meta refresh)" if re.search(r"http-equiv=[\"']refresh", html, re.I) else "hidden"
            g = groups.setdefault("noindex-" + kind[:4], {"sev": 3, "msg": "Page is noindex: " + kind, "fix": "Intended for stubs; for hidden content pages see the recommendation", "count": 0, "examples": []})
            g["count"] += 1
            if len(g["examples"]) < 3: g["examples"].append(rel)
            continue
        scores.append(score(iss))
        if "noindex" not in [i["code"] for i in iss] and not rel.startswith("404"):
            indexable.append((base.rstrip("/") + "/" + rel.replace("index.html", ""), facts["title"], facts["description"]))
        titles.setdefault(facts["title"], []).append(rel); descs.setdefault(facts["description"], []).append(rel)
        for i in iss:
            g = groups.setdefault(i["code"], {"sev": i["sev"], "msg": re.sub(r"\d+", "N", i["msg"]), "fix": i["fix"], "count": 0, "examples": []})
            g["count"] += 1
            if len(g["examples"]) < 3: g["examples"].append(rel)
    for name, d, code, fix in (("title", titles, "title-duplicate", "Give each page its own title"), ("description", descs, "desc-duplicate", "Give each page its own description")):
        dup = {k: v for k, v in d.items() if k and len(v) > 1}
        if dup:
            n = sum(len(v) for v in dup.values())
            groups[code] = {"sev": 2, "msg": f"{n} pages share a {name} with another page", "fix": fix, "count": n, "examples": next(iter(dup.values()))[:3]}
    out = {"indexable": indexable, "pages": len(files), "score": round(sum(scores) / len(scores)) if scores else 0,
           "issues": sorted(groups.items(), key=lambda kv: (-kv[1]["sev"], -kv[1]["count"]))}
    present = {n: os.path.exists(os.path.join(root, n)) for n in ("robots.txt", "sitemap.xml", "llms.txt")}
    out["files"] = present
    rp = os.path.join(root, "robots.txt")
    out["blocked_bots"] = []
    if present["robots.txt"]:
        txt = open(rp, encoding="utf-8", errors="replace").read()
        cur, prev_ua, groups_ = [], False, {}
        for line in txt.splitlines():
            line = line.split("#")[0].strip()
            if ":" not in line: continue
            k, v = [x.strip() for x in line.split(":", 1)]
            if k.lower() == "user-agent":
                cur = (cur if prev_ua else []) + [v.lower()]; prev_ua = True
                for c in cur: groups_.setdefault(c, [])
            else:
                prev_ua = False
                if k.lower() == "disallow" and v:
                    for c in cur: groups_[c].append(v)
        out["blocked_bots"] = [b for b in ai_bots if "/" in groups_.get(b.lower(), groups_.get("*", []))]
    return out

def render_md(name, r):
    L = [f"# {name}: {r['pages']} pages, average score {r['score']}/100", "",
         "Files: " + ", ".join(f"{k} {'yes' if v else 'MISSING'}" for k, v in r["files"].items())]
    if r["blocked_bots"]: L.append("Blocked in robots.txt: " + ", ".join(r["blocked_bots"]))
    L += ["", "| Severity | Issue | Pages | Fix | Example |", "|---|---|---|---|---|"]
    for code, g in r["issues"]:
        L.append(f"| {g['sev']} | {g['msg']} | {g['count']} | {g['fix']} | {g['examples'][0]} |")
    return "\n".join(L) + "\n"



import html as _h, json, os, re

LANG = {"en": "English", "hi": "Hindi", "es": "Spanish", "ar": "Arabic", "fr": "French", "zh": "Chinese", "bn": "Bengali",
        "pt": "Portuguese", "ru": "Russian", "ur": "Urdu", "sw": "Swahili", "ta": "Tamil", "vi": "Vietnamese", "tr": "Turkish"}
def _esc(s): return _h.escape(s, quote=True)
def _trim(s, n):
    s = re.sub(r"\s+", " ", s).strip()
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0].rstrip(",;:- ") + "…"

from html.parser import HTMLParser as _HP
class _Paras(_HP):
    """Paragraph texts from the page body, skipping nav/header/footer/aside/script/style/svg/form."""
    SKIP = {"nav", "header", "footer", "aside", "script", "style", "svg", "form", "noscript", "button", "select"}
    def __init__(self):
        super().__init__(convert_charrefs=True); self.skip = 0; self.in_p = False; self.cur = []; self.out = []
    def handle_starttag(self, t, a):
        if t in self.SKIP: self.skip += 1
        elif t == "p" and not self.skip: self.in_p = True; self.cur = []
    def handle_endtag(self, t):
        if t in self.SKIP: self.skip = max(0, self.skip - 1)
        elif t == "p" and self.in_p:
            self.in_p = False; x = re.sub(r"\s+", " ", "".join(self.cur)).strip()
            if x: self.out.append(x)
    def handle_data(self, d):
        if self.in_p and not self.skip: self.cur.append(d)

def _summary(html, h1):
    pp = _Paras(); pp.feed(html)
    for x in pp.out:
        if len(x) >= 60 and x.lower() != (h1 or "").lower(): return _trim(x, 155)
    return ""

def _url(base, rel):
    rel = rel.replace(os.sep, "/")
    if rel.endswith("index.html"): rel = rel[: -len("index.html")]
    return base.rstrip("/") + "/" + rel

def _files(root):
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in ("node_modules", ".git")]
        for f in sorted(fn):
            if f.endswith(".html"): yield os.path.join(dp, f)

def _read(fp): return open(fp, encoding="utf-8", errors="replace").read()

def fix_dir(root, base, site_name, default_og_image=None, tagline="", jsonld=True, skip_prefixes=()):
    stats = {"pages": 0, "changed": 0, "canonical": 0, "viewport": 0, "title": 0, "description": 0, "og": 0, "jsonld": 0, "skipped_noindex": 0}
    # pass 1: collect titles/descriptions to find duplicates
    info = {}
    for fp in _files(root):
        h = _read(fp); p = parse(h)
        info[fp] = (p.title.strip(), p.meta.get("description", "").strip())
    from collections import Counter
    tc = Counter(t for t, _ in info.values() if t); dc = Counter(d for _, d in info.values() if d)
    used_d = set(); used_t = set()
    for fp in info:
        h = _read(fp); orig = h; rel = os.path.relpath(fp, root); stats["pages"] += 1
        if re.search(r"<meta[^>]+name=[\"']robots[\"'][^>]*noindex", h, re.I) or rel.startswith("404") or rel.replace(os.sep, "/").startswith(tuple(skip_prefixes)):
            stats["skipped_noindex"] += 1; continue
        if "</head>" not in h: continue
        p = parse(h); add = []
        title, desc = p.title.strip(), p.meta.get("description", "").strip()
        h1 = (p.h1[0].strip() if p.h1 else "")
        lang = (p.html_lang or "en").split("-")[0].lower()
        body = page_text(p); first = re.sub(r"^" + re.escape(h1), "", body).strip() if h1 else body
        # title: empty, over-long or duplicate
        new_t = title
        if not title: new_t = _trim(f"{h1} | {site_name}" if h1 else site_name, 60)
        elif len(title) > 75:
            # shorten without creating look-alikes: drop the brand suffix first, then trim at a word; keep the long title if the short one is already taken
            cand = re.sub(r"\s*[|\-–]\s*" + re.escape(site_name) + r"\s*$", "", title)
            if len(cand) > 65: cand = _trim(cand, 62)
            if cand not in used_t and cand not in tc: new_t = cand
        if new_t and tc.get(title, 0) > 1 and lang != "en" and LANG.get(lang) and LANG[lang] not in new_t:
            new_t = f"{new_t} ({LANG[lang]})"       # interim marker until the title itself is translated
        if new_t: used_t.add(new_t)
        if new_t != title:
            h = re.sub(r"<title>.*?</title>", lambda m: f"<title>{_esc(new_t)}</title>", h, count=1, flags=re.S) if title else h.replace("</head>", f"<title>{_esc(new_t)}</title></head>", 1)
            stats["title"] += 1
        # description: missing, too short, or duplicate
        new_d = desc
        if not desc or len(desc) < 50 or dc.get(desc, 0) > 1:
            cand = _summary(h, h1)
            if len(cand) >= 50 and cand != desc and cand not in used_d: new_d = cand
            elif len(cand) >= 50 and cand != desc and lang != "en" and LANG.get(lang): new_d = _trim(cand, 140) + f" ({LANG[lang]})"
            elif desc and dc.get(desc, 0) > 1 and h1 and h1.lower() not in desc.lower():   # no usable paragraph: lead with the page's own heading
                alt = _trim(f"{h1}: {desc}", 155)
                if alt not in used_d: new_d = alt
        if new_d: used_d.add(new_d)
        if new_d and new_d != desc:
            if desc: h = re.sub(r"(<meta[^>]+name=[\"']description[\"'][^>]*content=)([\"']).*?\2", lambda m: f"{m.group(1)}\"{_esc(new_d)}\"", h, count=1, flags=re.S | re.I)
            else: add.append(f'<meta name="description" content="{_esc(new_d)}">')
            stats["description"] += 1
        url = _url(base, rel)
        if not p.viewport: add.append('<meta name="viewport" content="width=device-width,initial-scale=1">'); stats["viewport"] += 1
        if not p.canonical: add.append(f'<link rel="canonical" href="{_esc(url)}">'); stats["canonical"] += 1
        og = {"og:title": new_t or title, "og:description": new_d or desc, "og:type": "website", "og:url": p.canonical or url, "og:site_name": site_name}
        if default_og_image: og["og:image"] = default_og_image
        missing = [k for k in og if k not in p.meta and og[k]]
        for k in missing: add.append(f'<meta property="{k}" content="{_esc(og[k])}">')
        if missing: stats["og"] += 1
        if jsonld and not p.jsonld:
            ld = {"@context": "https://schema.org", "@type": "WebPage", "name": new_t or title, "url": p.canonical or url,
                  "description": new_d or desc, "inLanguage": lang, "isPartOf": {"@type": "WebSite", "name": site_name, "url": base.rstrip("/") + "/"}}
            if rel in ("index.html",): ld = {"@context": "https://schema.org", "@graph": [
                {"@type": "Organization", "name": site_name, "url": base.rstrip("/") + "/", **({"slogan": tagline} if tagline else {})}, dict(ld, **{"@context": None})]}; ld["@graph"][1].pop("@context")
            add.append('<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script>"); stats["jsonld"] += 1
        if add: h = h.replace("</head>", "".join(add) + "</head>", 1)
        if h != orig:
            open(fp, "w", encoding="utf-8").write(h); stats["changed"] += 1
    return stats


def write_llms(root, base, site_name, tagline="", limit=40):
    """llms.txt: plain summary for AI assistants. Home first, then the first pages by name that are indexable and have a title and description."""
    path = os.path.join(root, "llms.txt")
    if os.path.exists(path): return False
    rows = []
    for fp in _files(root):
        rel = os.path.relpath(fp, root)
        h = _read(fp)
        if rel.startswith("404") or re.search(r"<meta[^>]+name=[\"']robots[\"'][^>]*noindex", h, re.I): continue
        p = parse(h)
        if p.title.strip() and p.meta.get("description"): rows.append((rel != "index.html", rel, _url(base, rel), p.title.strip(), p.meta["description"].strip()))
        if len(rows) > 400: break
    rows.sort()
    L = [f"# {site_name}", ""] + ([f"> {tagline}", ""] if tagline else []) + ["Pages worth reading:", ""]
    L += [f"- [{t}]({u}): {d}" for _, _, u, t, d in rows[:limit]]
    with open(path, "w", encoding="utf-8") as f: f.write("\n".join(L) + "\n")
    return True

def run(root, base, site_name, tagline="", default_og_image=None, jsonld=True, skip_prefixes=()):
    """Entry point for a site build: python -c / import seo_fix; seo_fix.run(OUT, 'https://x.com', 'Name')"""
    s = fix_dir(root, base, site_name, default_og_image, tagline, jsonld, skip_prefixes); s["llms_txt"] = write_llms(root, base, site_name, tagline)
    print("seo_fix:", s); return s
