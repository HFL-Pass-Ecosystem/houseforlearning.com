#!/usr/bin/env python3
"""Course journey, end to end: website enrolment -> SharePoint learner space -> lesson and assessment -> human-checked result
-> certificate -> accreditation batch (Merkle root for a blockchain anchor) -> back to the website (My courses, marketplace,
workplace, HFL-Pass membership).

Builds on tools/levels_core.py (MCVA status, rights, advancement) and tools/portal_core.py (approval rows, grants, privacy).
No network here. Services are reached only through the adapters in tools/journey_adapters.py, and only when their settings exist.

Rules this module enforces (each has a test in tests/test_journey.py):
  * A certificate is prepared only for a unit whose status is Approved (derived from human Check, Validation and Approval
    records) and whose rights are owned or licensed. A draft (Made) unit never gives a certificate.        (INT-04, INT-01)
  * The learner passes only with a practical artefact checked by a named human who is not the learner; a quiz alone is never
    enough. The knowledge check is pre-marked by the system and confirmed by that human.                      (LMS-03, LMS-04)
  * The certificate issuer is a named human approver who is neither the learner nor the assessor. An AI or system never
    issues, signs off, grants or approves.                                                                   (OPS-11)
  * Every person in the records is a pseudonymous code (L-, A-, T-, U-0000); names, emails and phones are refused.  (LMS-07)
  * Test runs use codes 9000-9999 and every record they make carries test=true; a test record is never accepted as real.
  * An accreditation is "anchored" only when a chain transaction id is recorded for its Merkle root; until then it is
    "prepared". Nothing here claims an anchor, a signature or a SharePoint write that did not happen.
  * Membership, marketplace listing and workplace desk are approval requests (Pending) until a human admin decides them.
"""
import hashlib, json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import levels_core as L
import portal_core as P

SCHEMA = 'hfl-journey/1.0.0'
STAGES = ['enrol', 'sharepoint', 'populate', 'assess', 'certificate', 'accredit', 'return']
STAGE_LABEL = {'enrol': 'Website enrolment', 'sharepoint': 'SharePoint learner space', 'populate': 'Lesson and assessment populated',
               'assess': 'Assessment marked (human-checked)', 'certificate': 'Certificate prepared', 'accredit': 'Accreditation batch (blockchain anchor)',
               'return': 'Back to the website: My courses, marketplace, workplace, HFL-Pass'}
SP_ROOT = 'HFL Learning Exchange'
SP_FOLDERS = ['01 Lesson', '02 Assessment', '03 Evidence', '04 Certificate', '05 Accreditation']
TEST_CODE = re.compile(r'^[LATU]-9\d{3}$')


class JourneyError(ValueError):
    """A step was refused. The message names the rule."""


def is_test_code(code):
    return bool(TEST_CODE.match(code or ''))


def _codes(*codes):
    for c in codes:
        P.check_code(c)
    tests = [is_test_code(c) for c in codes]
    if any(tests) and not all(tests):
        raise JourneyError('test and real people never mix in one journey (test codes are 9000-9999)')
    return all(tests)


def sha256(obj):
    return hashlib.sha256(L.canonical(obj).encode('utf-8')).hexdigest()


# ---------- 1. website enrolment ----------
def enrol(site, course, level, learner, at, test=False):
    """course is a catalogue entry (site/assets/levels/catalogue.json). Returns the enrolment record."""
    lists = P.pload('lx_lists.json')
    if site not in lists['sites']:
        raise JourneyError(f'website {site!r} is not one of {lists["sites"]}')
    L.check_namespace('learner_level', level)
    if level not in course.get('levels', {}):
        raise JourneyError(f'{course["course_id"]} has no level {level}')
    if _codes(learner) != bool(test):
        raise JourneyError('a test enrolment needs a test learner code (L-9xxx) and a real one a real code')
    rec = dict(schema=SCHEMA, kind='enrolment', site=site, course_id=course['course_id'], course_title=course['title'], level=level,
               learner=learner, enrolled_at=at, term=P.term_of(at)['id'], test=bool(test),
               pathway=(course.get('pathway') or {}).get('code', ''))
    rec['idempotency_key'] = P.idem('enrol', site, course['course_id'], level, learner)
    rec['enrolment_id'] = 'ENR-' + rec['idempotency_key'][3:15]
    return rec


# ---------- 2. SharePoint learner space (a plan of operations; journey_adapters.SharePoint runs it) ----------
def sp_path(enr, sub=''):
    parts = [SP_ROOT + (' (TEST)' if enr['test'] else ''), enr['course_id'], enr['level'], enr['learner']]
    return '/'.join(parts + ([sub] if sub else []))


def sharepoint_plan(enr, lesson_files, assessment, extra_files=()):
    """Folder per learner per course level, files into it, and LX list rows. Every op has an idempotency key."""
    ops = [dict(op='folder', path=sp_path(enr))] + [dict(op='folder', path=sp_path(enr, f)) for f in SP_FOLDERS]
    for name, text in lesson_files:
        ops.append(dict(op='file', path=sp_path(enr, '01 Lesson'), name=name, content=text))
    ops.append(dict(op='file', path=sp_path(enr, '02 Assessment'), name='assessment.json', content=json.dumps(assessment, indent=1, ensure_ascii=False)))
    for folder, name, text in extra_files:
        ops.append(dict(op='file', path=sp_path(enr, folder), name=name, content=text))
    ops.append(dict(op='list_item', list='LX Enrolments', fields=P.check_no_pii(dict(
        Title=f'{enr["course_id"]} {enr["level"]} {enr["learner"]}', EnrolmentId=enr['enrolment_id'], CourseCode=enr['course_id'],
        Level=enr['level'], Learner=enr['learner'], Website=enr['site'], Term=enr['term'], Test='Yes' if enr['test'] else 'No',
        IdempotencyKey=enr['idempotency_key']))))
    for o in ops:
        o['idempotency_key'] = P.idem('sp', o['op'], o.get('path', ''), o.get('name', ''), o.get('list', ''), L.canonical(o.get('fields', {})))
    return ops


# ---------- 3. lesson and assessment from the unit ----------
LESSON_KEYS = [('objective', 'Objective'), ('hook', 'Why it matters'), ('idea', 'The idea'), ('example', 'Example'), ('try_it', 'Try it'),
               ('caution', 'Take care'), ('reflection', 'Reflect')]


def lesson_files(unit, status):
    """The lesson body goes into the learner space only when the unit may be published (Approved and rights known)."""
    if L.can_publish(unit, status):
        b = unit['body']
        md = [f'# {unit["lesson_title"]} ({unit["learner_level"]})', '']
        for k, label in LESSON_KEYS:
            if b.get(k):
                md += [f'## {label}', b[k], '']
        for mode, text in (b.get('learning_modes') or {}).items():
            md.append(f'- {mode.replace("_", " ")}: {text}')
        md += ['', f'Content version {unit["content_version"]}.']
        return [('lesson.md', '\n'.join(md) + '\n')]
    return [('lesson-withheld.md', f'# {unit["title"]} ({unit["learner_level"]})\n\nThe lesson text is held back: status '
             f'{L.STATUS_LABEL[status]}, rights {unit.get("rights_status")}. It opens here once the unit is Approved and its rights are known.\n')]


def build_assessment(unit):
    b = unit['body']
    for k in ('check', 'answer', 'try_it', 'evidence_to_save', 'assessment_rule'):
        if not b.get(k):
            raise JourneyError(f'{unit["unit_id"]}: the unit has no {k}, so no assessment can be made from it')
    key = _verdict(b['answer'])
    return dict(schema=SCHEMA, unit_id=unit['unit_id'], content_version=unit['content_version'],
                knowledge_check=dict(question=b['check'], answer_key=b['answer'], verdict_key=key),
                practical=dict(task=b['try_it'], evidence_to_save=b['evidence_to_save'],
                               rubric=['links the evidence to the next action', 'states the limit or uncertainty', 'is the learner\'s own work']),
                rule=b['assessment_rule'], pass_needs=['knowledge check confirmed by the assessor', 'practical artefact checked by a human who is not the learner'])


# ---------- 4. marking ----------
def _verdict(text):
    return re.split(r'[.!,;:]', (text or '').strip(), maxsplit=1)[0].strip().lower()


def premark(assessment, answer_text):
    """System pre-mark of the knowledge check: does the answer open with the same verdict as the key? A human confirms it."""
    first = _verdict(answer_text)
    return dict(premark='match' if first == assessment['knowledge_check']['verdict_key'] else 'no_match', by={'id': 'journey_core', 'kind': 'system'})


def mark(enr, assessment, submission, assessor_review, at):
    """submission {answer, artefact_ref}; assessor_review {assessor {id(code), kind}, knowledge_ok, rubric_met [..], note}."""
    _codes(enr['learner'], assessor_review['assessor']['id'])
    a = assessor_review['assessor']
    if a.get('kind') != 'human':
        raise JourneyError('LMS-04: only a named human assessor marks the practical; a system pre-mark is advice')
    if a['id'] == enr['learner']:
        raise JourneyError('INT-04: a learner never marks their own work')
    if not submission.get('artefact_ref'):
        raise JourneyError('LMS-03: no practical artefact submitted; a quiz alone cannot pass')
    pre = premark(assessment, submission.get('answer'))
    evidence = [dict(learner_id=enr['learner'], learner_level=enr['level'], kind='quiz', checked_by=pre['by']),
                dict(learner_id=enr['learner'], learner_level=enr['level'], kind='artefact', ref=submission['artefact_ref'],
                     checked_by=dict(id=a['id'], kind='human'))]
    adv, why = L.can_advance(enr['learner'], enr['level'], evidence)
    rubric_ok = set(assessor_review.get('rubric_met') or []) >= set(assessment['practical']['rubric'])
    passed = bool(adv and rubric_ok and assessor_review.get('knowledge_ok'))
    res = dict(schema=SCHEMA, kind='result', enrolment_id=enr['enrolment_id'], unit_id=assessment['unit_id'],
               content_version=assessment['content_version'], premark=pre['premark'], knowledge_ok=bool(assessor_review.get('knowledge_ok')),
               rubric_met=sorted(assessor_review.get('rubric_met') or []), artefact_ref=submission['artefact_ref'], assessor=a['id'],
               passed=passed, reason=why if adv else why, at=at, test=enr['test'])
    if not rubric_ok:
        res['reason'] = 'the practical did not meet every rubric line'
    elif not assessor_review.get('knowledge_ok'):
        res['reason'] = 'the assessor did not confirm the knowledge check'
    res['result_id'] = 'RES-' + sha256(res)[:16]
    return res


# ---------- 5. certificate ----------
def prepare_certificate(enr, unit, status, result, issuer, approvers, at, issuer_site='https://houseforlearning.com'):
    """A W3C Verifiable Credential (v2 data model) shaped as an Open Badges 3.0 achievement credential, unsigned.
    journey_adapters.Signer adds the proof; journey_adapters.Chain anchors the batch root."""
    if status != 'approved' or not L.can_publish(unit, status):
        raise JourneyError(f'INT-04: {unit["unit_id"]} is {L.STATUS_LABEL[status]} with rights {unit.get("rights_status")}; '
                           'a certificate needs an Approved unit with known rights')
    if not result.get('passed'):
        raise JourneyError(f'no pass recorded for {enr["enrolment_id"]}: {result.get("reason")}')
    if result['unit_id'] != unit['unit_id'] or result['content_version'] != unit['content_version']:
        raise JourneyError('OPS-11: the result was marked against another version of the unit')
    if result.get('test') != enr['test']:
        raise JourneyError('a test result never becomes a real certificate')
    _codes(enr['learner'], issuer['id'], result['assessor'])
    if issuer.get('kind') != 'human':
        raise JourneyError('OPS-11: only a named human issues a certificate; an AI or system never does')
    if issuer['id'] in (enr['learner'], result['assessor']):
        raise JourneyError('INT-04: the issuer must be someone other than the learner and the assessor')
    if issuer['id'] not in {a['id'] for a in approvers.get('approvers', [])}:
        raise JourneyError(f'OPS-11: {issuer["id"]} is not a named approver (data/levels/approvers.json)')
    name = f'{unit["title"]} — {L.LADDER[unit["learner_level"]][0]} ({unit["learner_level"]})'
    cred = {
        '@context': ['https://www.w3.org/ns/credentials/v2', 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json'],
        'type': ['VerifiableCredential', 'OpenBadgeCredential'],
        'issuer': {'id': issuer_site, 'type': ['Profile'], 'name': 'House for Learning'},
        'validFrom': at,
        'name': ('TEST — ' if enr['test'] and not name.startswith('TEST') else '') + name,
        'credentialSubject': {'type': ['AchievementSubject'], 'identifier': [{'type': 'IdentityObject', 'identityHash': 'sha256$' + hashlib.sha256(enr['learner'].encode()).hexdigest(), 'identityType': 'identifier', 'hashed': True}],
                              'achievement': {'id': f'{issuer_site}/{unit["course_id"]}.html#{unit["learner_level"]}', 'type': ['Achievement'], 'name': name,
                                              'criteria': {'narrative': 'Knowledge check confirmed and a practical artefact checked by a named human '
                                                                        'assessor against: ' + '; '.join(result.get('rubric_met') or []) + '.'},
                                              'achievementType': 'Certificate', 'tag': [unit['learner_level'], L.GRADES[unit['learner_level']]]}},
        'evidence': [{'type': ['Evidence'], 'id': f'urn:hfl:result:{result["result_id"]}', 'narrative': 'Practical artefact checked by a named human assessor'}],
        'hflRecord': dict(enrolment_id=enr['enrolment_id'], unit_id=unit['unit_id'], content_version=unit['content_version'], result_id=result['result_id'],
                          assessor=result['assessor'], issuer_person=issuer['id'], test=enr['test']),
    }
    cred['id'] = 'urn:hfl:cert:' + sha256(cred)[:24]
    return cred


def credential_hash(cred):
    """Hash of the credential without its proof: the leaf that goes into the accreditation batch."""
    return sha256({k: v for k, v in cred.items() if k != 'proof'})


# ---------- 6. accreditation batch (Merkle tree; the root is what a chain transaction carries) ----------
def _h(a, b):
    return hashlib.sha256(bytes.fromhex(a) + bytes.fromhex(b)).hexdigest()


def merkle_levels(leaves):
    if not leaves:
        raise JourneyError('an empty batch has no root')
    lv = [list(leaves)]
    while len(lv[-1]) > 1:
        cur = lv[-1] + ([lv[-1][-1]] if len(lv[-1]) % 2 else [])
        lv.append([_h(cur[i], cur[i + 1]) for i in range(0, len(cur), 2)])
    return lv


def merkle_proof(leaves, i):
    proof, idx = [], i
    for row in merkle_levels(leaves)[:-1]:
        row = row + ([row[-1]] if len(row) % 2 else [])
        sib = idx ^ 1
        proof.append(dict(side='left' if sib < idx else 'right', hash=row[sib]))
        idx //= 2
    return proof


def verify_proof(leaf, proof, root):
    h = leaf
    for p in proof:
        h = _h(p['hash'], h) if p['side'] == 'left' else _h(h, p['hash'])
    return h == root


def accreditation_batch(creds, at):
    leaves = [credential_hash(c) for c in creds]
    root = merkle_levels(leaves)[-1][0]
    tests = {bool(c['hflRecord']['test']) for c in creds}
    if len(tests) > 1:
        raise JourneyError('test and real credentials never share a batch')
    return dict(schema=SCHEMA, kind='accreditation_batch', batch_id='ACB-' + root[:16], merkle_root=root, created_at=at, test=tests.pop(),
                items=[dict(credential_id=c['id'], leaf=leaves[i], proof=merkle_proof(leaves, i)) for i, c in enumerate(creds)],
                anchor=dict(status='prepared', chain=None, tx_id=None, note='Not on any chain until a transaction id is recorded'))


def record_anchor(batch, chain, tx_id, block=None):
    if not chain or not tx_id:
        raise JourneyError('an anchor needs the chain name and the transaction id')
    b = dict(batch)
    b['anchor'] = dict(status='anchored', chain=chain, tx_id=tx_id, block=block)
    return b


def verify_credential(cred, batch):
    """(ok, reason): the credential's hash is in the batch and its proof leads to the batch root."""
    leaf = credential_hash(cred)
    item = next((i for i in batch['items'] if i['credential_id'] == cred['id']), None)
    if not item:
        return False, 'credential not in this batch'
    if item['leaf'] != leaf:
        return False, 'credential was changed after it was batched'
    if not verify_proof(leaf, item['proof'], batch['merkle_root']):
        return False, 'proof does not lead to the batch root'
    if batch['anchor']['status'] != 'anchored':
        return True, 'in batch; batch root not yet anchored on a chain'
    return True, f'in batch; root anchored on {batch["anchor"]["chain"]} tx {batch["anchor"]["tx_id"]}'


# ---------- 7. back to the website ----------
def website_return(enr, course, cred, batch, requested_by, at, role_hint=''):
    """What the websites receive. Membership, listing and desk are Pending approval rows; nothing is granted here."""
    _codes(enr['learner'], requested_by)
    pw = course.get('pathway') or {}
    item = next(i for i in batch['items'] if i['credential_id'] == cred['id'])
    portal = dict(kind='portal_record', enrolment_id=enr['enrolment_id'], learner=enr['learner'], course_id=enr['course_id'], level=enr['level'],
                  state='completed', certificate_id=cred['id'], accreditation=dict(batch_id=batch['batch_id'], root=batch['merkle_root'],
                  leaf=item['leaf'], anchor=batch['anchor']['status']), test=enr['test'])
    market = dict(kind='marketplace_badge', learner=enr['learner'], certificate_id=cred['id'], pathway=pw.get('code', ''),
                  floor=pw.get('marketplace', ''), state='awaiting_learner_consent_and_approval', test=enr['test'])
    work = dict(kind='workplace_eligibility', learner=enr['learner'], pathway=pw.get('code', ''), floor=pw.get('workplace', ''),
                role_hint=role_hint, state='awaiting_approval', test=enr['test'])
    reqs = [P.approval_request('permission_grant', enr['learner'], requested_by, at, scope='hfl-pass.com', role='hfl_pass_member',
                               reason=f'completed {enr["course_id"]} {enr["level"]}; HFL-Pass membership'),
            P.approval_request('publish', enr['learner'], requested_by, at, scope=pw.get('marketplace', '') or 'marketplace',
                               reason='show the certificate on the marketplace profile, once the learner agrees'),
            P.approval_request('publish', enr['learner'], requested_by, at, scope=pw.get('workplace', '') or 'workplace',
                               reason=f'open workplace desk eligibility for pathway {pw.get("code", "")}')]
    for r in reqs:
        r['CertificateId'] = cred['id']
    return dict(portal=portal, marketplace=market, workplace=work, approvals=reqs)


def decide(row, decided_by, at, status='Approved'):
    """A human admin decides an approval row. Nobody decides their own request or their own access."""
    P.check_code(decided_by)
    if decided_by in (row['Target'], row['RequestedBy']):
        raise JourneyError('INT-04: the person asking, or the person it is for, cannot decide it')
    if status not in ('Approved', 'Rejected'):
        raise JourneyError('status is Approved or Rejected')
    return dict(row, Status=status, DecidedBy=decided_by, DecidedAtUtc=at)


def grant_membership(row, admin_code, grants_before, roles=None):
    """Turn an Approved hfl_pass_member row into a grant, through portal_core's rules (admin grantor, not self, approved row)."""
    roles = roles or P.pload('roles.json')
    g = dict(grant_id='G-' + row['ApprovalId'][4:], grantee=dict(code=row['Target'], kind='human'), role='hfl_pass_member',
             scope=row['Scope'], granted_by=dict(code=admin_code, kind='human'), approval_id=row['ApprovalId'])
    P.validate_grant(g, roles, [row], grants_before)
    return g


def stage_matrix(rows):
    """rows: [{stage, outcome, live|stub, detail}] -> markdown table."""
    out = ['| Step | Outcome | Ran against | Detail |', '|---|---|---|---|']
    for r in rows:
        out.append(f'| {STAGE_LABEL.get(r["stage"], r["stage"])} | {r["outcome"]} | {r["ran_against"]} | {r["detail"]} |')
    return '\n'.join(out)
