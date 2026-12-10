#!/usr/bin/env python3
"""Add the Site guide script tag to every built page, just before </body>. Idempotent; CSP-safe (no inline code).
  python3 add_site_guide.py SITE_FOLDER SCRIPT_PATH_FROM_SITE_ROOT [--sub FOLDER=SCRIPT ...] [--skip REGEX] [--absolute]
--sub gives pages under a sub-folder their own script (for example yantra=assets/site-guide-yst.js).
--absolute writes /path (for sites served from the domain root) instead of a relative path."""
import argparse, os, re
ap = argparse.ArgumentParser()
ap.add_argument('root'); ap.add_argument('script')
ap.add_argument('--sub', action='append', default=[])
ap.add_argument('--skip', default='')
ap.add_argument('--absolute', action='store_true')
a = ap.parse_args()
subs = [s.split('=', 1) for s in a.sub]
changed = 0
for dp, _, fs in os.walk(a.root):
    for f in fs:
        if not f.endswith('.html'):
            continue
        p = os.path.join(dp, f)
        rel = os.path.relpath(p, a.root).replace(os.sep, '/')
        if a.skip and re.search(a.skip, rel):
            continue
        s = open(p, encoding='utf-8').read()
        if 'site-guide' in s or '</body>' not in s:
            continue
        script = a.script
        for folder, sc in subs:
            if rel.startswith(folder.rstrip('/') + '/'):
                script = sc
        src = '/' + script.lstrip('/') if a.absolute else '../' * rel.count('/') + script
        i = s.rfind('</body>')
        s = s[:i] + '<script src="%s" defer></script>' % src + s[i:]
        open(p, 'w', encoding='utf-8').write(s)
        changed += 1
print('site guide: added to %d page(s)' % changed)
