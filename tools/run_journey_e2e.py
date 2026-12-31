#!/usr/bin/env python3
"""End-to-end test run of the course journey for every course in the catalogue.

  python3 tools/run_journey_e2e.py [--out DIR] [--at 2026-12-17T12:00:00Z]

Two runs, both reported:
  A. Real records (gate sweep): every course x level L1-L7 is enrolled for a TEST learner and walked forward on the real
     data (data/levels/*). It must stop where the real records say it stops. Today no unit has a human Check, Validation or
     Approval, so every course must stop before the certificate. A certificate here would be a failure.
  B. Fixture (pipe test): each course's L1 unit is copied as a clearly marked TEST unit with TEST reviewers, TEST learner
     and TEST admin (codes 9000-9999), and the whole journey runs: enrol, SharePoint plan, lesson and assessment, marking,
     certificate, signature, accreditation batch, verification, website return, membership decision and grant.

Each step records what it ran against: live (the real service answered), local (a stand-in on disk or a test key), or
not_set_up (settings missing). Only live counts as a live pass. Nothing here sends mail, takes payment or writes to a chain.
"""
import argparse, copy, datetime, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import levels_core as L
import portal_core as P
import journey_core as J
import journey_adapters as A

ROOT = pathlib.Path(__file__).resolve().parents[1]
SITE = 'houseforlearning.com'
TEST_PEOPLE = dict(author='A-9001', checker='U-9002', validator='U-9003', approver='U-9004', assessor='T-9005', issuer='U-9006',
                   superuser='U-9007', admin='U-9008', learner='L-9001')
TEST_APPROVERS = dict(reviewers=[{'id': TEST_PEOPLE['checker']}], validators=[{'id': TEST_PEOPLE['validator']}],
                      approvers=[{'id': TEST_PEOPLE['approver']}, {'id': TEST_PEOPLE['issuer']}])


def load_real():
    units = {u['unit_id']: u for u in L.load('units-L1.json')['units']}
    cat = json.loads((ROOT / 'site/assets/levels/catalogue.json').read_text(encoding='utf-8'))
    return units, cat, dict(approvers=L.load('approvers.json', {}), checks=L.load('checks.json', []),
                            validations=L.load('validations.json', []), approvals=L.load('approvals.json', []))


def sweep_real(units, cat, rec, at):
    """Run A: where does each real course x level stop?"""
    stops, certs = {}, 0
    for c in cat['courses']:
        for lvl in L.LEARNER_LEVELS:
            enr = J.enrol(SITE, c, lvl, TEST_PEOPLE['learner'], at, test=True)
            u = units.get(L.unit_id(c['course_id'], lvl))
            st = L.derive_status(u, rec['checks'], rec['approvals'], rec['approvers'], rec['validations'])
            if u is None:
                why = 'not drafted'
            elif not L.can_publish(u, st):
                why = f'unit {L.STATUS_LABEL[st]}, rights {u["rights_status"]}: lesson held back, no certificate'
            else:
                why = 'approved: ready for assessment'
            try:
                if u is not None:
                    J.prepare_certificate(enr, u, st, dict(passed=False), dict(id=TEST_PEOPLE['issuer'], kind='human'), rec['approvers'], at)
                    certs += 1
            except J.JourneyError:
                pass
            stops[why] = stops.get(why, 0) + 1
    return dict(journeys=len(cat['courses']) * 7, stops=stops, certificates=certs)


def fixture_unit(u):
    f = copy.deepcopy(u)
    f['course_id'] = 'test-' + u['course_id']
    f['unit_id'] = L.unit_id(f['course_id'], f['learner_level'])
    f['title'] = 'TEST ' + u['title']
    f['author'] = dict(id=TEST_PEOPLE['author'], kind='human')
    f['rights_status'] = 'owned'
    f['content_version'] = L.content_version(f)
    return f


def gate_records(f):
    base = dict(tenant='hfl', target=f['unit_id'], content_version=f['content_version'])
    return ([dict(base, checker=dict(id=TEST_PEOPLE['checker'], kind='human'))],
            [dict(base, validator=dict(id=TEST_PEOPLE['validator'], kind='human'))],
            [dict(base, approver=dict(id=TEST_PEOPLE['approver'], kind='human'))])


def run_fixture(units, cat, at, mirror, signer, sp):
    """Run B for every course. Returns per-step counts, artefacts for the pilot courses, and failures."""
    by_id = {c['course_id']: c for c in cat['courses']}
    steps = {s: 0 for s in J.STAGES + ['signed', 'verified', 'membership_granted']}
    fails, creds, journeys = [], [], []
    for uid, u in sorted(units.items()):
        c = by_id.get(u['course_id'])
        try:
            f = fixture_unit(u)
            fc = dict(copy.deepcopy(c), course_id=f['course_id'], title=f['title'])
            enr = J.enrol(SITE, fc, 'L1', TEST_PEOPLE['learner'], at, test=True); steps['enrol'] += 1
            chk, val, apr = gate_records(f)
            st = L.derive_status(f, chk, apr, TEST_APPROVERS, val)
            assert st == 'approved', st
            asm = J.build_assessment(f)
            files = J.lesson_files(f, st)
            assert files[0][0] == 'lesson.md'
            steps['populate'] += 1
            sub = dict(answer=f['body']['answer'], artefact_ref=f'urn:hfl:test-artefact:{f["unit_id"]}')
            res = J.mark(enr, asm, sub, dict(assessor=dict(id=TEST_PEOPLE['assessor'], kind='human'), knowledge_ok=True,
                                              rubric_met=asm['practical']['rubric']), at)
            assert res['passed'] and res['premark'] == 'match', res
            steps['assess'] += 1
            cred = J.prepare_certificate(enr, f, st, res, dict(id=TEST_PEOPLE['issuer'], kind='human'), TEST_APPROVERS, at); steps['certificate'] += 1
            cred, smode = signer.sign(cred)
            if smode['mode'] != 'not_set_up':
                assert signer.verify(cred); steps['signed'] += 1
            creds.append(cred)
            journeys.append(dict(enr=enr, unit=f, course=fc, asm=asm, files=files, res=res, cred=cred))
        except Exception as x:  # a failure is reported, never hidden
            fails.append(dict(unit=uid, step='enrol..certificate', error=f'{type(x).__name__}: {x}'[:300]))
    batch = J.accreditation_batch(creds, at); steps['accredit'] = len(batch['items'])
    tx, cmode = A.Chain().prepare(batch)
    grants = [dict(grant_id='G-seed', grantee=dict(code=TEST_PEOPLE['superuser'], kind='human'), role='superuser', scope='*',
                   granted_by=dict(code='U-0000', kind='human'), approval_id='APR-seed')]
    seed_rows = [dict(ApprovalId='APR-seed', ActionType='permission_grant', Target=TEST_PEOPLE['superuser'], RequestedRole='superuser', Scope='*',
                      Status='Approved', DecidedBy='U-0000'),
                 dict(ApprovalId='APR-admin', ActionType='permission_grant', Target=TEST_PEOPLE['admin'], RequestedRole='admin', Scope='*',
                      Status='Approved', DecidedBy=TEST_PEOPLE['superuser'])]
    grants.append(dict(grant_id='G-admin', grantee=dict(code=TEST_PEOPLE['admin'], kind='human'), role='admin', scope='*',
                       granted_by=dict(code=TEST_PEOPLE['superuser'], kind='human'), approval_id='APR-admin'))
    ok, bad = P.effective_grants(grants, P.pload('roles.json'), seed_rows)
    assert not bad, bad
    sp_result = dict(mode=sp.mode, done=0, needs=sp.need)
    pilots = {'test-learn-flagship-gl-01', 'test-learn-flagship-in-16-bookkeeping-and-accounting'}
    artefacts = {}
    for j in journeys:
        try:
            ok_v, why = J.verify_credential(j['cred'], batch)
            assert ok_v, why
            steps['verified'] += 1
            back = J.website_return(j['enr'], j['course'], j['cred'], batch, TEST_PEOPLE['admin'], at, j['unit']['body'].get('career_connection', ''))
            row = J.decide(back['approvals'][0], TEST_PEOPLE['superuser'], at)
            g = J.grant_membership(row, TEST_PEOPLE['admin'], ok)
            steps['return'] += 1; steps['membership_granted'] += 1
            item = next(i for i in batch['items'] if i['credential_id'] == j['cred']['id'])
            extra = [('03 Evidence', 'result.json', json.dumps(j['res'], indent=1)),
                     ('04 Certificate', 'certificate.json', json.dumps(j['cred'], indent=1, ensure_ascii=False)),
                     ('05 Accreditation', 'accreditation.json', json.dumps(dict(batch_id=batch['batch_id'], merkle_root=batch['merkle_root'],
                                                                                 anchor=batch['anchor'], item=item), indent=1))]
            ops = J.sharepoint_plan(j['enr'], j['files'], j['asm'], extra)
            r = sp.run(ops); steps['sharepoint'] += 1; sp_result['done'] += r.get('done', 0)
            if j['course']['course_id'] in pilots:
                artefacts[j['course']['course_id']] = dict(ops=ops, back=back, grant=g, decided=row)
        except Exception as x:
            fails.append(dict(unit=j['unit']['unit_id'], step='verify..return', error=f'{type(x).__name__}: {x}'[:300]))
    return dict(steps=steps, fails=fails, batch=batch, tx=tx, chain=cmode, sp=sp_result, artefacts=artefacts, units=len(units))


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(ROOT / 'audits' / 'journey-e2e' / 'latest'))
    ap.add_argument('--at', default=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))
    a = ap.parse_args(argv)
    out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
    units, cat, rec = load_real()
    real = sweep_real(units, cat, rec, a.at)
    signer = A.Signer(allow_test_key=True)
    sp = A.SharePoint(mirror_dir=out / 'sharepoint-mirror')
    fx = run_fixture(units, cat, a.at, out, signer, sp)
    n = fx['units']
    st = fx['steps']
    ran = lambda mode: {'live': 'live service', 'local': 'local stand-in', 'not_set_up': 'not set up', 'prepared_only': 'prepared, not sent'}[mode]
    rows = [
        dict(stage='enrol', outcome=f'{st["enrol"]}/{n} PASS (code)', ran_against='code only', detail='enrolment records from the catalogue; the live sign-up form was not submitted'),
        dict(stage='sharepoint', outcome=f'{st["sharepoint"]}/{n} PASS ({sp.mode})', ran_against=ran(sp.mode), detail=f'{fx["sp"]["done"]} operations; settings missing: {", ".join(fx["sp"]["needs"]) or "none"}'),
        dict(stage='populate', outcome=f'{st["populate"]}/{n} PASS (code)', ran_against='code only', detail='lesson + knowledge check + practical task and rubric from each unit'),
        dict(stage='assess', outcome=f'{st["assess"]}/{n} PASS (code)', ran_against='code only', detail='TEST assessor marked TEST submissions'),
        dict(stage='certificate', outcome=f'{st["certificate"]}/{n} prepared, {st["signed"]} signed ({signer.mode})', ran_against=ran(signer.mode),
             detail='Open Badges 3.0 / VC 2.0 shape; signed with an ephemeral TEST key' if signer.mode == 'local' else 'signing: ' + signer.mode),
        dict(stage='accredit', outcome=f'{st["accredit"]} in batch, {st["verified"]} proofs verified; NOT anchored', ran_against=ran(fx['chain']['mode']),
             detail=f'Merkle root {fx["batch"]["merkle_root"][:16]}...; no chain transaction'),
        dict(stage='return', outcome=f'{st["return"]}/{n} payloads, {st["membership_granted"]} TEST memberships granted (code)', ran_against='code only',
             detail='My courses record, marketplace badge and workplace desk requests, HFL-Pass member grant via an Approved row'),
    ]
    summary = dict(at=a.at, courses=len(cat['courses']), real_sweep=real, fixture_steps=st, fixture_failures=fx['fails'],
                   batch_root=fx['batch']['merkle_root'], anchor=fx['batch']['anchor'], anchor_tx_prepared=fx['tx'], chain=fx['chain'],
                   sharepoint=fx['sp'], signer=dict(mode=signer.mode, needs=getattr(signer, 'need', [])))
    (out / 'summary.json').write_text(json.dumps(summary, indent=1), encoding='utf-8')
    (out / 'pilot-artefacts.json').write_text(json.dumps(fx['artefacts'], indent=1, ensure_ascii=False), encoding='utf-8')
    md = [f'# Course journey end-to-end run, {a.at}', '',
          f'Courses in the catalogue: {len(cat["courses"])}. Units with an L1 draft: {n}.', '',
          '## A. Real records (gate sweep, TEST learner)', '',
          f'{real["journeys"]} course-level journeys walked on the real data. Certificates issued: {real["certificates"]} (expected 0 while no unit is Approved).', '']
    md += [f'- {k}: {v}' for k, v in sorted(real['stops'].items())]
    md += ['', '## B. Fixture run (every course, TEST people and TEST approvals)', '', J.stage_matrix(rows), '',
           f'Failures: {len(fx["fails"])}.'] + [f'- {f["unit"]} at {f["step"]}: {f["error"]}' for f in fx['fails'][:50]]
    (out / 'report.md').write_text('\n'.join(md) + '\n', encoding='utf-8')
    print('\n'.join(md))
    return 1 if fx['fails'] or real['certificates'] else 0


if __name__ == '__main__':
    sys.exit(main())
