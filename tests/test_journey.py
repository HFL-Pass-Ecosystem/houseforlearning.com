"""Course journey tests (tools/journey_core.py, tools/journey_adapters.py, tools/run_journey_e2e.py).
Run: python3 -m unittest tests.test_journey"""
import copy, json, os, pathlib, subprocess, sys, tempfile, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import levels_core as L
import journey_core as J
import journey_adapters as A
import run_journey_e2e as R

AT = '2026-12-17T14:00:00Z'
UNITS, CAT, REC = R.load_real()
REAL = UNITS['learn-flagship-gl-01--L1']
COURSE = next(c for c in CAT['courses'] if c['course_id'] == 'learn-flagship-gl-01')
P = R.TEST_PEOPLE
HUMAN = lambda code: dict(id=code, kind='human')


def fixture():
    f = R.fixture_unit(REAL)
    chk, val, apr = R.gate_records(f)
    st = L.derive_status(f, chk, apr, R.TEST_APPROVERS, val)
    fc = dict(copy.deepcopy(COURSE), course_id=f['course_id'], title=f['title'])
    enr = J.enrol('houseforlearning.com', fc, 'L1', P['learner'], AT, test=True)
    asm = J.build_assessment(f)
    res = J.mark(enr, asm, dict(answer=f['body']['answer'], artefact_ref='urn:x'),
                 dict(assessor=HUMAN(P['assessor']), knowledge_ok=True, rubric_met=asm['practical']['rubric']), AT)
    return f, st, fc, enr, asm, res


class RealDataGates(unittest.TestCase):
    def test_real_draft_unit_never_gives_a_certificate(self):
        st = L.derive_status(REAL, REC['checks'], REC['approvals'], REC['approvers'], REC['validations'])
        self.assertEqual(st, 'draft')
        enr = J.enrol('houseforlearning.com', COURSE, 'L1', 'L-9001', AT, test=True)
        with self.assertRaisesRegex(J.JourneyError, 'Approved unit'):
            J.prepare_certificate(enr, REAL, st, dict(passed=True), HUMAN('U-9006'), R.TEST_APPROVERS, AT)

    def test_real_draft_lesson_is_withheld(self):
        self.assertEqual(J.lesson_files(REAL, 'draft')[0][0], 'lesson-withheld.md')

    def test_sweep_issues_no_certificate(self):
        out = R.sweep_real(UNITS, CAT, REC, AT)
        self.assertEqual(out['certificates'], 0)
        self.assertEqual(out['journeys'], len(CAT['courses']) * 7)


class Enrolment(unittest.TestCase):
    def test_unknown_site_refused(self):
        with self.assertRaises(J.JourneyError):
            J.enrol('example.com', COURSE, 'L1', 'L-9001', AT, test=True)

    def test_test_flag_must_match_code(self):
        with self.assertRaises(J.JourneyError):
            J.enrol('houseforlearning.com', COURSE, 'L1', 'L-0001', AT, test=True)
        with self.assertRaises(J.JourneyError):
            J.enrol('houseforlearning.com', COURSE, 'L1', 'L-9001', AT, test=False)

    def test_email_is_not_a_learner_code(self):
        with self.assertRaises(Exception):
            J.enrol('houseforlearning.com', COURSE, 'L1', 'someone@example.com', AT, test=True)

    def test_idempotent(self):
        a = J.enrol('houseforlearning.com', COURSE, 'L1', 'L-9001', AT, test=True)
        b = J.enrol('houseforlearning.com', COURSE, 'L1', 'L-9001', '2026-12-18T00:00:00Z', test=True)
        self.assertEqual(a['enrolment_id'], b['enrolment_id'])


class Marking(unittest.TestCase):
    def setUp(self):
        self.f, self.st, self.fc, self.enr, self.asm, self.res = fixture()

    def test_pass(self):
        self.assertTrue(self.res['passed'])
        self.assertEqual(self.res['premark'], 'match')

    def test_self_marking_refused(self):
        with self.assertRaisesRegex(J.JourneyError, 'own work'):
            J.mark(self.enr, self.asm, dict(answer='No', artefact_ref='urn:x'), dict(assessor=HUMAN(P['learner']), knowledge_ok=True), AT)

    def test_ai_marking_refused(self):
        with self.assertRaisesRegex(J.JourneyError, 'human'):
            J.mark(self.enr, self.asm, dict(answer='No', artefact_ref='urn:x'), dict(assessor=dict(id='T-9005', kind='ai'), knowledge_ok=True), AT)

    def test_quiz_alone_refused(self):
        with self.assertRaisesRegex(J.JourneyError, 'quiz alone'):
            J.mark(self.enr, self.asm, dict(answer='No'), dict(assessor=HUMAN(P['assessor']), knowledge_ok=True), AT)

    def test_rubric_short_fails(self):
        r = J.mark(self.enr, self.asm, dict(answer='No', artefact_ref='urn:x'),
                   dict(assessor=HUMAN(P['assessor']), knowledge_ok=True, rubric_met=self.asm['practical']['rubric'][:1]), AT)
        self.assertFalse(r['passed'])

    def test_wrong_answer_premark(self):
        self.assertEqual(J.premark(self.asm, 'Yes, always')['premark'], 'no_match')


class Certificates(unittest.TestCase):
    def setUp(self):
        self.f, self.st, self.fc, self.enr, self.asm, self.res = fixture()

    def cert(self, issuer=None):
        return J.prepare_certificate(self.enr, self.f, self.st, self.res, issuer or HUMAN(P['issuer']), R.TEST_APPROVERS, AT)

    def test_issue_and_mark_test(self):
        c = self.cert()
        self.assertTrue(c['name'].startswith('TEST'))
        self.assertEqual(c['name'].count('TEST'), 1)
        self.assertTrue(c['hflRecord']['test'])
        self.assertNotIn(P['learner'], json.dumps(c['credentialSubject']))  # learner code only as a hash

    def test_ai_issuer_refused(self):
        with self.assertRaisesRegex(J.JourneyError, 'named human'):
            self.cert(dict(id=P['issuer'], kind='ai'))

    def test_assessor_cannot_issue(self):
        with self.assertRaisesRegex(J.JourneyError, 'someone other'):
            self.cert(HUMAN(P['assessor']))

    def test_unlisted_issuer_refused(self):
        with self.assertRaisesRegex(J.JourneyError, 'not a named approver'):
            self.cert(HUMAN('U-9099'))

    def test_stale_result_refused(self):
        f2 = dict(self.f, content_version='0' * 16)
        with self.assertRaises(J.JourneyError):
            J.prepare_certificate(self.enr, f2, 'approved', self.res, HUMAN(P['issuer']), R.TEST_APPROVERS, AT)

    def test_signature_and_tamper(self):
        s = A.Signer(allow_test_key=True)
        if s.mode == 'not_set_up':
            self.skipTest('cryptography not installed')
        c, m = s.sign(self.cert())
        self.assertEqual(m['mode'], 'local')
        self.assertTrue(s.verify(c))
        bad = dict(c, name='changed')
        self.assertFalse(s.verify(bad))

    def test_test_key_never_signs_real(self):
        s = A.Signer(allow_test_key=True)
        if s.mode != 'local':
            self.skipTest('a real key is set or cryptography is missing')
        c = self.cert()
        c['hflRecord'] = dict(c['hflRecord'], test=False)
        with self.assertRaises(J.JourneyError):
            s.sign(c)


class Accreditation(unittest.TestCase):
    def test_merkle_all_sizes(self):
        for n in range(1, 12):
            leaves = [J.sha256(i) for i in range(n)]
            root = J.merkle_levels(leaves)[-1][0]
            for i in range(n):
                self.assertTrue(J.verify_proof(leaves[i], J.merkle_proof(leaves, i), root))
            self.assertFalse(J.verify_proof(J.sha256('x'), J.merkle_proof(leaves, 0), root))

    def test_batch_verify_tamper_and_anchor(self):
        f, st, fc, enr, asm, res = fixture()
        c = J.prepare_certificate(enr, f, st, res, HUMAN(P['issuer']), R.TEST_APPROVERS, AT)
        b = J.accreditation_batch([c], AT)
        self.assertEqual(b['anchor']['status'], 'prepared')
        ok, why = J.verify_credential(c, b)
        self.assertTrue(ok); self.assertIn('not yet anchored', why)
        self.assertFalse(J.verify_credential(dict(c, name='forged'), b)[0])
        with self.assertRaises(J.JourneyError):
            J.record_anchor(b, 'polygon', '')
        self.assertIn('anchored on polygon', J.verify_credential(c, J.record_anchor(b, 'polygon', '0xabc'))[1])

    def test_chain_adapter_never_sends(self):
        tx, m = A.Chain().prepare(dict(merkle_root='ab' * 32))
        self.assertFalse(m['sent'])
        self.assertTrue(tx['data'].endswith('ab' * 32))


class WebsiteReturn(unittest.TestCase):
    def setUp(self):
        f, st, fc, enr, asm, res = fixture()
        self.c = J.prepare_certificate(enr, f, st, res, HUMAN(P['issuer']), R.TEST_APPROVERS, AT)
        self.b = J.accreditation_batch([self.c], AT)
        self.back = J.website_return(enr, fc, self.c, self.b, P['admin'], AT)

    def test_everything_pending(self):
        self.assertTrue(all(r['Status'] == 'Pending' for r in self.back['approvals']))
        self.assertEqual(self.back['marketplace']['state'], 'awaiting_learner_consent_and_approval')
        self.assertTrue(self.back['marketplace']['floor'].startswith('https://hfl-phygital-markets.com/'))

    def test_learner_cannot_decide_own_membership(self):
        with self.assertRaises(J.JourneyError):
            J.decide(self.back['approvals'][0], P['learner'], AT)
        with self.assertRaises(J.JourneyError):
            J.decide(self.back['approvals'][0], P['admin'], AT)  # the requester

    def test_membership_grant_needs_admin(self):
        row = J.decide(self.back['approvals'][0], P['superuser'], AT)
        with self.assertRaises(Exception):
            J.grant_membership(row, P['admin'], [])  # the admin holds no admin grant yet


class SharePointPlan(unittest.TestCase):
    def test_plan_and_graph_requests(self):
        f, st, fc, enr, asm, res = fixture()
        ops = J.sharepoint_plan(enr, J.lesson_files(f, st), asm)
        self.assertTrue(ops[0]['path'].startswith('HFL Learning Exchange (TEST)/'))
        self.assertEqual(len({o['idempotency_key'] for o in ops}), len(ops))
        reqs = A.SharePoint().graph_requests(ops)
        self.assertEqual({m for m, _, _ in reqs}, {'POST', 'PUT'})
        self.assertTrue(any('/lists/LX%20Enrolments/items' in p for _, p, _ in reqs))

    def test_not_set_up_does_nothing(self):
        for k in A.SP_ENV:
            os.environ.pop(k, None)
        self.assertEqual(A.SharePoint().run([])['mode'], 'not_set_up')

    def test_local_mirror(self):
        f, st, fc, enr, asm, res = fixture()
        with tempfile.TemporaryDirectory() as d:
            r = A.SharePoint(mirror_dir=d).run(J.sharepoint_plan(enr, J.lesson_files(f, st), asm))
            self.assertEqual(r['mode'], 'local')
            self.assertTrue(list(pathlib.Path(d).rglob('lesson.md')))


class WholeRun(unittest.TestCase):
    def test_every_course_end_to_end(self):
        with tempfile.TemporaryDirectory() as d:
            p = subprocess.run([sys.executable, str(ROOT / 'tools' / 'run_journey_e2e.py'), '--out', d, '--at', AT], capture_output=True, text=True)
            self.assertEqual(p.returncode, 0, p.stdout[-3000:] + p.stderr[-2000:])
            s = json.loads((pathlib.Path(d) / 'summary.json').read_text())
            n = len(UNITS)
            self.assertEqual(s['fixture_failures'], [])
            for k in ('enrol', 'populate', 'assess', 'certificate', 'sharepoint', 'return', 'verified', 'membership_granted'):
                self.assertEqual(s['fixture_steps'][k], n, k)
            self.assertEqual(s['anchor']['status'], 'prepared')
            self.assertEqual(s['real_sweep']['certificates'], 0)


if __name__ == '__main__':
    unittest.main()
