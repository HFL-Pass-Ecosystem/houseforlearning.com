#!/usr/bin/env python3
"""Learner portal rules: roles and grants, approval requests, terms, and draft rows for the SharePoint Learning Exchange (LX).

Standard library only. No network: nothing here calls SharePoint, Yammer (Viva Engage) or any other service. Rows for LX lists are
written as draft files for a person (or Copilot, under its own approval rules) to load.

Rules (register ids in brackets):
  * A role is held only through a grant that points to an LX Approvals row with Status "Approved", decided by a listed human who is
    not the grantee; the grantor must hold a role allowed to grant it. Self-grant and AI grant are refused.        (OPS-11, INT-04)
  * Human-only roles (reviewer, validator, approver, admin, superuser) are never granted to an AI or system actor.   (OPS-11)
  * Every publish, share, permission, group/member, external send or delete action is a Pending LX Approvals row first.  (OPS-11)
  * LX rows carry pseudonymous codes only (L-0001, A-0001, T-0001, U-0001); names, emails and phone numbers are refused.  (LMS-07, INT-02)
  * Every row has an idempotency key so the same write twice gives one row.                                          (INT-03, LMS-05)
"""
import datetime, hashlib, json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import levels_core as L

ROOT = pathlib.Path(__file__).resolve().parents[1]
PDATA = ROOT / 'data' / 'portal'
CODE = re.compile(r'^[LATU]-\d{4}$')  # learner, author, trainer, user (staff)
PII = [re.compile(p, re.I) for p in (r'[\w.+-]+@[\w-]+\.[\w.-]+', r'\+?\d[\d\s().-]{7,}\d', r'https?://[^ ]*(linkedin|facebook)\.')]


class PortalError(ValueError):
    pass


def pload(name, default=None):
    p = PDATA / name
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else default


def idem(*parts):
    return 'IK-' + hashlib.sha256('|'.join(str(p) for p in parts).encode('utf-8')).hexdigest()[:20]


# ---------- privacy (LMS-07, INT-02) ----------
def check_code(code):
    if not isinstance(code, str) or not CODE.match(code):
        raise PortalError(f'{code!r} is not a pseudonymous code like L-0001; names, emails and phone numbers never go into LX lists')
    return code


MACHINE = {'IdempotencyKey', 'ContentVersion', 'PayloadHash', 'EnvelopeId', 'ApprovalId', 'RequestedAtUtc', 'DecidedAtUtc', 'CreatedAtUtc',
           'EnrolmentId', 'CertificateId'}  # hex ids can look like phone numbers


def check_no_pii(row):
    for k, v in row.items():
        if isinstance(v, str) and k not in MACHINE:
            for p in PII:
                if p.search(v):
                    raise PortalError(f'LMS-07: field {k} looks like personal contact data; use a pseudonymous code')
    return row


# ---------- roles and grants (OPS-11) ----------
def validate_grant(g, roles, approvals, grants_before=()):
    """A grant: {grant_id, grantee {code, kind}, role, scope, granted_by {code, kind}, approval_id}."""
    for k in ('grant_id', 'grantee', 'role', 'scope', 'granted_by', 'approval_id'):
        if k not in g:
            raise PortalError(f'grant missing {k}')
    r = roles['roles'].get(g['role'])
    if not r:
        raise PortalError(f'unknown role {g["role"]}')
    ge, gb = g['grantee'], g['granted_by']
    check_code(ge.get('code')); check_code(gb.get('code'))
    if ge.get('kind') not in L.ACTOR_KINDS or gb.get('kind') not in L.ACTOR_KINDS:
        raise PortalError('grantee and granted_by need a kind')
    if gb['kind'] != 'human':
        raise PortalError('OPS-11: only a human admin or superuser grants access; an AI never does')
    if r.get('human_only') and ge['kind'] != 'human':
        raise PortalError(f'OPS-11: role {g["role"]} is for people only')
    if ge['code'] == gb['code']:
        raise PortalError('INT-04: nobody grants a role to themselves')
    grantor_roles = {x['role'] for x in grants_before if x['grantee']['code'] == gb['code']}
    if not grantor_roles & set(r['grantable_by']):
        raise PortalError(f'{gb["code"]} holds {sorted(grantor_roles) or "no role"}; {g["role"]} is granted only by {r["grantable_by"]}')
    a = next((x for x in approvals if x.get('ApprovalId') == g['approval_id']), None)
    if not a:
        raise PortalError('OPS-11: no LX Approvals row for this grant')
    if a.get('Status') != 'Approved' or a.get('ActionType') != 'permission_grant':
        raise PortalError(f'OPS-11: LX Approvals {g["approval_id"]} is {a.get("Status")!r} for {a.get("ActionType")!r}, not an Approved permission_grant')
    if a.get('Target') != ge['code'] or a.get('RequestedRole') != g['role'] or a.get('Scope') != g['scope']:
        raise PortalError('OPS-11: the approval is for a different person, role or scope')
    if a.get('DecidedBy') in (None, '', ge['code']):
        raise PortalError('INT-04: the approval was not decided by someone other than the grantee')
    return True


def seed_ok(g, roles):
    """The first superuser has no grantor inside the system: it needs the owner's Approved row and stays human-only."""
    return g['role'] == 'superuser' and g['grantee'].get('kind') == 'human' and g['granted_by'].get('code') == 'U-0000'


def effective_grants(grants, roles, approvals):
    """Apply grants in order; return (valid, refused). A grant whose grantor is not yet valid is refused."""
    ok, bad = [], []
    for g in grants:
        try:
            if seed_ok(g, roles):
                a = next((x for x in approvals if x.get('ApprovalId') == g['approval_id']), None)
                if not a or a.get('Status') != 'Approved' or a.get('ActionType') != 'permission_grant' or a.get('Target') != g['grantee']['code']:
                    raise PortalError('the seed superuser needs an Approved permission_grant row for that person')
            else:
                validate_grant(g, roles, approvals, ok)
            ok.append(g)
        except PortalError as x:
            bad.append(dict(grant_id=g.get('grant_id'), reason=str(x)))
    return ok, bad


def roles_of(code, grants, scope='*'):
    return sorted({g['role'] for g in grants if g['grantee']['code'] == code and g['scope'] in ('*', scope)} | {'learner'})


def can(code, action, grants, roles, scope='*'):
    return any(action in roles['roles'][r]['can'] for r in roles_of(code, grants, scope))


# ---------- approval requests (OPS-11) ----------
def approval_request(action, target, requested_by, at, scope='*', role='', reason=''):
    """Draft a Pending LX Approvals row. This is the only thing the portal produces for a consequential action."""
    lists = pload('lx_lists.json')
    if action not in lists['approval_actions']:
        raise PortalError(f'unknown action {action}; one of {lists["approval_actions"]}')
    check_code(requested_by)
    if action.startswith('permission'):
        check_code(target)
        roles = pload('roles.json')
        if role not in roles['roles']:
            raise PortalError(f'unknown role {role!r}')
    row = dict(Title=f'{action} {role} {target}'.replace('  ', ' ').strip(), ActionType=action, Target=target, RequestedBy=requested_by,
               RequestedRole=role, Scope=scope, Reason=reason, Status='Pending', DecidedBy='', DecidedAtUtc='')
    row['IdempotencyKey'] = idem('approval', action, target, role, scope, requested_by)
    row['ApprovalId'] = 'APR-' + row['IdempotencyKey'][3:15]
    row['RequestedAtUtc'] = at
    return check_no_pii(row)


# ---------- terms ----------
def term_of(iso_date):
    d = datetime.date.fromisoformat(iso_date[:10])
    q = (d.month - 1) // 3 + 1
    start = datetime.date(d.year, 3 * q - 2, 1)
    end = (datetime.date(d.year + (q == 4), (3 * q) % 12 + 1, 1) - datetime.timedelta(days=1))
    return dict(id=f'{d.year}-Q{q}', name=f'{d.year} Term {q}', start=start.isoformat(), end=end.isoformat())


def is_past(enrolment, today):
    t = term_of(enrolment['enrolled_at'])
    done = enrolment.get('total') and len(enrolment.get('done') or []) >= enrolment['total']
    return bool(done) or t['end'] < today


# ---------- LX rows ----------
def lx_course_rows(catalogue, site='houseforlearning.com'):
    lists = pload('lx_lists.json')
    if site not in lists['sites']:
        raise PortalError(f'website {site!r} is not one of {lists["sites"]}')
    rows = []
    for c in catalogue['courses']:
        for lvl, v in c['levels'].items():
            row = dict(Title=f'{c["title"]} ({lvl})', CourseCode=c['course_id'], Collection=c['collection'], Wave=c.get('wave') or '',
                       Level=lvl, MCVA=L.MCVA[v['status']], PathwayCode=(c['pathway'] or {}).get('code', ''), Website=site,
                       RightsStatus='', ContentVersion='')
            row['IdempotencyKey'] = idem('lxcourse', c['course_id'], lvl, site)
            rows.append(check_no_pii(row))
    return rows


def envelope(stage, from_agent, to_agent, course_id, level, payload, at):
    lists = pload('lx_lists.json')
    if stage not in lists['env_stages']:
        raise PortalError(f'unknown stage {stage}')
    for a in (from_agent, to_agent):
        if a not in lists['agents'] and a != 'HUMAN-GATE':
            raise PortalError(f'unknown agent {a}')
    L.check_namespace('learner_level', level)
    ph = hashlib.sha256(L.canonical(payload).encode('utf-8')).hexdigest()[:16]
    key = idem('env', stage, course_id, level, ph)
    status = {'1_CREATED': 'QUEUED_FOR_REVIEW', '2_ASSURED': 'READY_FOR_OPENAI', '3_MEDIA_WEB_STAGED': 'READY_FOR_CLAUDE',
              '4_RELEASE_GATED': 'AWAITING_APPROVAL'}[stage]
    return dict(Title=f'{stage} {course_id} {level}', EnvelopeId='ENV-' + key[3:15], EnvStage=stage, Status=status, FromAgent=from_agent,
                ToAgent=to_agent, CourseCode=course_id, Level=level, PayloadHash=ph, IdempotencyKey=key, CreatedAtUtc=at)


def upsert(rows, new):
    """Idempotent write: a row whose IdempotencyKey is already there is not added again."""
    keys = {r['IdempotencyKey'] for r in rows}
    if new['IdempotencyKey'] in keys:
        return rows, False
    return rows + [new], True
