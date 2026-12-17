#!/usr/bin/env python3
"""Builds the learner portal "My courses" (site/my-courses.html) and the private Learning Exchange (LX) draft exports.

Reuses the course levels data layer: site/assets/levels/catalogue.json (built by build_levels) is the course list for all 637 courses,
and site/assets/access.js (window.HFLAccess) holds the learner's enrolments and progress. Nothing new is stored on a server.

Page:   site/my-courses.html       Enrolled and Past enrolments (favourite, course, nickname, term, enrolled as, published, progress,
                                    L1-L7 gates), then every course with search, filter, sort and paging, then a "Request access" form
                                    that only prepares a Pending LX Approvals row for a person to file. It grants nothing.
Feed:   site/assets/portal/portal.json   public role names and what each may do, the term scheme, community links (none yet)
Private drafts (not served, never uploaded from here): data/portal/lx-export/
        lx-courses.csv          one LX Courses row per course x level (637 x 7), with idempotency keys
        lx-approvals.csv        LX Approvals header only (rows are filed by people)
        lx-sandesha-pilot.csv   1_CREATED envelopes for the two pilot courses at L1, as an example of the hand-off format
        lx-pathway1-map.csv     the 85 Pathway 1 list ids mapped to our course ids

Rules: no SharePoint or Yammer calls; no grants or approvals are made by this build; pseudonymous codes only; the website column is
limited to the sites in data/portal/lx_lists.json."""
import csv, html, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import levels_core as L
import portal_core as P

R = pathlib.Path(__file__).resolve().parents[1]
S = R / 'site'
OUT = S / 'assets' / 'portal'
EXP = P.PDATA / 'lx-export'
e = html.escape


def portal_feed(roles, terms, yam):
    pub = {k: dict(label=v['label'], can=v['can'], granted_by=v['grantable_by'], people_only=bool(v.get('human_only')))
           for k, v in roles['roles'].items()}
    return dict(schema_version=L.SCHEMA_VERSION, note='Roles are granted only by an admin or superuser after an Approved row in LX Approvals. '
                'This file lists what each role may do; it does not say who holds one.', roles=pub,
                actions_needing_approval=P.pload('lx_lists.json')['approval_actions'],
                terms=dict(scheme=terms['scheme'], status=terms['status']),
                communities={k: v for k, v in yam['communities'].items() if v.get('approval_id') and v.get('url', '').startswith('https://')})


def write_csv(p, cols, rows):
    p.parent.mkdir(parents=True, exist_ok=True)
    with p.open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction='raise', lineterminator='\n')
        w.writeheader()
        for r in rows:
            w.writerow(r)


def exports(cat, at):
    lists = P.pload('lx_lists.json')['lists']
    units = {u['course_id']: u for u in L.load('units-L1.json')['units']}
    rows = P.lx_course_rows(cat)
    for r in rows:
        u = units.get(r['CourseCode']) if r['Level'] == 'L1' else None
        r['RightsStatus'] = u['rights_status'] if u else ''
        r['ContentVersion'] = u['content_version'] if u else ''
    write_csv(EXP / 'lx-courses.csv', lists['LX Courses'], rows)
    write_csv(EXP / 'lx-approvals.csv', lists['LX Approvals'], [])
    waves = L.load('waves.json') if (L.DATA / 'waves.json').exists() else {}
    env = []
    for cid in waves.get('pilot_courses', []):
        u = units[cid]
        env.append(P.envelope('1_CREATED', 'AGT-CLD-WORKFORCE', 'AGT-COP-AUDIT', cid, 'L1',
                              dict(unit_id=u['unit_id'], content_version=u['content_version']), at))
    write_csv(EXP / 'lx-sandesha-pilot.csv', lists['LX Sandesha Post Office'], env)
    m = L.load('lx_pathway1_map.json')['rows']
    write_csv(EXP / 'lx-pathway1-map.csv', ['lx_id', 'lx_title', 'course_id', 'our_title', 'collection', 'match', 'duplicate_of'], m)
    return len(rows), len(env)


def page(cat, roles):
    import build_full_courses as B
    cols = sorted({c['collection'] for c in cat['courses']})
    opts = ''.join(f'<option value="{e(c)}">{e(c)}</option>' for c in cols)
    mine = ('<p id="mc-state" aria-live="polite">Loading your courses...</p>'
            '<div class="tl-table lv-scroll"><table id="mc-enrolled" hidden><caption>Enrolled this term</caption><thead><tr>'
            '<th scope="col">Favourite</th><th scope="col">Course</th><th scope="col">Nickname</th><th scope="col">Term</th><th scope="col">Enrolled as</th>'
            '<th scope="col">Published</th><th scope="col">Progress</th><th scope="col">Levels L1-L7</th></tr></thead><tbody></tbody></table></div>'
            '<div class="tl-table lv-scroll"><table id="mc-past" hidden><caption>Past enrolments</caption><thead><tr>'
            '<th scope="col">Favourite</th><th scope="col">Course</th><th scope="col">Nickname</th><th scope="col">Term</th><th scope="col">Enrolled as</th>'
            '<th scope="col">Published</th><th scope="col">Progress</th><th scope="col">Levels L1-L7</th></tr></thead><tbody></tbody></table></div>'
            '<p class="mc-key">Levels: M made (draft), C checked, V validated, A approved, a dash means not drafted. Published means the course page is open to read; '
            'a level counts as approved only after a named approver signs it off. Favourites and nicknames are kept in this browser.</p>'
            '<noscript><p>This list needs JavaScript. <a href="course-levels-browse.html">Browse every course by level</a> or see '
            '<a href="members-courses.html">your member courses</a>.</p></noscript>')
    find = ('<form class="lv-filter mc-filter" data-warm="off" role="search" aria-label="Find a course">'
            '<p><label for="mc-q">Course name</label> <input id="mc-q" type="search" autocomplete="off"></p>'
            f'<p><label for="mc-col">Collection</label> <select id="mc-col"><option value="">All collections</option>{opts}</select></p>'
            '<p><label for="mc-sort">Sort by</label> <select id="mc-sort"><option value="title">Course name A to Z</option><option value="title-desc">Course name Z to A</option>'
            '<option value="collection">Collection</option><option value="wave">Wave</option><option value="ready">Most levels made</option></select></p>'
            '<p><label><input id="mc-fav" type="checkbox"> Favourites only</label></p>'
            '<p id="mc-n" aria-live="polite"></p></form>'
            '<div class="tl-table lv-scroll"><table id="mc-all"><caption>All courses</caption><thead><tr><th scope="col">Favourite</th><th scope="col">Course</th>'
            '<th scope="col">Collection</th><th scope="col">Wave</th><th scope="col">Career pathway</th><th scope="col">Levels L1-L7</th><th scope="col">My status</th></tr></thead>'
            '<tbody></tbody></table></div>'
            '<nav class="mc-pager" aria-label="Pages of courses"><button type="button" id="mc-prev" class="btn btn-ghost">Previous</button> '
            '<span id="mc-page" aria-live="polite"></span> <button type="button" id="mc-next" class="btn btn-ghost">Next</button></nav>')
    ropts = ''.join(f'<option value="{e(k)}">{e(v["label"])}</option>' for k, v in roles['roles'].items() if k != 'superuser')
    req = ('<p>Trainers, authors, reviewers, validators and approvers work inside the Learning Exchange. To ask for a role, fill this in. '
           'It does not give you the role: it prepares a request row for the Approvals list. An admin or superuser decides it, and nobody can approve their own request. '
           'Use your member code (for example L-0001), never your name, email or phone number.</p>'
           '<form id="mc-req" class="mc-req" data-warm="off"><p><label for="mc-code">Your member code</label> <input id="mc-code" pattern="[LATU]-[0-9]{4}" required placeholder="L-0001"></p>'
           f'<p><label for="mc-role">Role you are asking for</label> <select id="mc-role">{ropts}</select></p>'
           '<p><label for="mc-scope">For which course</label> <input id="mc-scope" placeholder="all courses, or a course id such as learn-flagship-gl-01"></p>'
           '<p><label for="mc-why">Why you need it</label> <input id="mc-why" maxlength="200"></p>'
           '<p><button type="submit" class="btn">Prepare my request</button></p></form>'
           '<p id="mc-req-msg" aria-live="polite"></p><pre id="mc-req-out" class="mc-out" hidden></pre>')
    comm = ('<p>Each pathway will have a community space for questions, shared work and co-writing, and a Learning Exchange space where trainers and authors '
            'co-create lessons. Spaces open here one by one, only after an approver has signed off each link. None is open yet.</p>'
            '<ul id="mc-comm" class="mc-comm"></ul>')
    body = (B.sec('', 'mc-mine-h', 'my courses', 'Enrolled and past enrolments', mine)
            + B.sec('alt', 'mc-all-h', f'{len(cat["courses"])} courses', 'All courses', find)
            + B.sec('', 'mc-req-h', 'roles and access', 'Ask for a role', req)
            + B.sec('alt', 'mc-comm-h', 'community and co-creation', 'Communities and the Learning Exchange', comm))
    B.page('my-courses.html', 'My courses', 'Your courses at House for Learning: enrolled and past courses, favourites, terms and progress, and every course with its seven levels.',
           'My courses', 'Your enrolled and past courses, your favourites, and every course with where each of its seven levels stands.', body,
           B.crumb(('Courses', 'courses-hub.html'), ('My courses', None)))
    p = S / 'my-courses.html'
    t = p.read_text(encoding='utf-8')
    extra = ('<link rel="stylesheet" href="assets/course-levels.css"><link rel="stylesheet" href="assets/my-courses.css">'
             '<script src="assets/my-courses.js" defer></script>')
    if 'assets/my-courses.js' not in t:
        t = t.replace('</head>', extra + '\n</head>', 1)
    p.write_text(t, encoding='utf-8')


def build(at=None):
    cat = json.loads((S / 'assets' / 'levels' / 'catalogue.json').read_text(encoding='utf-8'))
    roles, terms, yam = P.pload('roles.json'), P.pload('terms.json'), P.pload('yammer.json')
    ok, bad = P.effective_grants(P.pload('grants.json', []), roles, P.pload('approvals_lx.json', []))
    if bad:
        raise SystemExit(f'build_portal: refused grants {bad}')
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'portal.json').write_text(json.dumps(portal_feed(roles, terms, yam), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    n, k = exports(cat, at or cat.get('imported_at', '') + 'T00:00:00Z')
    page(cat, roles)
    print(f'build_portal: my-courses.html, portal.json, {n} LX Courses rows, {k} pilot envelopes, {len(ok)} grants')


if __name__ == '__main__':
    build()
