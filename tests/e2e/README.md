# End-to-end course test (TEST ONLY)

Runs every course page through the learning core in `netlify/functions/lms.mjs`, against a local
Postgres built from this repository's own `supabase/*.sql`. Each course gets a fictional TEST learner
(`@test.invalid` address), a placeholder TEST final check in the local database only, and goes:

S1 page has units, S2 enrol (test payment), S3 no certificate before finishing, S4 final check served
without answers, S5 wrong answers fail, S6 every unit done, S7 no certificate before passing,
S8 pass the final check, S9 certificate issued, S10 public verify, S11 learner dashboard,
S12 accreditation digest (dry run: unsigned Open Badges 3.0 style credential and a Merkle root, nothing
sent to any blockchain). S13 Marketplace listing, S14 Workplace talent pool and S15 HFL-Pass membership:
the holder offers the certificate with the consent tick, it stays hidden, a TEST facilitator approves it,
and it then shows on the public certificate links (`netlify/functions/credential-links.mjs`).

Pages that only list courses (hubs such as `learn-brazil-hub`: no units of their own and 20 or more links to
course pages) are not courses. They are reported as `LIST`, counted apart from courses, and pass L1 when every
course they link to exists in `site/` and can be joined. A page with no units and only a few course links is
still a failed course (S1).

No email is sent (RESEND/NOTIFY variables are cleared), no money moves, nothing touches the live database.

```bash
# a throwaway Postgres on port 5499 with a socket in /tmp/pgt, and the Supabase auth stubs in stub.sql
psql -h /tmp/pgt -p 5499 -U postgres -c "create database e2e"
psql -h /tmp/pgt -p 5499 -U postgres -d e2e -f tests/e2e/stub.sql
for f in supabase/schema.sql supabase/lms.sql supabase/migrations/*.sql; do psql -h /tmp/pgt -p 5499 -U postgres -d e2e -v ON_ERROR_STOP=1 -f $f; done
cd tests/e2e && npm install
node course-units.mjs ../.. /tmp/units.json /tmp/courses.txt
node run-e2e.mjs ../.. /tmp/units.json /tmp/courses.txt /tmp/e2e-out
```

Certificate links on their own (13 checks: consent, ownership, staff-only review, no self-approval,
withdraw, tampered records refused, HFL-Pass hand-off is a dry run and nothing leaves the machine):

```bash
cd tests/e2e && node --test credential-links.test.mjs
```

How pages are sorted into course, course list or no units (8 checks, no database needed):

```bash
cd tests/e2e && node --test course-units.test.mjs
```

Output: `e2e-results.csv` (one row per page, PASS/FAIL per stage), `e2e-summary.json` (`courses`, `pass`, `fail`
for course pages; `lists`, `listsPass`, `listsFail` for course-list pages) and `e2e-test-credentials.json`
(first 20 unsigned TEST credentials plus the batch Merkle root).
