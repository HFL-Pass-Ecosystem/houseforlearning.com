#!/usr/bin/env python3
"""Second search-readiness pass over site/ (from the seo-engine in ahfl-workspace). Adds only what is missing:
unique title/description, canonical, share tags, structured data, llms.txt. Pages marked noindex are skipped. Body text is untouched.
Idempotent: run it after the build tools, as often as you like.   python3 tools/run_seo_fix.py"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import seo_fix
seo_fix.run(str(pathlib.Path(__file__).resolve().parents[1] / 'site'), 'https://houseforlearning.com', 'House for Learning',
            'Ajan: timeless learning, rising together.', skip_prefixes=('family-story/', 'drafts/'))  # family-story is frozen by the founder

# The repository's own check expects add_site_choices.py to leave site/ unchanged; it keeps its script as the last item in <head>.
# Run it after this pass so the committed pages stay in that shape.
import subprocess
subprocess.run([sys.executable, '-I', str(pathlib.Path(__file__).resolve().parent / 'add_site_choices.py')], check=True)
