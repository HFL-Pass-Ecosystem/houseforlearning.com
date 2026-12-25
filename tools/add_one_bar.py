#!/usr/bin/env python3
"""Writes the full-width services bar (see one_bar.py; the services are in one_bar_services.py) into site/.

The pages are kept in git as they are served, and every page loads assets/site.js, so that script loads the bar;
the few pages that do not load it get one script line. The founders' story is frozen, and the signed-in member home and
the Studio have their own menus, so they are left alone. My Pass and the app are reached at this site's own addresses /my-pass and /app, which
netlify.toml sends on to the platform. Run from the repo root after changing one_bar.py:
    python3 -I tools/add_one_bar.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import one_bar  # noqa: E402

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
one_bar.apply(SITE, site="https://houseforlearning.com/", places={"learn": "courses.html", "market": "marketplace.html", "work": "workplace.html",
                            "pass": "/my-pass"}, app="/app", pages=one_bar.SHARED,
              skip=("family-story", "member-home", "tools", "studio"), guide="assets/site-guide.js")
