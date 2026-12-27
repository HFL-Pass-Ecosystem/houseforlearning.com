# SharePoint and Teams course build: brief for ChatGPT / Codex

Scope: the Learning Exchange ("LX") site and its Teams team, which the course journey writes into.
Code: `tools/teams_build.py`, `tools/journey_adapters.py` (SharePoint, Graph), `tests/test_teams_build.py`.
Run the tests: `python3 -m unittest tests/test_journey.py tests/test_teams_build.py` (37 tests).

## 1. Target
- One SharePoint site: "Learning Exchange (LX)". Not yet created. Owner must create it.
- Four lists: LX Enrolments, LX Courses, LX Approvals, LX Credentials (columns in `teams_build.LISTS`).
- Document layout per learner, course and level: `journey_core.sp_path` with folders 01 Lesson, 02 Assessment,
  03 Evidence, 04 Certificate, 05 Accreditation.
- One Teams channel per course, named `<course_code> course`, with one welcome post each.

## 2. Build order
1. Owner creates the LX site and the Entra app with Sites.Selected (write) on that site only.
2. `teams_build.run(courses, out_dir)` writes `build_plan.json` and mirrors the folders locally. Review this file first.
3. Create the lists from `build_plan.json["lists"]` (POST /sites/{id}/lists). Needs Sites.Manage or Selected rights.
4. Create channels (POST /teams/{team}/channels). Needs Team rights the app has been given.
5. Post welcome messages. KNOWN GAP: the live path posts to the channel's display name, but Graph needs the
   channel id returned by step 4. Fix: capture ids from step 4 and map them before posting.
6. Run `tools/run_journey_e2e.py` against the live site with a TEST learner code (9000-9999) and check the rows.

## 3. Acceptance tests
- Plan: lists have no duplicate columns; Title is not re-added; every course has one channel and one post.
- Local mirror: build_plan.json exists; SharePoint files appear under the learner path.
- Not set up: no Graph call is made; missing settings are listed by name.
- Live (after owner inputs): lists exist with the named columns; one TEST enrolment row is written and read back;
  the Teams channel exists and carries one post.

## 4. Blocked on the owner (see the message to the owner for the full list)
- LX site creation and the Entra app with Sites.Selected.
- Teams team id (HFL_TEAMS_TEAM_ID) and the rights decision for channel creation.
- Named approvers in data/levels/approvers.json and unit approvals (no certificate is issued until then).
- Issuer Ed25519 key and chain choice (not needed for SharePoint or Teams).

## 5. Limits and rules
- Teams and SharePoint writes are not published to learners. Nothing is sent outward without the owner's go-ahead.
- Book text: no third-party copyrighted text goes into lists, channels or posts. Lesson text stays held back until
  a unit is Approved and its rights are known.
- No limiting wording (phase, pilot, coming soon, not live) in any site, post or document without owner approval.
