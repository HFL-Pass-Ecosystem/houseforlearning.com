#!/usr/bin/env python3
"""Writes the language bar and the privacy bar (see site_choices.py) for every page of site/. Pages that load
assets/site.js get them from that script; the others get one script line. The founders' story is frozen and left alone.
Run from the repo root after changing site_choices.py or adding pages:  python3 -I tools/add_site_choices.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import site_choices  # noqa: E402

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
site_choices.apply(SITE, site="House for Learning", privacy="privacy.html", key="learn-cookie-choice", shared="assets/site.js",
                   skip=("family-story",), signed_in="/member-home/",
                   world={"contact": "contact.html", "brand": "House for Learning"},
                   outside=("Automatic translation (Google Translate), only when you choose a language.",
                            "The voice assistant button, loaded from our own voice server."))
