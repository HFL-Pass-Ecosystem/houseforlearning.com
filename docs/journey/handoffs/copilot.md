# Handoff: Copilot

Shared context (applies to every agent):
- Repo: houseforlearning.com, branch claude/sharepoint-teams-build (PR 413, draft, stacked on PR 333 branch claude/course-journey-e2e).
- Read first: docs/journey/README.md and docs/journey/SHAREPOINT_TEAMS_BUILD_BRIEF.md.
- Code: tools/teams_build.py (plan builder, local mirror, live Graph path), tools/journey_adapters.py (SharePoint Graph adapter), tools/journey_core.py (learner folder paths, list rows), tests/test_teams_build.py, tests/test_journey.py.
- Run tests: python3 -m unittest tests/test_journey.py tests/test_teams_build.py (37 tests, currently passing).
- Known gap to fix: live welcome posts use the channel display name; Graph needs the channel id returned at creation.
- Rules: no third-party copyrighted book text in any list, channel, post or document. No limiting wording (phase, pilot, coming soon, not live, planned) in any output without the owner approving it. Do not publish, send, post or deploy anything outward. Secrets come only from environment settings, never files. Return your output as a file path plus a short summary; do not paste credentials.
- Owner-only inputs still missing: LX SharePoint site, Entra app with Sites.Selected write, HFL_TEAMS_TEAM_ID, rights decision for channel creation, named approvers, issuer signing key, chain choice.
Role: Microsoft 365 operator (SharePoint and Teams).
Task: draft the exact steps the owner will follow to create the LX site, the four lists from build_plan.json, and the Entra app with Sites.Selected, and what rights each step needs. Mark each step as owner-only or as something the agent can do with the connector.
Read: tools/teams_build.py (LISTS and list_schema), the brief section 2.
Do not create any site, list or app. Returns: a numbered runbook file.
