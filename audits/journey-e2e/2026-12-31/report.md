# Course journey end-to-end run, 2026-12-31T22:23:00Z

Courses in the catalogue: 637. Units with an L1 draft: 637.

## A. Real records (gate sweep, TEST learner)

4459 course-level journeys walked on the real data. Certificates issued: 0 (expected 0 while no unit is Approved).

- not drafted: 3822
- unit Made (draft), rights pending: lesson held back, no certificate: 637

## B. Fixture run (every course, TEST people and TEST approvals)

| Step | Outcome | Ran against | Detail |
|---|---|---|---|
| Website enrolment | 637/637 PASS (code) | code only | enrolment records from the catalogue; the live sign-up form was not submitted |
| SharePoint learner space | 637/637 PASS (local) | local stand-in | 7644 operations; settings missing: HFL_SP_TENANT_ID, HFL_SP_CLIENT_ID, HFL_SP_CLIENT_SECRET, HFL_SP_SITE_ID, HFL_SP_DRIVE_ID |
| Lesson and assessment populated | 637/637 PASS (code) | code only | lesson + knowledge check + practical task and rubric from each unit |
| Assessment marked (human-checked) | 637/637 PASS (code) | code only | TEST assessor marked TEST submissions |
| Certificate prepared | 637/637 prepared, 637 signed (local) | local stand-in | Open Badges 3.0 / VC 2.0 shape; signed with an ephemeral TEST key |
| Accreditation batch (blockchain anchor) | 637 in batch, 637 proofs verified; NOT anchored | not set up | Merkle root c53e324b787029d3...; no chain transaction |
| Back to the website: My courses, marketplace, workplace, HFL-Pass | 637/637 payloads, 637 TEST memberships granted (code) | code only | My courses record, marketplace badge and workplace desk requests, HFL-Pass member grant via an Approved row |

Failures: 0.

## C. Course pages through the learning core (TEST learners, local database)

Run with `tests/e2e` on commit `313c7ca` (the commit live on 31 December 2026), against a throwaway local Postgres built from
this repository's own `supabase/*.sql`. One fictional TEST learner per course, a placeholder TEST final check, no email, no
money, nothing sent to any chain.

| What | Result |
|---|---|
| Course pages (715 with modules, 85 with a lesson outline) | 800 of 800 pass all 15 stages, S1 to S15 |
| Course-list pages (hubs) | 6 of 6 pass L1: every course they link to exists and can be joined (394 links) |
| Pages with no units | 0 |

The six list pages are `learn-brazil-hub` (55 courses), `learn-flagship-in` (35), and `learn-loc-ge-hub`, `learn-loc-hk-hub`,
`learn-loc-ky-hub`, `learn-loc-mx-hub` (76 each). Before this run they were counted as six failed courses, because they have
no units of their own. They are now checked as lists and counted apart from courses.

The same run on a made-up site shows the checks still bite: a course page that lost its units fails S1, and a list that
links to a missing page or to a page without units fails L1.

## D. Other suites on the same commit

| Suite | Result |
|---|---|
| `python3 -m unittest tests/test_levels.py tests/test_portal.py` | 76 tests, OK |
| `python3 -m unittest tests/test_journey.py` | 30 tests, OK |
| `node --test tests/*.test.mjs` | 29 pass, 0 fail |
| `tests/e2e/credential-links.test.mjs` | 13 pass, 0 fail |
| `tests/e2e/course-units.test.mjs` (new) | 8 pass, 0 fail |

## E. The live site at the time of the run

Read-only checks of https://houseforlearning.com on 31 December 2026 at 22:23 UTC. Nothing was written.

| Checked | Answer |
|---|---|
| `/healthz`, a course page, a course-list page, `certificate.html`, `credentials.html`, `pramana.html`, `my-courses.html`, `marketplace.html`, `workplace.html` | 200, pages are served |
| `POST /api/auth` (who am I) | 503, "Members area is not switched on yet" |
| `POST /api/lms` (check a certificate code) | 503, "Learning area is not switched on yet" |
| `POST /api/credential-links` | 503, "Certificate links are not switched on yet" |
| `GET /api/chain` | 503, "Chain is not switched on yet" |

So the whole journey passes in test, and on the live site the member records are not switched on: joining and progress stay
in the visitor's own browser, and no certificate can be issued or checked there yet. The steps to switch it on, and what
stays paused after that, are in `docs/SWITCH-ON-RENDER.md`.

## What still stands between a real learner and a real certificate

1. The three database settings on the live host (owner step, see `docs/SWITCH-ON-RENDER.md`).
2. A mail sender for sign-up emails to people outside the team.
3. Reviewed final checks loaded privately for each course (`docs/assessment-key-incident.md`): none are loaded, so
   certificates stay paused by design. This run used placeholder TEST checks only.
4. For the catalogue courses in the levels records: units Approved by named people. None of the 637 drafted units is
   Approved today, so that journey stops before the certificate by design (section A).
5. A joining rule for real learners: the server records a test payment and takes no money.
