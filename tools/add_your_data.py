#!/usr/bin/env python3
"""Puts the at-a-glance part on the privacy page and the joining part in the terms (see your_data.py).
Run from the repo root after changing the words in tools/your-data/ or after a build:  python3 -I tools/add_your_data.py
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import your_data  # noqa: E402

your_data.apply(os.path.join(HERE, '..', 'site'), 'privacy.html', 'terms.html', 'assets/your-data.css')
your_data.before(os.path.join(HERE, '..', 'site'), ('join.html', 'tutor-join.html'), 'assets/your-data.css', 'terms.html#joining', 'privacy.html')
