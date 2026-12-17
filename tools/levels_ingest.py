#!/usr/bin/env python3
"""One-off import of the L1-L7 groundwork into data/levels/ (run again only when a new groundwork file arrives).

  python3 -I tools/levels_ingest.py --browser "<HFL L1 Avabodha Course Browser.html>" --status "<HFL Levels L1-L7 Status.html>" \
      --pathways <hfl-phygital-markets src/pathways_data.json> --prices <src/sector_prices.json> --slugs <src/city.py> \
      --hpm-commit <sha> --at 2026-12-13

Inputs are read as data only (no code from them runs). Output is deterministic for the same inputs and --at.
Writes: units-L1.json, courses.json, pathways_snapshot.json, sector_prices_snapshot.json, source_manifest.json, ledger.jsonl.
Leaves alone if they exist: approvers.json, checks.json, approvals.json, price_map.json, pathway_rules.json."""
import argparse, ast, hashlib, html, json, re, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import levels_core as L

BODY_KEYS = ['objective', 'reading_focus', 'prerequisite', 'hook', 'idea', 'example', 'try_it', 'caution', 'reflection', 'check',
             'answer', 'learning_modes', 'evidence_to_save', 'assessment_rule', 'next_level', 'career_connection']
STATUS_MAP = {'individual draft': 'draft', 'source-guided draft': 'draft', 'not drafted': 'not_drafted'}
SITES_ON_HFL = ['hfl', 'ahfl', 'hfl-pass', 'hpm']  # pathways this site may show (the others carry other brand names)
AUTHOR = {'id': 'openai-groundwork-2026-12-13', 'kind': 'ai', 'lane': 'openai'}


def sha256(p):
    return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()


def read_units(path):
    t = pathlib.Path(path).read_text(encoding='utf-8')
    m = re.search(r'<script[^>]*id="data"[^>]*>(.*?)</script>', t, re.S) or re.search(r'<script[^>]*>(\[\{.*?)</script>', t, re.S)
    if not m:
        raise SystemExit('no unit JSON found in the course browser file')
    return json.loads(m.group(1))


def read_status(path):
    t = pathlib.Path(path).read_text(encoding='utf-8')
    rows = []
    for tr in re.findall(r'<tr[^>]*data-course[^>]*>(.*?)</tr>', t, re.S):
        cells = [html.unescape(re.sub(r'<[^>]+>', '', c)).strip() for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S)]
        if len(cells) != 9:
            raise SystemExit(f'status row with {len(cells)} cells: {cells[:2]}')
        st = {}
        for lvl, label in zip(L.LEARNER_LEVELS, cells[2:]):
            k = label.lower()
            if k not in STATUS_MAP:
                raise SystemExit(f'unknown status label {label!r}; only draft / not drafted are importable (approval needs a record)')
            st[lvl] = STATUS_MAP[k]
        rows.append(dict(title=cells[0], collection=cells[1], status_source=st))
    return rows


def read_slugs(path):
    tree = ast.parse(pathlib.Path(path).read_text(encoding='utf-8'))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(getattr(t, 'id', '') == 'SLUG' for t in node.targets):
            return ast.literal_eval(node.value)
    raise SystemExit('SLUG map not found')


def main(argv):
    ap = argparse.ArgumentParser()
    for a in ('browser', 'status', 'pathways', 'prices', 'slugs', 'hpm_commit', 'at'):
        ap.add_argument('--' + a.replace('_', '-'), required=True)
    a = ap.parse_args(argv)
    L.DATA.mkdir(parents=True, exist_ok=True)
    raw = read_units(a.browser)
    status = read_status(a.status)
    if len(raw) != len(status):
        raise SystemExit(f'{len(raw)} units but {len(status)} status rows')
    for u, s in zip(raw, status):  # same order in both files; check it
        if (u['title'], u['collection']) != (s['title'], s['collection']):
            raise SystemExit(f'row mismatch: {u["title"]} / {s["title"]}')
        if s['status_source']['L1'] != 'draft' or u.get('level') != 1:
            raise SystemExit(f'{u["title"]}: expected an L1 draft')
    manifest = dict(schema_version=L.SCHEMA_VERSION, imported_at=a.at, files={
        'course_browser': dict(name=pathlib.Path(a.browser).name, sha256=sha256(a.browser)),
        'level_status': dict(name=pathlib.Path(a.status).name, sha256=sha256(a.status)),
        'pathways_data': dict(name='hfl-phygital-markets src/pathways_data.json', sha256=sha256(a.pathways), commit=a.hpm_commit),
        'sector_prices': dict(name='hfl-phygital-markets src/sector_prices.json', sha256=sha256(a.prices), commit=a.hpm_commit)},
        note='Groundwork made by the OpenAI lane (13 Dec 2026). Drafts only: no check, approval, publication or credential is recorded.')
    src_sha = manifest['files']['course_browser']['sha256'][:16]

    units, courses, ledger, seen = [], [], [], set()
    for u, s in zip(raw, status):
        cid = re.sub(r'\.html$', '', u['id'])
        if not re.match(r'^[a-z0-9][a-z0-9-]*$', cid) or cid in seen:
            raise SystemExit(f'bad or duplicate course id {cid}')
        seen.add(cid)
        unit = dict(unit_id=L.unit_id(cid, 'L1'), course_id=cid, title=u['title'], lesson_title=u['lesson_title'], collection=u['collection'],
                    learner_level='L1', level_label_source=u.get('level_name'), legacy_level=None, stack_layer=None,
                    audience=['learner'], surface='web', phase=None, delivery_permission='digital_preview',
                    rights_status='pending', author=AUTHOR, draft_label_source=u.get('draft_status'),
                    price_source=u.get('price'),  # kept as text; never read as a number
                    source=dict(page=u['source'], blob_sha=u['source_blob_sha'], course_url=u['source_course'], career_link=u['career_link']),
                    body={k: u[k] for k in BODY_KEYS})
        unit['content_version'] = L.content_version(unit)
        L.validate_unit(unit)
        units.append(unit)
        page = cid + '.html'
        courses.append(dict(course_id=cid, title=u['title'], collection=u['collection'], page=page,
                            status_source=s['status_source']))
        ledger.append(L.receipt(unit['unit_id'], 'not_drafted', 'draft', AUTHOR, a.at, 'units-L1.json#' + unit['unit_id'], src_sha,
                                'imported from groundwork; draft only'))

    pw = json.loads(pathlib.Path(a.pathways).read_text(encoding='utf-8'))
    slugs = read_slugs(a.slugs)
    snap = dict(source=manifest['files']['pathways_data'], spine=pw['spine'], slugs={}, pathways=[])
    for site in SITES_ON_HFL:
        for p in pw['sites'][site]:
            careers = {}
            for c in p['careers']:
                for band, roles in (c.get('by_level') or {}).items():
                    careers.setdefault(band, []).extend(roles)
            snap['pathways'].append(dict(code=p['code'], name=p['name'], sector=p['sector'], site=site, levels=p['levels'], careers_by_level=careers))
            snap['slugs'][p['sector']] = slugs.get(p['sector']) or re.sub(r'[^a-z0-9]+', '-', p['sector'].lower().split(' (')[0]).strip('-')[:24]
    prices = json.loads(pathlib.Path(a.prices).read_text(encoding='utf-8'))
    prices['_snapshot'] = manifest['files']['sector_prices']

    def w(name, obj):
        (L.DATA / name).write_text(json.dumps(obj, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    w('units-L1.json', dict(schema_version=L.SCHEMA_VERSION, source_sha=src_sha, units=units))
    w('courses.json', dict(schema_version=L.SCHEMA_VERSION, source_sha=src_sha, courses=courses))
    w('pathways_snapshot.json', snap)
    w('sector_prices_snapshot.json', prices)
    w('source_manifest.json', manifest)
    (L.DATA / 'ledger.jsonl').write_text(''.join(L.canonical(r) + '\n' for r in ledger), encoding='utf-8')
    for name, default in (('approvers.json', {'_note': 'Named humans only. Reviewers may Check; approvers may Check and Approve. Empty until the owner names them.', 'reviewers': [], 'approvers': []}),
                          ('checks.json', []), ('approvals.json', []),
                          ('price_map.json', {'_note': 'Maps "<course_id>--<level>" or a whole level to a format key in sector_prices_snapshot.json. Empty = every level shows Price on quote.', 'by_level': {}, 'map': {}})):
        if not (L.DATA / name).exists():
            w(name, default)
    print(f'{len(units)} L1 units, {len(courses)} courses, {len(snap["pathways"])} pathways, {len(ledger)} receipts')


if __name__ == '__main__':
    main(sys.argv[1:])
