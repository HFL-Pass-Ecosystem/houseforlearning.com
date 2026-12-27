#!/usr/bin/env python3
"""SharePoint and Teams build for the course journey (the Learning Exchange, "LX").

Builds a plan of everything the LX site and its Teams team need, then either:
  live          calls Microsoft Graph with the HFL_SP_* / HFL_TEAMS_* settings (never printed, never stored in files),
  local         writes the same plan as files under a folder, so the plan can be reviewed and tested with no tenant,
  not_set_up    lists the settings that are missing and does nothing.

Plan contents:
  - LX site lists with their columns (LX Enrolments, LX Courses, LX Approvals, LX Credentials)
  - one Teams channel per course (named by course code, not by title, so it stays stable)
  - a welcome post per channel, idempotent by key
  - the course-level folders are created by journey_core.sharepoint_plan, reused here unchanged

Nothing here is sent to learners. Channel posts are written under the owner's team only when HFL_TEAMS_TEAM_ID is set.
"""
import json, os, pathlib, sys, hashlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import journey_core as J
import journey_adapters as A

TEAMS_ENV = ['HFL_TEAMS_TEAM_ID']

# Column sets: name -> Graph column type. Kept to plain text, number, datetime, boolean and choice columns.
LISTS = {
    'LX Enrolments': dict(Title='text', EnrolmentId='text', CourseCode='text', Level='text', Learner='text',
                          Website='text', Term='text', Test='choice:Yes,No', IdempotencyKey='text'),
    'LX Courses': dict(Title='text', CourseCode='text', Levels='text', UnitsApproved='number', Status='text'),
    'LX Approvals': dict(Title='text', UnitId='text', Check='text', Validation='text', Approval='text',
                         ApprovedBy='text', ApprovedAt='datetime', RightsStatus='choice:Known,Pending,Unknown'),
    'LX Credentials': dict(Title='text', CredentialId='text', Learner='text', CourseCode='text', Level='text',
                           IssuedAt='datetime', BatchRoot='text', AnchorStatus='choice:prepared,anchored'),
}
LIST_NAMES = list(LISTS)


def list_schema(name):
    """Graph body for POST /sites/{site}/lists (column definitions)."""
    cols = []
    for col, kind in LISTS[name].items():
        if col == 'Title':
            continue  # Title already exists on every list
        if kind.startswith('choice:'):
            cols.append(dict(name=col, choice=dict(choices=kind.split(':', 1)[1].split(','), allowTextEntry=False)))
        elif kind == 'number':
            cols.append(dict(name=col, number={}))
        elif kind == 'datetime':
            cols.append(dict(name=col, dateTime={}))
        else:
            cols.append(dict(name=col, text={}))
    return dict(displayName=name, list=dict(template='genericList'), columns=cols)


def channel_name(course):
    """Stable channel name from the course code."""
    return f'{course["course_id"]} course'


def build_plan(courses):
    """courses: iterable of dicts with course_id and title. Returns lists, channels and welcome posts."""
    plan = dict(lists=[list_schema(n) for n in LIST_NAMES], channels=[], posts=[])
    for c in courses:
        plan['channels'].append(dict(displayName=channel_name(c), description=f'Learning Exchange: {c["course_id"]}',
                                     membershipType='standard'))
        body = f'Welcome to {c["title"]} ({c["course_id"]}). Your course space is in SharePoint under the LX site.'
        key = hashlib.sha256(f'welcome|{c["course_id"]}'.encode()).hexdigest()[:24]
        plan['posts'].append(dict(channel=channel_name(c), idempotency_key=key, content=body))
    return plan


class Teams:
    """Graph calls for channels and posts. Live only when HFL_TEAMS_TEAM_ID exists and the SharePoint app has Teams rights."""

    def __init__(self, sp):
        self.sp = sp  # reuse the token and settings of journey_adapters.SharePoint
        self.team = os.environ.get('HFL_TEAMS_TEAM_ID')
        self.need = [] if self.team else TEAMS_ENV

    def requests_for(self, plan):
        out = []
        for ch in plan['channels']:
            out.append(('POST', f'/teams/{self.team or "{team-id}"}/channels', ch))
        for p in plan['posts']:
            out.append(('POST', f'/teams/{self.team or "{team-id}"}/channels/{p["channel"]}/messages',
                        {'body': {'contentType': 'text', 'content': p['content']}}))
        return out


def run(courses, out_dir=None, dry=False):
    """Returns a report dict with the mode used for each part. out_dir set -> local mirror of the plan."""
    plan = build_plan(courses)
    sp = A.SharePoint(mirror_dir=out_dir)
    teams = Teams(sp)
    report = dict(lists=len(plan['lists']), channels=len(plan['channels']), posts=len(plan['posts']),
                  sharepoint_mode=sp.mode, sharepoint_needs=sp.need, teams_needs=teams.need)
    if out_dir:
        d = pathlib.Path(out_dir)
        d.mkdir(parents=True, exist_ok=True)
        (d / 'build_plan.json').write_text(json.dumps(plan, indent=1, ensure_ascii=False), encoding='utf-8')
        report['teams_mode'] = 'local'
    elif dry or sp.mode == 'not_set_up':
        report['teams_mode'] = 'not_set_up' if teams.need else 'dry'
    else:
        report['teams_mode'] = 'live'
        for method, path, body in teams.requests_for(plan):
            sp._graph(method, path, body)
    report['plan_ready'] = True
    return report


if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--courses', required=True, help='JSON file: list of {course_id, title}')
    ap.add_argument('--out', help='write the plan and mirror SharePoint files here (local mode)')
    a = ap.parse_args()
    courses = json.loads(pathlib.Path(a.courses).read_text(encoding='utf-8'))
    print(json.dumps(run(courses, a.out, dry=not a.out), indent=1))
