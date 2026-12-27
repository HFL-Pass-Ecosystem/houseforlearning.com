"""Tests for tools/teams_build.py. Run: python3 -m unittest tests/test_teams_build.py"""
import json, os, pathlib, sys, tempfile, unittest
from unittest import mock
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import teams_build as T
import journey_adapters as A

COURSES = [dict(course_id='learn-flagship-gl-01', title='Sample course one'),
           dict(course_id='learn-flagship-gl-02', title='Sample course two')]


class PlanTests(unittest.TestCase):
    def test_lists_have_columns_and_title_is_skipped(self):
        for name in T.LIST_NAMES:
            s = T.list_schema(name)
            self.assertEqual(s['displayName'], name)
            names = [c['name'] for c in s['columns']]
            self.assertNotIn('Title', names)
            self.assertEqual(len(names), len(set(names)))

    def test_choice_columns_carry_choices(self):
        s = T.list_schema('LX Enrolments')
        test_col = next(c for c in s['columns'] if c['name'] == 'Test')
        self.assertEqual(test_col['choice']['choices'], ['Yes', 'No'])

    def test_one_channel_and_one_post_per_course(self):
        plan = T.build_plan(COURSES)
        self.assertEqual(len(plan['channels']), 2)
        self.assertEqual(len(plan['posts']), 2)
        self.assertEqual(plan['channels'][0]['displayName'], 'learn-flagship-gl-01 course')

    def test_post_keys_are_stable(self):
        a = T.build_plan(COURSES)['posts'][0]['idempotency_key']
        b = T.build_plan(COURSES)['posts'][0]['idempotency_key']
        self.assertEqual(a, b)
        self.assertEqual(len(a), 24)


class RunTests(unittest.TestCase):
    def test_local_mode_writes_plan_and_mirror(self):
        with tempfile.TemporaryDirectory() as td, mock.patch.dict(os.environ, {}, clear=True):
            rep = T.run(COURSES, out_dir=td)
            self.assertEqual(rep['sharepoint_mode'], 'local')
            self.assertEqual(rep['teams_mode'], 'local')
            self.assertTrue((pathlib.Path(td) / 'build_plan.json').exists())
            self.assertEqual(rep['lists'], 4)

    def test_not_set_up_lists_missing_settings_and_calls_nothing(self):
        with mock.patch.dict(os.environ, {}, clear=True), mock.patch.object(A.SharePoint, '_graph') as g:
            rep = T.run(COURSES)
            g.assert_not_called()
            self.assertEqual(rep['sharepoint_mode'], 'not_set_up')
            self.assertIn('HFL_SP_SITE_ID', rep['sharepoint_needs'])
            self.assertIn('HFL_TEAMS_TEAM_ID', rep['teams_needs'])
            self.assertEqual(rep['teams_mode'], 'not_set_up')

    def test_teams_requests_use_team_id_when_set(self):
        env = {'HFL_TEAMS_TEAM_ID': 'team-123'}
        with mock.patch.dict(os.environ, env, clear=True):
            t = T.Teams(A.SharePoint())
            reqs = t.requests_for(T.build_plan(COURSES))
            self.assertEqual(len(reqs), 4)
            self.assertTrue(all('/teams/team-123/' in p for _, p, _ in reqs))
            self.assertEqual(reqs[0][0], 'POST')


if __name__ == '__main__':
    unittest.main()
