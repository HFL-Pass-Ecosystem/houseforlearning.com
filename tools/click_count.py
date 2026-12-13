#!/usr/bin/env python3
"""Count clicks from the home page to a goal page, over the site's own static pages (shortest path, links only).
Usage: python3 tools/click_count.py [site_dir]  . Prints a table for the goals below. Run before and after a change."""
import re, sys, collections, pathlib
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "site")
GOALS = {"find a course": "find.html", "course list": "courses.html", "a chapter course page": "course-gl-33.html",
         "join / pricing": "pricing.html", "sign in": "members.html", "contact": "contact.html", "about": "about.html",
         "careers": "career.html", "products": "products.html", "organisations": "b2b.html"}
def links(p):
    try: s = p.read_text(errors="ignore")
    except Exception: return []
    out = []
    for h in re.findall(r'href="([^"#?]+\.html)', s):
        if "://" in h: continue
        out.append(h.lstrip("./"))
    return out
dist = {"index.html": 0}; q = collections.deque(["index.html"])
while q:
    u = q.popleft()
    for v in set(links(root / u)):
        if v not in dist and (root / v).exists(): dist[v] = dist[u] + 1; q.append(v)
for g, f in GOALS.items(): print(f"{g:26} {f:24} {dist.get(f, 'not reachable')}")
