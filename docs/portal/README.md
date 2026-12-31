# Learner portal: My courses (draft)

Stacked on the course levels data layer (docs/levels/README.md). Built by `tools/build_portal.py` (in `rebuild_all`).

## What a learner sees: `site/my-courses.html`
- **Enrolled this term** and **Past enrolments**, with Favourite (star), Course, Nickname, Term, Enrolled as, Published
  (course page open, and how many of the 7 levels are approved), Progress, and the L1-L7 gates (M, C, V, A).
  Enrolments and progress come from `assets/access.js` (`window.HFLAccess`): the member account when signed in, this browser otherwise.
- **All courses**: all 637 from `assets/levels/catalogue.json`, with search, collection filter, sort (name, collection, wave,
  most levels made), favourites only, and 50 per page.
- **Ask for a role**: prepares a Pending row for LX Approvals (same idempotency key as `portal_core.approval_request`).
  It sends nothing and grants nothing.
- **Communities and the Learning Exchange**: lists only community links that have an approval id (none yet).
- Favourites and nicknames are kept in this browser (`localStorage hfl_portal`). Moving them to the member account is an open decision.

## Who may do what: `data/portal/`
- `roles.json`: learner, trainer, author, reviewer, validator, approver, admin, superuser. Reviewer and above are for people only.
  Admin and superuser grant; only a superuser grants approver or admin.
- `grants.json` (empty) + `approvals_lx.json` (empty, the decided LX Approvals rows): a grant is valid only if it points to an
  **Approved** `permission_grant` row for the same person, role and scope, decided by someone else, granted by a human who holds
  a role allowed to grant it. The first superuser is seeded by `U-0000` (the owner) with an Approved row. The build fails on any refused grant.
- `lx_lists.json`: column contracts for LX Courses, LX Sandesha Post Office and LX Approvals; the four websites; agent codes; envelope stages;
  the actions that always need an Approvals row first (publish, share, permission grant/revoke, group member, external send, delete).
- `terms.json`: calendar quarters (provisional). `yammer.json`: communities (empty).

## Drafts for the Learning Exchange (not served, not uploaded): `data/portal/lx-export/`
`lx-courses.csv` (637 x 7 rows), `lx-approvals.csv` (header only), `lx-sandesha-pilot.csv` (1_CREATED envelopes for the two pilot courses),
`lx-pathway1-map.csv` (the 85 Pathway 1 list ids mapped to our course ids, from `data/levels/lx_pathway1_map.json`).
Load them by hand or through Copilot under its own approval rules. Every row has an `IdempotencyKey`, so loading twice gives one row.

## Tests
`python3 -m unittest tests.test_portal` (grants, approvals, privacy, terms, LX rows, the 85 map, served page, JS/Python key match).
