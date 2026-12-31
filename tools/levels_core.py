#!/usr/bin/env python3
"""Course levels L1-L7: the versioned data model, gates and checks (no page output here).

Used by tools/levels_ingest.py (import), tools/build_levels.py (pages and feeds) and tests/test_levels.py.
Standard library only. No network. Nothing here sends, publishes, charges or approves anything by itself.

What this module guarantees (each rule maps to the historical automation register, see docs/levels/README.md):
  * Status is DERIVED, never copied (MCVA gates): "not_drafted" with no unit, "draft" (Made) with a unit,
    "checked" with a valid independent check, "validated" with a valid validation by a third person after the check,
    "approved" only with a valid human approval after validation.
    A source file that says "approved" does not make anything approved.                       (INT-04, OPS-11)
  * Separate ID namespaces: learner level L1-L7, old learner level OLD-L1..OLD-L4, engineering stack STK-*,
    audience, surface, phase, delivery permission. Mixing them is a validation error.               (OPS-10, LMS-03)
  * Unknown or pending rights are quarantined and never reach a public feed.                       (INT-01)
  * Prices come only from the approved sector_prices snapshot through an explicit mapping; otherwise "quote".
    A "[price]" marker or a number in free text is never read as a price.                             (EMS-02)
  * Moving up a level needs a practical artefact checked by someone other than the learner; a quiz alone is not enough. (LMS-03, LMS-04)
  * No self-approval, no AI approval, no stale or wrong-tenant approval.                            (INT-04, OPS-11)
  * Every status change has a receipt with a stable id; duplicate events do not inflate counts.     (LMS-05, OPS-05)
"""
import hashlib, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / 'data' / 'levels'
SCHEMA_VERSION = '1.0.0'
TENANT = 'hfl'

# ---------- namespaces (OPS-10) ----------
LEARNER_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']
GRADES = {l: 'G' + l[1] for l in LEARNER_LEVELS}  # delivery grades G1..G7 sit on L1..L7


def level_names(cfg=None):
    """{level: (name, role step, grade)} from data/levels/level_names.json. Names are labels only; ids never change."""
    cfg = cfg or json.loads((ROOT / 'data' / 'levels' / 'level_names.json').read_text(encoding='utf-8'))
    s = cfg['sets'][cfg['active']]
    out = {}
    for l in LEARNER_LEVELS:
        name, step = s[l]
        if not name:
            raise ValueError(f'level_names.json: set {cfg["active"]} has no name for {l}')
        out[l] = (name, step, GRADES[l])
    return out


LADDER = level_names()
LEGACY_LEVELS = ['OLD-L1', 'OLD-L2', 'OLD-L3', 'OLD-L4']          # historic learner taxonomy, kept for chronology only
STACK_LAYERS = ['STK-INGEST', 'STK-STORE', 'STK-ENGINE', 'STK-ANALYSE']  # engineering stack: ingestion, storage, engines, analysis
AUDIENCES = ['public_visitor', 'learner', 'reviewer', 'internal_staff', 'partner', 'administrator']
SURFACES = ['web', 'mobile', 'print', 'classroom']
PHASES = ['pilot', 'local', 'regional', 'global']
DELIVERY_PERMISSIONS = ['catalogue_only', 'digital_preview', 'digital_enrolled', 'physical_signed_release_required', 'not_permitted']
NAMESPACE = {  # field -> (pattern, allowed values)
    'learner_level': (re.compile(r'^L[1-7]$'), LEARNER_LEVELS),
    'legacy_level': (re.compile(r'^OLD-L[1-4]$'), LEGACY_LEVELS),
    'stack_layer': (re.compile(r'^STK-[A-Z]+$'), STACK_LAYERS),
}
STATUSES = ['not_drafted', 'draft', 'checked', 'validated', 'approved']  # draft = Made: the MCVA gates are Made, Checked, Validated, Approved
STATUS_LABEL = {'not_drafted': 'Not drafted', 'draft': 'Made (draft)', 'checked': 'Checked', 'validated': 'Validated', 'approved': 'Approved'}
MCVA = {'not_drafted': '', 'draft': 'M', 'checked': 'C', 'validated': 'V', 'approved': 'A'}
RIGHTS = ['owned', 'licensed', 'pending', 'unknown']
SERVABLE_RIGHTS = {'owned', 'licensed'}
ACTOR_KINDS = ['human', 'ai', 'system']

# ---------- content slots for the other lanes (by course id and level) ----------
NOTEBOOKLM_TYPES = ['audio_overview', 'video_overview', 'mind_map', 'report', 'flashcards', 'quiz', 'infographic', 'slide_deck']
SLOTS = {'lesson_text': ['openai']}
SLOTS.update({'nblm_' + t: ['gemini_notebooklm'] for t in NOTEBOOKLM_TYPES})
SLOTS.update({'image': ['openai'], 'short_video': ['openai']})
# Accessibility companions a drop must carry (LMS-06): text alternative for media, an HTML-ready table for the infographic.
SLOT_NEEDS = {'nblm_audio_overview': 'transcript', 'nblm_video_overview': 'transcript', 'short_video': 'transcript',
              'nblm_infographic': 'data_table', 'image': 'alt_text'}
STRUCTURED = {'nblm_flashcards': ('front', 'back', 'source_ref'), 'nblm_quiz': ('question', 'options', 'answer', 'source_ref')}
LANES = ['openai', 'gemini_notebooklm', 'claude', 'copilot']

def wave_of(collection, waves):
    """Production wave for a course from data/levels/waves.json (a proposal until the owner confirms it)."""
    for w, cols in waves.get('by_collection', {}).items():
        if collection in cols:
            return w
    return None


PRACTICAL_EVIDENCE = {'artefact', 'observed_task', 'portfolio_item', 'workplace_record'}
QUIZ_EVIDENCE = {'quiz', 'attendance', 'self_report'}


class LevelError(ValueError):
    """A record breaks a rule. The message says which rule."""


# ---------- small helpers ----------
def canonical(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(',', ':'))


def digest(obj, n=16):
    return hashlib.sha256(canonical(obj).encode('utf-8')).hexdigest()[:n]


def unit_id(course_id, level):
    check_namespace('learner_level', level)
    return f'{course_id}--{level}'


def load(name, default=None):
    p = DATA / name
    if not p.exists():
        return default
    return json.loads(p.read_text(encoding='utf-8'))


def load_jsonl(name):
    p = DATA / name
    if not p.exists():
        return []
    return [json.loads(l) for l in p.read_text(encoding='utf-8').splitlines() if l.strip()]


# ---------- namespaces (OPS-10) ----------
def check_namespace(field, value):
    """value must belong to its own namespace. A learner level in the stack field (or the reverse) is rejected."""
    if value is None:
        return
    if field not in NAMESPACE:
        raise LevelError(f'unknown namespaced field {field}')
    pat, allowed = NAMESPACE[field]
    for other, (opat, _) in NAMESPACE.items():
        if other != field and isinstance(value, str) and opat.match(value):
            raise LevelError(f'OPS-10: {field}={value!r} is a {other} id; level, old level and stack ids must not mix')
    if not isinstance(value, str) or not pat.match(value) or value not in allowed:
        raise LevelError(f'OPS-10: {field}={value!r} is not one of {allowed}')


def validate_unit(u):
    """Raise LevelError if a unit record breaks the schema. Returns the unit."""
    for k in ('unit_id', 'course_id', 'title', 'learner_level', 'audience', 'delivery_permission', 'rights_status', 'author', 'content_version'):
        if k not in u:
            raise LevelError(f'unit {u.get("unit_id", "?")}: missing {k}')
    for f in NAMESPACE:
        check_namespace(f, u.get(f))
    if u['unit_id'] != unit_id(u['course_id'], u['learner_level']):
        raise LevelError(f'unit id {u["unit_id"]} does not match course and level')
    aud = u['audience']
    if not isinstance(aud, list) or not aud or any(a not in AUDIENCES for a in aud):
        raise LevelError(f'unit {u["unit_id"]}: audience must be a non-empty list from {AUDIENCES}')
    if u.get('surface') is not None and u['surface'] not in SURFACES:
        raise LevelError(f'unit {u["unit_id"]}: surface {u["surface"]!r}')
    if u.get('phase') is not None and u['phase'] not in PHASES:
        raise LevelError(f'unit {u["unit_id"]}: phase {u["phase"]!r}')
    if u['delivery_permission'] not in DELIVERY_PERMISSIONS:
        raise LevelError(f'unit {u["unit_id"]}: delivery_permission {u["delivery_permission"]!r}')
    if u['rights_status'] not in RIGHTS:
        raise LevelError(f'unit {u["unit_id"]}: rights_status {u["rights_status"]!r}')
    if u['author'].get('kind') not in ACTOR_KINDS or not u['author'].get('id'):
        raise LevelError(f'unit {u["unit_id"]}: author needs id and kind')
    if 'status' in u:
        raise LevelError(f'unit {u["unit_id"]}: status is derived from check and approval records, never stored on a unit')
    if u['content_version'] != content_version(u):
        raise LevelError(f'unit {u["unit_id"]}: content_version does not match the body (edit without re-versioning)')
    return u


def content_version(u):
    return digest({'title': u.get('title'), 'lesson_title': u.get('lesson_title'), 'body': u.get('body')})


# ---------- rights (INT-01) ----------
def partition_by_rights(items):
    """(servable, quarantined). Anything without a known owned/licensed rights status is quarantined."""
    ok, q = [], []
    for it in items:
        (ok if it.get('rights_status') in SERVABLE_RIGHTS else q).append(it)
    return ok, q


# ---------- checks, approvals and derived status (INT-04, OPS-11) ----------
def _actor(rec, key):
    a = rec.get(key) or {}
    if not a.get('id') or a.get('kind') not in ACTOR_KINDS:
        raise LevelError(f'{key} needs id and kind')
    return a


def validate_check(rec, item, approvers):
    """A check moves draft -> checked. Checker must be a named human reviewer, not the author, on this exact version."""
    c = _actor(rec, 'checker')
    if c['kind'] != 'human':
        raise LevelError('INT-04: only a named human can check; an AI or system check is a structural test, not a Check')
    if c['id'] == item['author']['id']:
        raise LevelError('INT-04: the author cannot check their own work')
    if c['id'] not in {a['id'] for a in approvers.get('reviewers', []) + approvers.get('validators', []) + approvers.get('approvers', [])}:
        raise LevelError(f'checker {c["id"]} is not on the reviewer list (data/levels/approvers.json)')
    _same_target(rec, item)
    return True


def validate_validation(rec, item, approvers, checks):
    """checked -> validated. Named human validator, not the author and not the person whose check it follows, same version."""
    v = _actor(rec, 'validator')
    if v['kind'] != 'human':
        raise LevelError('OPS-11: only a named human can validate')
    if v['id'] == item['author']['id']:
        raise LevelError('INT-04: the author cannot validate their own work')
    allowed = {a['id'] for a in approvers.get('validators', []) + approvers.get('approvers', [])}
    if v['id'] not in allowed:
        raise LevelError(f'validator {v["id"]} is not on the validator or approver list (data/levels/approvers.json)')
    _same_target(rec, item)
    good = [c for c in checks if c.get('target') == rec.get('target') and valid(lambda c=c: validate_check(c, item, approvers))]
    if not good:
        raise LevelError('INT-04: validation needs an independent Check on the same version first')
    if all(c['checker']['id'] == v['id'] for c in good):
        raise LevelError('INT-04: the validator must be a different person from the checker')
    return True


def validate_approval(rec, item, approvers, checks, validations=()):
    """validated -> approved. Named human approver from approvers.json, not the author, same tenant, same version, after validation."""
    a = _actor(rec, 'approver')
    if a['kind'] != 'human':
        raise LevelError('OPS-11: privileged actions are never delegated to an AI model')
    if a['id'] == item['author']['id']:
        raise LevelError('INT-04: the author cannot approve their own change')
    if a['id'] not in {x['id'] for x in approvers.get('approvers', [])}:
        raise LevelError(f'OPS-11: {a["id"]} is not a named approver (data/levels/approvers.json)')
    _same_target(rec, item)
    if not any(valid(lambda v=v: validate_validation(v, item, approvers, checks)) for v in validations if v.get('target') == rec.get('target')):
        raise LevelError('INT-04: approval needs a Check and a Validation on the same version first')
    return True


def _same_target(rec, item):
    if rec.get('tenant') != TENANT:
        raise LevelError(f'OPS-11: record tenant {rec.get("tenant")!r} is not {TENANT!r}')
    if rec.get('target') != item['unit_id']:
        raise LevelError('record is for a different unit')
    if rec.get('content_version') != item['content_version']:
        raise LevelError('OPS-11: stale record: it was made for another version of this content')


def valid(fn):
    try:
        fn()
        return True
    except LevelError:
        return False


def derive_status(item, checks, approvals, approvers, validations=()):
    """MCVA status of a unit or content drop. No record, or only bad records -> draft (Made)."""
    if item is None:
        return 'not_drafted'
    mine = lambda recs: [r for r in recs if r.get('target') == item['unit_id']]
    mc, mv, ma = mine(checks), mine(validations), mine(approvals)
    if any(valid(lambda a=a: validate_approval(a, item, approvers, mc, mv)) for a in ma):
        return 'approved'
    if any(valid(lambda v=v: validate_validation(v, item, approvers, mc)) for v in mv):
        return 'validated'
    if any(valid(lambda c=c: validate_check(c, item, approvers)) for c in mc):
        return 'checked'
    return 'draft'


def can_publish(item, status):
    """Public body text, files or media only when approved AND rights are known (INT-01, INT-04, LMS-01)."""
    return status == 'approved' and item.get('rights_status') in SERVABLE_RIGHTS and item.get('delivery_permission') != 'not_permitted'


# ---------- receipts (LMS-05, OPS-05) ----------
def receipt(target, from_status, to_status, actor, at, evidence_ref, source_sha, note=''):
    if from_status not in STATUSES or to_status not in STATUSES:
        raise LevelError('unknown status in receipt')
    if not actor or actor.get('kind') not in ACTOR_KINDS:
        raise LevelError('receipt needs an actor with a kind')
    body = dict(schema_version=SCHEMA_VERSION, tenant=TENANT, target=target, from_status=from_status, to_status=to_status,
                actor=actor, at=at, evidence_ref=evidence_ref, source_sha=source_sha, note=note)
    body['receipt_id'] = 'RCPT-' + digest(body, 20)
    return body


def dedupe_events(events):
    """Count each event_id once. Duplicate completion events must not inflate reporting."""
    seen, out = set(), []
    for ev in events:
        k = ev.get('event_id')
        if not k:
            raise LevelError('event without event_id')
        if k not in seen:
            seen.add(k)
            out.append(ev)
    return out


# ---------- learner advancement (LMS-03, LMS-04) ----------
def can_advance(learner_id, level, evidence):
    """(True, reason) only with a practical artefact for this level, checked by a human who is not the learner."""
    check_namespace('learner_level', level)
    mine = [e for e in evidence if e.get('learner_id') == learner_id and e.get('learner_level') == level]
    if not mine:
        return False, 'no evidence for this level'
    practical = [e for e in mine if e.get('kind') in PRACTICAL_EVIDENCE]
    if not practical:
        return False, 'quiz, attendance or self-report alone cannot open the next level; a practical artefact is needed'
    for e in practical:
        ck = e.get('checked_by') or {}
        if ck.get('kind') == 'human' and ck.get('id') and ck['id'] != learner_id:
            return True, 'practical artefact checked by ' + ck['id']
    return False, 'the practical artefact has not been checked by someone other than the learner'


def next_level(level):
    check_namespace('learner_level', level)
    i = LEARNER_LEVELS.index(level)
    return LEARNER_LEVELS[i + 1] if i + 1 < len(LEARNER_LEVELS) else None


# ---------- prices (EMS-02) ----------
def resolve_price(course_id, level, price_map, sector_prices):
    """Only an explicit mapping to an approved format in the sector_prices snapshot gives a figure. Everything else is quote."""
    quote = {'mode': 'quote', 'label': 'Price on quote'}
    if not sector_prices or sector_prices.get('apply') is not True:
        return quote
    key = (price_map or {}).get('map', {}).get(f'{course_id}--{level}') or (price_map or {}).get('by_level', {}).get(level)
    if not key:
        return quote
    fmt = sector_prices.get('formats', {}).get(key)
    if not fmt or not isinstance(fmt.get('aed'), (int, float)) or not isinstance(fmt.get('inr'), (int, float)):
        return quote
    return {'mode': 'list', 'format': key, 'aed': fmt['aed'], 'inr': fmt['inr'], 'from': bool(fmt.get('from')),
            'updated': sector_prices.get('updated'), 'source': 'sector_prices.json'}


# ---------- content drops from the other lanes ----------
def validate_drop(d, courses):
    """A content file dropped in data/levels/content/<course_id>/<level>/<slot>.json by OpenAI, Gemini/NotebookLM or others."""
    for k in ('course_id', 'learner_level', 'slot', 'producer', 'rights_status', 'asset', 'created_at'):
        if k not in d:
            raise LevelError(f'drop missing {k}')
    check_namespace('learner_level', d['learner_level'])
    for f in ('legacy_level', 'stack_layer'):
        check_namespace(f, d.get(f))
    if d['course_id'] not in courses:
        raise LevelError(f'drop for unknown course {d["course_id"]}')
    if d['slot'] not in SLOTS:
        raise LevelError(f'unknown slot {d["slot"]}; slots are {sorted(SLOTS)}')
    p = d['producer']
    if p.get('lane') not in SLOTS[d['slot']]:
        raise LevelError(f'slot {d["slot"]} is produced by {SLOTS[d["slot"]]}, not {p.get("lane")!r}')
    if p.get('kind') not in ACTOR_KINDS or not p.get('id'):
        raise LevelError('producer needs id, kind and lane')
    if d['rights_status'] not in RIGHTS:
        raise LevelError(f'rights_status {d["rights_status"]!r}')
    a = d['asset']
    if a.get('kind') not in ('text', 'file', 'url') or not a.get('value'):
        raise LevelError('asset needs kind text|file|url and a value')
    if a['kind'] == 'url' and not str(a['value']).startswith('https://'):
        raise LevelError('asset url must be https')
    need = SLOT_NEEDS.get(d['slot'])
    if need and not d.get(need):
        raise LevelError(f'LMS-06: slot {d["slot"]} needs a {need} with it')
    if d['slot'] in STRUCTURED and a['kind'] == 'text':
        try:
            items = json.loads(a['value'])
        except ValueError:
            raise LevelError(f'{d["slot"]}: text asset must be a JSON list')
        keys = STRUCTURED[d['slot']]
        if not isinstance(items, list) or not items or any(not isinstance(i, dict) or any(k not in i for k in keys) for i in items):
            raise LevelError(f'{d["slot"]}: every item needs {keys}')
    return d


def drop_item(d):
    """Shape a drop like a unit so the same check/approval/derive rules apply."""
    it = dict(unit_id=f'{d["course_id"]}--{d["learner_level"]}--{d["slot"]}', course_id=d['course_id'],
              learner_level=d['learner_level'], slot=d['slot'], author={'id': d['producer']['id'], 'kind': d['producer']['kind']},
              rights_status=d['rights_status'], delivery_permission=d.get('delivery_permission', 'digital_preview'))
    it['content_version'] = digest({'asset': d['asset'], 'slot': d['slot']})
    return it
