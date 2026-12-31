#!/usr/bin/env python3
"""Fails when the world list and the menu of the language bar differ. python3 check_site_world.py [folder with both files]"""
import collections, json, os, sys
D = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
w = json.load(open(os.path.join(D, 'site_world.json'), encoding='utf-8'))
m = [x[0] for x in json.load(open(os.path.join(D, 'site_languages.json'), encoding='utf-8'))] + ['en']
seen = collections.Counter(c for r in w['languages'] for c in r[6].split())
bad = ['menu code %s stands %d times in the world list' % (c, seen[c]) for c in m if seen[c] != 1]
bad += ['%s is in the world list but not in the menu' % c for c in seen if c not in m]
bad += ['the name of %s differs from the menu' % x[0] for x in json.load(open(os.path.join(D, 'site_languages.json'), encoding='utf-8')) if w['menu'].get(x[0]) != x[1:]]
ids = collections.Counter(r[0] for r in w['languages'])
bad += ['%s stands twice' % i for i, n in ids.items() if n > 1]
bad += ['wrong row %r' % r[:2] for r in w['languages'] if len(r) != 8 or not r[1] or r[4] > len(w['scripts']) or any(c not in w['countries'] for c in r[3].split())]
living = sum(1 for r in w['languages'] if not r[5] & 96)
if living != w['living']: bad.append('living count %d, file says %d' % (living, w['living']))
bad += ['%s: main language %s is not in the menu' % (k, c) for k, v in w['main'].items() for c in v.split() if c not in m]
print('\n'.join(bad) or 'PASS: %d living languages, %d menu codes, each on exactly one language, %d countries' % (living, len(m), len(w['countries'])))
sys.exit(bool(bad))
