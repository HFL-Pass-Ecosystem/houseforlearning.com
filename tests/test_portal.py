"""Learner portal tests (tools/portal_core.py, tools/build_portal.py). Run: python3 -m unittest tests.test_portal
Register ids: OPS-11 authorised actions, INT-04 no self-approval, LMS-07/INT-02 privacy, INT-03/LMS-05 idempotency."""
import csv, json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import portal_core as P

ROLES = P.pload('roles.json')
AT = '2026-12-14T06:00:00Z'


def apr(target, role, decided_by='U-0001', status='Approved', action='permission_grant', scope='*', aid=None):
    return dict(ApprovalId=aid or f'APR-{target}-{role}', ActionType=action, Target=target, RequestedRole=role, Scope=scope, Status=status, DecidedBy=decided_by)


def grant(gid, grantee, role, by, kind='human', by_kind='human', scope='*', aid=None):
    return dict(grant_id=gid, grantee=dict(code=grantee, kind=kind), role=role, scope=scope, granted_by=dict(code=by, kind=by_kind),
                approval_id=aid or f'APR-{grantee}-{role}')


SEED = grant('G-1', 'U-0001', 'superuser', 'U-0000')
SEED_APR = apr('U-0001', 'superuser', decided_by='U-0000')


class GrantsOPS11(unittest.TestCase):
    def run_grants(self, grants, approvals):
        return P.effective_grants(grants, ROLES, approvals)

    def test_seed_then_admin_then_trainer(self):
        g = [SEED, grant('G-2', 'U-0002', 'admin', 'U-0001'), grant('G-3', 'T-0001', 'trainer', 'U-0002')]
        a = [SEED_APR, apr('U-0002', 'admin'), apr('T-0001', 'trainer', decided_by='U-0002')]
        ok, bad = self.run_grants(g, a)
        self.assertEqual([x['grant_id'] for x in ok], ['G-1', 'G-2', 'G-3'], bad)
        self.assertIn('trainer', P.roles_of('T-0001', ok))
        self.assertTrue(P.can('T-0001', 'view_cohort_progress', ok, ROLES))
        self.assertFalse(P.can('L-0009', 'check', ok, ROLES))

    def test_no_approval_row_refused(self):
        ok, bad = self.run_grants([SEED, grant('G-2', 'U-0002', 'admin', 'U-0001')], [SEED_APR])
        self.assertEqual(len(ok), 1); self.assertIn('no LX Approvals row', bad[0]['reason'])

    def test_pending_row_refused(self):
        ok, bad = self.run_grants([SEED, grant('G-2', 'U-0002', 'admin', 'U-0001')], [SEED_APR, apr('U-0002', 'admin', status='Pending')])
        self.assertIn('Pending', bad[0]['reason'])

    def test_wrong_scope_or_role_refused(self):
        g = [SEED, grant('G-2', 'T-0001', 'trainer', 'U-0001', scope='learn-flagship-gl-01')]
        ok, bad = self.run_grants(g, [SEED_APR, apr('T-0001', 'trainer', scope='*')])
        self.assertIn('different person, role or scope', bad[0]['reason'])

    def test_self_grant_refused(self):
        g = [SEED, grant('G-2', 'U-0001', 'admin', 'U-0001')]
        ok, bad = self.run_grants(g, [SEED_APR, apr('U-0001', 'admin')])
        self.assertIn('themselves', bad[0]['reason'])

    def test_self_decided_approval_refused(self):
        g = [SEED, grant('G-2', 'U-0002', 'admin', 'U-0001')]
        ok, bad = self.run_grants(g, [SEED_APR, apr('U-0002', 'admin', decided_by='U-0002')])
        self.assertIn('INT-04', bad[0]['reason'])

    def test_ai_grantor_refused(self):
        g = [SEED, grant('G-2', 'A-0001', 'author', 'U-0001', by_kind='ai')]
        ok, bad = self.run_grants(g, [SEED_APR, apr('A-0001', 'author')])
        self.assertIn('an AI never does', bad[0]['reason'])

    def test_people_only_role_to_ai_refused(self):
        g = [SEED, grant('G-2', 'A-0002', 'reviewer', 'U-0001', kind='ai')]
        ok, bad = self.run_grants(g, [SEED_APR, apr('A-0002', 'reviewer')])
        self.assertIn('people only', bad[0]['reason'])

    def test_ai_may_hold_author(self):
        g = [SEED, grant('G-2', 'A-0003', 'author', 'U-0001', kind='ai')]
        ok, bad = self.run_grants(g, [SEED_APR, apr('A-0003', 'author')])
        self.assertEqual(len(ok), 2, bad)

    def test_admin_cannot_grant_approver_or_admin(self):
        g = [SEED, grant('G-2', 'U-0002', 'admin', 'U-0001'), grant('G-3', 'U-0003', 'approver', 'U-0002'), grant('G-4', 'U-0004', 'admin', 'U-0002')]
        a = [SEED_APR, apr('U-0002', 'admin'), apr('U-0003', 'approver'), apr('U-0004', 'admin')]
        ok, bad = self.run_grants(g, a)
        self.assertEqual({b['grant_id'] for b in bad}, {'G-3', 'G-4'})

    def test_learner_cannot_grant(self):
        ok, bad = self.run_grants([grant('G-1', 'T-0001', 'trainer', 'L-0001')], [apr('T-0001', 'trainer')])
        self.assertEqual(len(bad), 1)

    def test_seed_without_owner_approval_refused(self):
        ok, bad = self.run_grants([SEED], [])
        self.assertEqual(len(bad), 1)

    def test_committed_grants_are_valid(self):
        ok, bad = P.effective_grants(P.pload('grants.json', []), ROLES, P.pload('approvals_lx.json', []))
        self.assertEqual(bad, [])


class ApprovalRequests(unittest.TestCase):
    def test_request_is_pending_and_idempotent(self):
        a = P.approval_request('permission_grant', 'T-0001', 'T-0001', AT, role='trainer', reason='run cohort')
        b = P.approval_request('permission_grant', 'T-0001', 'T-0001', AT, role='trainer', reason='run cohort')
        self.assertEqual(a['Status'], 'Pending'); self.assertEqual(a['DecidedBy'], '')
        rows, added = P.upsert([], a); rows, again = P.upsert(rows, b)
        self.assertTrue(added); self.assertFalse(again); self.assertEqual(len(rows), 1)

    def test_every_consequential_action_is_known(self):
        for act in ('publish', 'share', 'permission_grant', 'permission_revoke', 'group_member', 'external_send', 'delete'):
            self.assertIn(act, P.pload('lx_lists.json')['approval_actions'])
        with self.assertRaises(P.PortalError):
            P.approval_request('make_live_now', 'learn-flagship-gl-01', 'U-0001', AT)

    def test_unknown_role_refused(self):
        with self.assertRaises(P.PortalError):
            P.approval_request('permission_grant', 'T-0001', 'T-0001', AT, role='owner')

    def test_columns_match_list_contract(self):
        a = P.approval_request('permission_grant', 'T-0001', 'T-0001', AT, role='trainer')
        self.assertEqual(set(a), set(P.pload('lx_lists.json')['lists']['LX Approvals']))


class PrivacyLMS07(unittest.TestCase):
    def test_names_refused_as_codes(self):
        for bad in ('Sanjay', 'someone@example.com', '+971 50 123 4567', 'L-1', 'X-0001'):
            with self.assertRaises(P.PortalError):
                P.check_code(bad)

    def test_contact_data_in_reason_refused(self):
        with self.assertRaises(P.PortalError):
            P.approval_request('permission_grant', 'T-0001', 'T-0001', AT, role='trainer', reason='call me on +971 50 123 4567')
        with self.assertRaises(P.PortalError):
            P.approval_request('permission_grant', 'T-0001', 'T-0001', AT, role='trainer', reason='mail me at a@b.co')


class Terms(unittest.TestCase):
    def test_quarters(self):
        self.assertEqual(P.term_of('2026-12-14')['name'], '2026 Term 4')
        self.assertEqual(P.term_of('2026-12-14')['end'], '2026-12-31')
        self.assertEqual(P.term_of('2026-02-28')['end'], '2026-03-31')
        self.assertEqual(P.term_of('2026-05-01')['id'], '2026-Q2')

    def test_past(self):
        self.assertTrue(P.is_past(dict(enrolled_at='2026-09-30'), '2026-12-14'))
        self.assertFalse(P.is_past(dict(enrolled_at='2026-12-01', total=5, done=[0, 1]), '2026-12-14'))
        self.assertTrue(P.is_past(dict(enrolled_at='2026-12-01', total=2, done=[0, 1]), '2026-12-14'))


class LXRows(unittest.TestCase):
    CAT = json.loads((ROOT / 'site/assets/levels/catalogue.json').read_text(encoding='utf-8'))

    def test_all_637_courses_times_7(self):
        rows = P.lx_course_rows(self.CAT)
        self.assertEqual(len(self.CAT['courses']), 637)
        self.assertEqual(len(rows), 637 * 7)
        self.assertEqual(len({r['IdempotencyKey'] for r in rows}), len(rows))

    def test_website_limited(self):
        with self.assertRaises(P.PortalError):
            P.lx_course_rows(self.CAT, site='example.com')

    def test_envelope(self):
        e = P.envelope('1_CREATED', 'AGT-CLD-WORKFORCE', 'AGT-COP-AUDIT', 'learn-flagship-gl-01', 'L1', {'x': 1}, AT)
        self.assertEqual(e['Status'], 'QUEUED_FOR_REVIEW')
        self.assertEqual(set(e), set(P.pload('lx_lists.json')['lists']['LX Sandesha Post Office']))
        with self.assertRaises(P.PortalError):
            P.envelope('5_LIVE', 'AGT-CLD-WORKFORCE', 'AGT-COP-AUDIT', 'learn-flagship-gl-01', 'L1', {}, AT)
        with self.assertRaises(P.PortalError):
            P.envelope('1_CREATED', 'AGT-UNKNOWN', 'AGT-COP-AUDIT', 'learn-flagship-gl-01', 'L1', {}, AT)
        with self.assertRaises(Exception):
            P.envelope('1_CREATED', 'AGT-CLD-WORKFORCE', 'AGT-COP-AUDIT', 'learn-flagship-gl-01', 'OLD-L1', {}, AT)


class Pathway1Map(unittest.TestCase):
    def test_map(self):
        m = json.loads((ROOT / 'data/levels/lx_pathway1_map.json').read_text(encoding='utf-8'))['rows']
        ids = {c['course_id']: c for c in json.loads((ROOT / 'data/levels/courses.json').read_text(encoding='utf-8'))['courses']}
        live = [r for r in m if r['match'] != 'duplicate']
        self.assertEqual(sorted(r['lx_id'] for r in live), list(range(1, 86)))
        self.assertEqual(len({r['course_id'] for r in live}), 85)
        self.assertTrue(all(r['course_id'] in ids for r in live))
        self.assertEqual(sum(r['match'] == 'renamed' for r in live), 3)
        self.assertEqual({r['lx_id']: r['duplicate_of'] for r in m if r['match'] == 'duplicate'}, {86: 78, 87: 27, 88: 12})


class ServedPage(unittest.TestCase):
    def test_page_and_feed(self):
        t = (ROOT / 'site/my-courses.html').read_text(encoding='utf-8')
        for want in ('id="mc-enrolled"', 'id="mc-past"', 'id="mc-all"', 'id="mc-sort"', 'id="mc-fav"', 'id="mc-req"', 'assets/my-courses.js', 'assets/access.js'):
            self.assertIn(want, t)
        self.assertNotIn('<script>', t)
        low = t.lower()
        for word in ('guarantee', 'accredited', 'certified'):
            self.assertNotIn(word, low, word)
        feed = json.loads((ROOT / 'site/assets/portal/portal.json').read_text(encoding='utf-8'))
        self.assertNotIn('grants', feed)
        self.assertEqual(feed['communities'], {})

    def test_exports_private_and_complete(self):
        self.assertFalse((ROOT / 'site/assets/portal/lx-courses.csv').exists())
        with (ROOT / 'data/portal/lx-export/lx-courses.csv').open(encoding='utf-8') as f:
            self.assertEqual(sum(1 for _ in csv.DictReader(f)), 637 * 7)

    def test_js_key_matches_python(self):
        """The browser request form must produce the same idempotency key as portal_core."""
        js = ("const c=require('crypto');const k='IK-'+c.createHash('sha256').update(['approval','permission_grant','T-0001','trainer','*','T-0001'].join('|'))"
              ".digest('hex').slice(0,20);process.stdout.write(k)")
        try:
            out = subprocess.run(['node', '-e', js], capture_output=True, text=True, timeout=20).stdout
        except FileNotFoundError:
            self.skipTest('node not installed')
        self.assertEqual(out, P.idem('approval', 'permission_grant', 'T-0001', 'trainer', '*', 'T-0001'))
        src = (ROOT / 'site/assets/my-courses.js').read_text(encoding='utf-8')
        self.assertIn("idem(['approval', 'permission_grant', code, role, scope, code])", src)


if __name__ == '__main__':
    unittest.main()
