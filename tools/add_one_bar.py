#!/usr/bin/env python3
"""Writes the bar of the five places (Home, Learn, Market, Work, My Pass; see one_bar.py) into site/.

The pages are kept in git as they are served, and every page loads assets/site.js, so that script loads the bar
and no page file changes. My Pass and the app are reached at this site's own addresses /my-pass and /app, which
netlify.toml sends on to the platform. Run from the repo root after changing one_bar.py:
    python3 -I tools/add_one_bar.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import one_bar  # noqa: E402

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
one_bar.apply(SITE, places={"learn": "courses.html", "market": "marketplace.html", "work": "workplace.html",
                            "pass": "/my-pass"}, app="/app", pages=False)
