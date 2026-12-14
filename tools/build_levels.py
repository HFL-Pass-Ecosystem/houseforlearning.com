#!/usr/bin/env python3
"""Builds the course levels pages and feeds from data/levels/ (see docs/levels/README.md).

Pages:  site/course-levels.html          L1-L7 ladder, what each status means, counts per level (nothing approved is claimed)
        site/course-levels-browse.html   all courses with their L1-L7 status, career pathway, and marketplace/workplace floors
Feeds:  site/assets/levels/catalogue.json      public catalogue: ids, titles, pathway, status per level, price mode
        site/assets/levels/content-slots.json  where lesson text, the 8 NotebookLM outputs, images and short video drop in
Private (not served): data/levels/status.json (derived status for every course x level, for bookkeeping)
                      data/levels/quarantine.json (content drops held back, with the reason)

Rules: status is derived from check and approval records (levels_core.derive_status); draft bodies and unapproved drops never
reach site/; prices only from the approved snapshot through price_map.json, otherwise "Price on quote". Fails the build on any
schema error, unknown pathway code or mixed namespace."""
import html, json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import levels_core as L

R = pathlib.Path(__file__).resolve().parents[1]
S = R / 'site'
OUT = S / 'assets' / 'levels'
e = html.escape
MARKET = 'https://hfl-phygital-markets.com/'


def load_all():
    units = L.load('units-L1.json')
    courses = L.load('courses.json')['courses']
    for u in units['units']:
        L.validate_unit(u)
    by_unit = {u['unit_id']: u for u in units['units']}
    # later levels arrive as units-L2.json .. units-L7.json in the same shape
    for lvl in L.LEARNER_LEVELS[1:]:
        more = L.load(f'units-{lvl}.json')
        for u in (more or {}).get('units', []):
            L.validate_unit(u)
            if u['learner_level'] != lvl:
                raise L.LevelError(f'{u["unit_id"]} sits in units-{lvl}.json but says {u["learner_level"]}')
            by_unit[u['unit_id']] = u
    return dict(units=by_unit, courses=courses, approvers=L.load('approvers.json'), checks=L.load('checks.json', []),
                approvals=L.load('approvals.json', []), validations=L.load('validations.json', []), waves=L.load('waves.json', {}), price_map=L.load('price_map.json', {}),
                prices=L.load('sector_prices_snapshot.json'), pathways=L.load('pathways_snapshot.json'),
                rules=L.load('pathway_rules.json'), manifest=L.load('source_manifest.json'))


def match_pathway(course, rules, codes):
    o = rules.get('overrides', {}).get(course['course_id'])
    if o:
        if o not in codes:
            raise L.LevelError(f'override for {course["course_id"]}: unknown pathway {o}')
        return o, 'override'
    for pat, code in rules['rules']:
        if code not in codes:
            raise L.LevelError(f'pathway rule {pat!r}: unknown pathway {code}')
        if re.search(pat, course['title'], re.I):
            return code, 'keyword'
    return None, 'unmapped'


def floors(p, slugs):
    sl = slugs[p['sector']]
    return dict(marketplace=f'{MARKET}d-{sl}-marketplace.html', workplace=f'{MARKET}d-{sl}-workplace.html',
                market_pathways=f'{MARKET}pathways.html')


def load_drops(courses):
    drops, quarantined = [], []
    base = L.DATA / 'content'
    for f in sorted(base.rglob('*.json')) if base.exists() else []:
        rel = f.relative_to(base).as_posix()
        try:
            d = json.loads(f.read_text(encoding='utf-8'))
            L.validate_drop(d, courses)
            parts = rel[:-5].split('/')
            if parts != [d['course_id'], d['learner_level'], d['slot']]:
                raise L.LevelError(f'file path {rel} does not match its course, level and slot')
            it = L.drop_item(d)
            if it['rights_status'] not in L.SERVABLE_RIGHTS:
                quarantined.append(dict(file=rel, target=it['unit_id'], reason=f'rights {it["rights_status"]}: quarantined until rights are recorded (INT-01)'))
            drops.append((d, it))
        except (L.LevelError, ValueError, KeyError) as x:
            quarantined.append(dict(file=rel, target=None, reason=str(x)))
    return drops, quarantined


def build():
    D = load_all()
    codes = {p['code']: p for p in D['pathways']['pathways']}
    slugs = D['pathways']['slugs']
    cids = {c['course_id'] for c in D['courses']}
    drops, quarantined = load_drops(cids)
    st_args = (D['checks'], D['approvals'], D['approvers'], D['validations'])

    slot_state = {}
    for d, it in drops:
        st = L.derive_status(it, *st_args)
        slot_state[it['unit_id']] = 'quarantined' if it['rights_status'] not in L.SERVABLE_RIGHTS else st
    pilots = set(D['waves'].get('pilot_courses', []))
    cat, status_rows, counts = [], [], {l: {s: 0 for s in L.STATUSES} for l in L.LEARNER_LEVELS}
    used = {}
    for c in D['courses']:
        code, how = match_pathway(c, D['rules'], codes)
        wave = L.wave_of(c['collection'], D['waves'])
        levels = {}
        for lvl in L.LEARNER_LEVELS:
            u = D['units'].get(L.unit_id(c['course_id'], lvl))
            st = L.derive_status(u, *st_args)
            counts[lvl][st] += 1
            pr = L.resolve_price(c['course_id'], lvl, D['price_map'], D['prices'])
            levels[lvl] = dict(status=st, price='quote' if pr['mode'] == 'quote' else pr)
            if u and L.can_publish(u, st):
                levels[lvl]['public_body'] = True
            row = dict(unit_id=L.unit_id(c['course_id'], lvl), course_id=c['course_id'], learner_level=lvl, status=st, mcva=L.MCVA[st],
                       content_version=u['content_version'] if u else None, rights_status=u['rights_status'] if u else None,
                       author=u['author']['id'] if u else None, source_status=c['status_source'][lvl], collection=c['collection'],
                       wave=wave or '', pilot='yes' if c['course_id'] in pilots else '')
            for slot in L.SLOTS:
                row['slot_' + slot] = slot_state.get(f'{c["course_id"]}--{lvl}--{slot}', 'empty')
            status_rows.append(row)
        pw = None
        if code:
            p = codes[code]
            used[code] = p
            pw = dict(code=code, name=p['name'], sector=p['sector'], match=how, **floors(p, slugs))
        cat.append(dict(course_id=c['course_id'], title=c['title'], collection=c['collection'], wave=wave, page=c['page'], pathway=pw, levels=levels))

    slots = []  # only course x level x slot items that have arrived; anything not listed is empty
    for d, it in drops:
        st = L.derive_status(it, *st_args)
        pub = L.can_publish(it, st)
        slots.append(dict(target=it['unit_id'], course_id=d['course_id'], learner_level=d['learner_level'], slot=d['slot'],
                          state=('approved' if pub else 'quarantined' if it['rights_status'] not in L.SERVABLE_RIGHTS else st),
                          content_version=it['content_version'], asset=(d['asset'] if pub else None)))
    OUT.mkdir(parents=True, exist_ok=True)
    meta = dict(schema_version=L.SCHEMA_VERSION, tenant=L.TENANT, source_sha=D['manifest']['files']['course_browser']['sha256'][:16],
                imported_at=D['manifest']['imported_at'], level_names_set=L.load('level_names.json')['active'],
                note='Status is derived from recorded checks, validations and approvals (MCVA: Made, Checked, Validated, Approved). Draft = Made: not checked, not approved, not a credential. Prices: on quote unless an approved list price is mapped.')
    wj(OUT / 'catalogue.json', dict(meta, levels=[dict(level=l, name=L.LADDER[l][0], role_step=L.LADDER[l][1], grade=L.LADDER[l][2]) for l in L.LEARNER_LEVELS],
                                    counts=counts, courses=cat))
    wj(OUT / 'content-slots.json', dict(meta, needs=L.SLOT_NEEDS, structured_fields={k: list(v) for k, v in L.STRUCTURED.items()}, how_to_drop='Put one JSON file per item at data/levels/content/<course_id>/<level>/<slot>.json (see docs/levels/README.md). It shows here as received, then checked, then approved; only approved items with known rights carry the asset.',
                                        slot_lanes=L.SLOTS, notebooklm_types=L.NOTEBOOKLM_TYPES, levels=L.LEARNER_LEVELS, received=slots))
    wj(L.DATA / 'status.json', dict(meta, counts=counts, mcva_labels=L.STATUS_LABEL, waves_status=D['waves'].get('status'), rows_file='status.csv'))
    import csv, io
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=list(status_rows[0]), lineterminator='\n')
    w.writeheader(); w.writerows(status_rows)
    (L.DATA / 'status.csv').write_text(buf.getvalue(), encoding='utf-8')
    wj(L.DATA / 'quarantine.json', dict(meta, items=quarantined))
    pages(cat, counts, used, D)
    unmapped = sum(1 for c in cat if not c['pathway'])
    print(f'course levels: {len(cat)} courses, L1 {counts["L1"]}, {len(used)} pathways, {unmapped} unmapped, {len(drops)} drops, {len(quarantined)} quarantined')


def wj(p, obj):
    if p.is_relative_to(S):  # served feeds: compact
        p.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    else:
        p.write_text(json.dumps(obj, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')


def pages(cat, counts, used, D):
    import build_full_courses as B
    ladder_rows = ''.join(f'<tr><th scope="row">{l}</th><td>{e(L.LADDER[l][0])}</td><td>{e(L.LADDER[l][1] or "-")}</td>'
                          + ''.join(f'<td>{counts[l][s]}</td>' for s in L.STATUSES) + '</tr>' for l in L.LEARNER_LEVELS)
    table = ('<div class="tl-table lv-scroll"><table><caption>Courses at each level, by status</caption><thead><tr><th scope="col">Level</th><th scope="col">Name</th>'
             '<th scope="col">Role step</th>' + ''.join(f'<th scope="col">{e(L.STATUS_LABEL[s])}</th>' for s in L.STATUSES) + f'</tr></thead><tbody>{ladder_rows}</tbody></table></div>')
    gates = ('<dl class="lv-gates"><dt>Not drafted</dt><dd>No lesson for this level yet.</dd>'
             '<dt>Made (draft)</dt><dd>A lesson has been written. It has not been checked, so it is not shown in full here.</dd>'
             '<dt>Checked</dt><dd>A named reviewer, who did not write it, has checked this exact version.</dd>'
             '<dt>Validated</dt><dd>A second named person, not the writer and not the checker, has confirmed the check holds for this exact version.</dd>'
             '<dt>Approved</dt><dd>A named approver has signed off this exact version after the check and validation. Only then can the lesson text, media and any certificate step open.</dd></dl>'
             '<p>Moving up a level needs a practical piece of work checked by someone else. A quiz on its own does not open the next level.</p>'
             '<p>Nothing on this page is a certificate or an accreditation. Work and earnings are opportunities you can pursue, never a guarantee.</p>')
    body = (B.sec('', 'lv-gates-h', 'how a level is made', 'Four gates for every lesson: made, checked, validated, approved', gates)
            + B.sec('alt', 'lv-count-h', f'{len(cat)} courses, seven levels', 'Where each level stands today', table
                    + '<p><a class="btn" href="course-levels-browse.html">Browse every course by level</a> <a class="btn btn-ghost" href="my-courses.html">My courses</a> <a class="btn btn-ghost" href="career-pathways.html">Career pathways</a></p>'))
    B.page('course-levels.html', 'Course levels L1 to L7', 'How each course grows from L1 to L7, and where every level stands: not drafted, draft, checked or approved.',
           'Course levels L1 to L7', f'Every course climbs seven levels, from {L.LADDER["L1"][0]} to {L.LADDER["L7"][0]}. Each level passes four gates before it opens in full.', body,
           B.crumb(('Courses', 'courses-hub.html'), ('Course levels', None)))
    add_head('course-levels.html')

    cols = sorted({c['collection'] for c in cat})
    pws = sorted(used.values(), key=lambda p: p['name'])
    opts = lambda vals: ''.join(f'<option value="{e(v)}">{e(t)}</option>' for v, t in vals)
    filt = ('<form class="lv-filter" role="search" aria-label="Find a course"><p><label for="lv-q">Course name</label> <input id="lv-q" type="search" autocomplete="off"></p>'
            f'<p><label for="lv-col">Collection</label> <select id="lv-col"><option value="">All collections</option>{opts((c, c) for c in cols)}</select></p>'
            f'<p><label for="lv-pw">Career pathway</label> <select id="lv-pw"><option value="">All pathways</option>{opts((p["code"], p["name"]) for p in pws)}</select></p>'
            '<p id="lv-n" aria-live="polite"></p></form>')
    rows = []
    for c in cat:
        pw = c['pathway']
        pwc = f'<a href="#pw-{e(pw["code"])}">{e(pw["name"])}</a>' if pw else 'Not linked yet'
        pr = c['levels']['L1']['price']
        price = 'Price on quote' if pr == 'quote' else ('from ' if pr['from'] else '') + f'AED {pr["aed"]:,} / Rs {pr["inr"]:,}'
        cells = ''.join(f'<td class="lv-{v["status"]}">{e(L.STATUS_LABEL[v["status"]])}</td>' for v in c['levels'].values())
        rows.append(f'<tr data-q="{e(c["title"].lower())}" data-col="{e(c["collection"])}" data-pw="{e(pw["code"] if pw else "")}">'
                    f'<th scope="row"><a href="{e(c["page"])}">{e(c["title"])}</a></th><td>{e(c["collection"])}</td><td>{pwc}</td>{cells}<td>{e(price)}</td></tr>')
    head = ''.join(f'<th scope="col">{l}</th>' for l in L.LEARNER_LEVELS)
    tbl = ('<div class="tl-table lv-scroll"><table id="lv-table"><caption>Every course and the status of each level</caption><thead><tr><th scope="col">Course</th><th scope="col">Collection</th>'
           f'<th scope="col">Career pathway</th>{head}<th scope="col">L1 price</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>')
    cards = []
    for p in pws:
        f = floors(p, D['pathways']['slugs'])
        roles = ''.join(f'<li><strong>{e(band)}</strong>: {e(", ".join(r[:6]))}{" and more" if len(r) > 6 else ""}</li>' for band, r in p['careers_by_level'].items())
        n = sum(1 for c in cat if c['pathway'] and c['pathway']['code'] == p['code'])
        cards.append(f'<li id="pw-{e(p["code"])}"><h3>{e(p["name"])}</h3><p>{n} course{"s" if n != 1 else ""} here. Market sector: {e(p["sector"])}.</p>'
                     f'{"<ul>" + roles + "</ul>" if roles else ""}'
                     f'<p><a class="btn btn-ghost" href="{e(f["marketplace"])}">Marketplace floor</a> <a class="btn btn-ghost" href="{e(f["workplace"])}">Workplace floor</a> '
                     f'<a class="btn btn-ghost" href="{e(f["market_pathways"])}">Pathway on the market</a></p></li>')
    note = ('<p>Course to career: learn the course level, show the work, then find what you can offer in the marketplace and where the work happens on the workplace floor. '
            'A pathway shows a route; it is not a job offer or an order. Pathway links are suggested from the course name and are being checked.</p>')
    body = (B.sec('', 'lv-find-h', 'find a course', 'Search and filter', filt + '<p>Made (draft) means written, not yet checked. Prices are on quote until a list price is approved.</p>')
            + B.sec('alt', 'lv-all-h', f'{len(cat)} courses', 'Every course, level by level', tbl)
            + B.sec('', 'lv-pw-h', f'{len(pws)} career pathways', 'Career pathways, marketplace and workplace', note + f'<ul class="lv-pw">{"".join(cards)}</ul>'))
    B.page('course-levels-browse.html', 'Browse courses by level', 'Every House for Learning course with its L1 to L7 status, its career pathway, and the marketplace and workplace floors it leads to.',
           'Browse courses by level', 'Find a course, see which of its seven levels are ready, and follow it to a career pathway.', body,
           B.crumb(('Courses', 'courses-hub.html'), ('Course levels', 'course-levels.html'), ('Browse', None)))
    add_head('course-levels-browse.html', js=True)


def add_head(fn, js=False):
    p = S / fn
    t = p.read_text(encoding='utf-8')
    extra = '<link rel="stylesheet" href="assets/course-levels.css">' + ('<script src="assets/course-levels.js" defer></script>' if js else '')
    if 'assets/course-levels.css' not in t:
        t = t.replace('</head>', extra + '\n</head>', 1)
    p.write_text(t, encoding='utf-8')


if __name__ == '__main__':
    build()
