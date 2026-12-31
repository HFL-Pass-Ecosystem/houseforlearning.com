# Course journey end-to-end run, 2026-12-17T14:00:00Z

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
| Accreditation batch (blockchain anchor) | 637 in batch, 637 proofs verified; NOT anchored | not set up | Merkle root 045359881ad56ea7...; no chain transaction |
| Back to the website: My courses, marketplace, workplace, HFL-Pass | 637/637 payloads, 637 TEST memberships granted (code) | code only | My courses record, marketplace badge and workplace desk requests, HFL-Pass member grant via an Approved row |

Failures: 0.

## C. Live service checks made from the project session (17 Dec 2026)

- Microsoft 365 (signed in as the HFL-Pass CEO account): the connector grants Files.ReadWrite.All and Sites.Read.All.
  It created the TEST learner space for the two pilot courses (learn-flagship-gl-01 and learn-flagship-in-16-bookkeeping-and-accounting)
  in the owner's private OneDrive folder "HFL Learning Exchange (TEST) course journey 2026-12-17": 13 folders and 10 files
  (lesson, assessment, result, certificate, accreditation for each), then read the certificate back and it matched. LIVE.
- Not possible with that connector: SharePoint list rows (LX Enrolments, LX Approvals, LX Credentials), new sites, pages,
  permissions, Power Automate flows. These need an app registration with Sites.Selected write on a Learning Exchange site.
- No Learning Exchange (LX) SharePoint site exists yet in the tenant (searched for "Learning" and "LX").
- Certificate signing: an ephemeral TEST Ed25519 key only. No issuer key exists.
- Blockchain: no chain, wallet or RPC chosen; the batch root was prepared, not sent. Nothing was anchored.
- Website enrolment, marketplace, workplace and HFL-Pass membership: run in code only; no live form was submitted and
  no member account was created or changed on any website.
