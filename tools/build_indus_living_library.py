#!/usr/bin/env python3
"""Generate the INDUS living library from reviewed references and original exercises."""
import argparse
from datetime import date
from html import escape
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data'/'ecosystem'/'indus.json'
OUT=ROOT/'site'/'indus.html'
e=escape
LOCAL=re.compile(r'[a-z0-9][a-z0-9-]*\.html$')
EXTERNAL={'openstax.org','www.nist.gov','www.loc.gov','employment-social-affairs.ec.europa.eu'}
SPACES=[
 ('PAVER','paver.html','Choose a learning route that suits your purpose.'),
 ('COLLATE','collate.html','Gather source links, notes and evidence in a shelf.'),
 ('LEAP','leap.html','Build one original capsule with an observable outcome.'),
 ('LAB','lab.html','Review evidence and give feedback before any release.'),
 ('Studio','studio/index.html','Create a visual, spoken or hands-on version in the browser. This is the creative tool, not the separate Author Studio draft.'),
]
def href(path):
    if LOCAL.fullmatch(path) or path=='studio/index.html':
        return path
    parsed=urlsplit(path)
    if parsed.scheme=='https' and parsed.netloc in EXTERNAL:
        return path
    raise ValueError('unapproved source or route')

def validate(data):
    if data['tenant']!='ahfl-learning' or data['schema']!=1:
        raise ValueError('wrong tenant or schema')
    ids={}
    checked=date.fromisoformat(data['checked_on'])
    for c in data['cards']:
        if not re.fullmatch(r'INDUS-\d{8}-\d{2}',c['id']) or c['id'] in ids:
            raise ValueError('duplicate or invalid update ID')
        for k in ('title','topic','role','summary','practice','check','teach','market','work'):
            if not isinstance(c[k],str) or not c[k].strip(): raise ValueError('missing card data')
        if date.fromisoformat(c['added_on'])>checked: raise ValueError('future-dated update')
        if not LOCAL.fullmatch(c['base'][1]): raise ValueError('base must stay local')
        href(c['source'][1])
        actual='link_only' if c['source'][1].startswith('https://') else 'internal_original'
        if c['rights']!=actual: raise ValueError('unsupported rights mode')
        if c.get('supersedes') and (c['supersedes'] not in ids or ids[c['supersedes']]['base'][1]!=c['base'][1]):
            raise ValueError('bad revision chain')
        if c.get('review') not in ('editorial_review_pending','approved'):
            raise ValueError('invalid review state')
        ids[c['id']]=c
    return data

def check_append(old,new):
    byid={c['id']:c for c in new['cards']}
    for c in old['cards']:
        # Allow a reviewer to approve a pending entry without rewriting published text.
        nc=byid.get(c['id'],{})
        old_content={k:v for k,v in c.items() if k!='review'}
        new_content={k:v for k,v in nc.items() if k!='review'}
        if old_content!=new_content or (c['review']=='approved' and nc.get('review')!='approved'):
            raise ValueError('keep the original; append a dated correction')

def link(text,path):
    return f'<a href="{e(href(path),quote=True)}">{e(text)}</a>'

def render(data):
    validate(data)
    cards=[]
    for c in sorted(data['cards'], key=lambda x:(x['added_on'], x['id']), reverse=True):
        base=link(*c['base'])
        src=link(*c['source'][:2])
        draft=' · Review draft' if c['review']!='approved' else ''
        correction=f'<p>Corrects <a href="#{e(c["supersedes"])}">{e(c["supersedes"])}</a>.</p>' if c.get('supersedes') else ''
        cards.append(f'''<article id="{e(c['id'])}" class="card">
<p class="meta"><time datetime="{e(c['added_on'])}">{e(c['added_on'])}</time> · {e(c['topic'])} · {e(c['kind'])}{draft}</p>
<h3>{e(c['title'])}</h3><p>{e(c['summary'])}</p>
<p class="label">Permanent starting point: {base}</p>{correction}
<details><summary>Try it and check your work</summary><p>{e(c['practice'])}</p>
<details><summary>Reveal the check</summary><p>{e(c['check'])}</p></details>
<p><strong>See, say and do:</strong> {e(c['teach'])}</p></details>
<p><strong>Career skill:</strong> {e(c['role'])}</p>
<p><strong>Marketplace exercise:</strong> {e(c['market'])}<br><strong>Workplace exercise:</strong> {e(c['work'])}</p>
<p class="meta">Source: {src}. {e(c['source'][2])}</p></article>''')
    spaces=''.join(f'<li><strong>{link(n,p) if p else e(n)}</strong>: {e(s)}</li>' for n,p,s in SPACES)
    preview='<meta name="robots" content="noindex,nofollow">' if data['mode']=='staff_review_draft' else ''
    if data['mode']!='staff_review_draft' and any(c['review']!='approved' for c in data['cards']):
        raise ValueError('unapproved cards cannot enter release mode')
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">{preview}
<title>INDUS Living Library | House for Learning</title><link rel="stylesheet" href="assets/indus.css"><script defer src="assets/indus.js"></script></head>
<body><a class="skip" href="#main">Skip to content</a><main id="main"><header>
<p class="meta">Living library · Staff review edition</p><h1>INDUS</h1>
<p>Start with what has always been true. Then see what has changed, practise it and connect it to a role.</p>
<p class="actions">{link("Permanent knowledge catalogue","eco-knowledge.html")} · {link("Course and career atlas","pathways-atlas.html")}</p>
</header><section aria-labelledby="spaces"><h2 id="spaces">From a source to a work sample</h2><ol>{spaces}</ol>
<p>Exercises are not paid offers, vacancies, bookings or credentials. {link("Marketplace overview","marketplace.html")} · {link("Workplace overview","workplace.html")}</p></section>
<section aria-labelledby="updates"><h2 id="updates">Dated additions</h2>
<p>Sources reviewed <time datetime="{e(data['checked_on'])}">{e(data['checked_on'])}</time>. Dates identify when each companion was added, not when an external source was published.</p>
<div id="filter-controls" hidden><label for="find">Find a subject, skill or role</label><input type="search" id="find"><p id="count" role="status"></p></div>
<div id="cards">{''.join(cards)}</div></section></main></body></html>
'''
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    parser.add_argument('--against',type=Path)
    args=parser.parse_args()
    data=json.loads(DATA.read_text())
    if args.against: check_append(json.loads(args.against.read_text()),data)
    text=render(data)
    if args.check:
        if OUT.read_text()!=text: raise SystemExit('INDUS generated page is stale')
    else: OUT.write_text(text,encoding='utf-8')
if __name__=='__main__': main()
