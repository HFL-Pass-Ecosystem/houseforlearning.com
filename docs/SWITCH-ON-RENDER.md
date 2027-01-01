# House for Learning: switching on the learning area on the live site (Render)

Checked on 31 December 2026. `docs/BACKEND-SETUP.md` describes the first host (Netlify). The live site
https://houseforlearning.com now runs on Render, from the `main` branch: when a change is merged into `main`,
Render puts it live by itself. This page is the Render version of the owner steps.

## Where things stand

| Part | Today |
|---|---|
| Pages (courses, certificate check, credentials, chain, my courses, marketplace, workplace) | Live |
| Member sign-up and log in (`/api/auth`) | Answers "Members area is not switched on yet" |
| Joining, progress, final checks, certificates (`/api/lms`) | Answers "Learning area is not switched on yet" |
| Certificate links to marketplace, workplace and HFL-Pass (`/api/credential-links`) | Answers "Certificate links are not switched on yet" |
| Chain of certificate fingerprints (`/api/chain`) | Answers "Chain is not switched on yet" |

The reason is one thing: the live service has no database settings (`SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_KEY`). The certificate-signing and chain settings are already there (names checked, never values).
Until the database settings are added, joining and progress stay in the visitor's own browser.

In test the whole journey works: all 800 course pages pass all 15 stages, from joining to certificate to
marketplace, workplace and HFL-Pass (`audits/journey-e2e/2026-12-31/report.md`).

## What switching on gives, and what stays paused

Switching on gives: sign-up and log in, joining and progress kept in the member's account on any device, the
certificate check for anyone, certificate links with facilitator approval, and the chain page reading real records.

Three things stay paused until they are done on their own:

1. **Final checks and certificates.** No final checks are loaded. After the answer-key finding of 19 November 2026
   (`docs/assessment-key-incident.md`) every final check has to be written again, checked by a second reviewer and
   loaded privately. Until then the site says "Certificate issuance is paused until this course final check is
   configured". This is by design.
2. **Sign-up emails to people outside the team.** The database's built-in mail sender only writes to the
   project's own team members, a few emails an hour, and is not meant for real use. A mail sender (custom SMTP)
   has to be connected first. Source: https://supabase.com/docs/guides/auth/auth-smtp
3. **Money and the joining rule.** The server takes no payment. On the live address the join button sends a
   request to the team ("Nothing is paid now"). The server itself records a test payment for any signed-in member
   who calls it, and does not check a real payment. Decide the joining rule before inviting learners.

## Owner steps (one time)

### Step 1: the database

1. Decide which Supabase project holds House for Learning's members. The site's security header (`netlify.toml`)
   already allows one project address. Use that project if it is the right one, or a new project named
   `house-for-learning`.
2. In Supabase open **SQL Editor**, **New query**. Paste and **Run** each file below, in this order. Each is safe
   to run again (all were run twice on a test database on 31 December 2026).
   1. `supabase/schema.sql` (members, messages, ratings)
   2. `supabase/handoff.sql` (sign in on one device, finish on the other)
   3. `supabase/lms.sql` (joining, progress, final checks, certificates)
   4. `supabase/accreditation.sql` (certificate fingerprints, chain blocks, HFL-Pass grants)
   5. `supabase/migrations/20261119_assignment_rubrics.sql`
   6. `supabase/migrations/20261119_private_assessments.sql`
   7. `supabase/migrations/20261217_credential_links.sql`
3. Other features have their own file, to run when that feature is wanted: `karma.sql`, `ai_services.sql`,
   `ajan_consent.sql`, `vidyapeetha.sql`.

### Step 2: sign-up emails

1. In Supabase open **Authentication**, then **URL Configuration**. Set **Site URL** to `https://houseforlearning.com`.
2. Open **Authentication**, then **Providers**, then **Email**. Keep **Confirm email** on.
3. Connect a mail sender by following https://supabase.com/docs/guides/auth/auth-smtp. Without it, only people in
   the project's own team can sign up.

### Step 3: the three settings on Render

1. In Supabase open **Settings**, then **API Keys**. You need three values: the **Project URL**, the publishable
   key, and a secret key. Older projects show them as the `anon` key and the `service_role` key.
2. In Render open the **houseforlearning-site** service and click **Environment** in the left pane.
3. Under **Environment Variables** click **Edit** if it is shown, then **Add variable**, three times:
   - `SUPABASE_URL` = the Project URL
   - `SUPABASE_ANON_KEY` = the publishable key (or the `anon` key)
   - `SUPABASE_SERVICE_KEY` = the secret key (or the `service_role` key)
4. Choose **Save and deploy**. The site restarts with the new settings in a few minutes.

The secret key opens every record. Paste it into Render yourself. Never put it in a page, a chat, an email or
this repository.

One thing to watch: the server sends the key in two places of each request, which is how the older `anon` and
`service_role` keys work. Supabase asks for the newer keys to be sent in one place only (`apikey`), and says it
is deprecating the older keys in early 2027. The tests use stand-in keys, so this has not been tried against a
real project. Do Step 4 straight after switching on. If the newer keys are refused, use the older keys for now
and ask for the code to be changed. Source: https://supabase.com/docs/guides/getting-started/api-keys

### Step 4: check

1. Open https://houseforlearning.com/api/chain. It should no longer say "Chain is not switched on yet".
2. Open https://houseforlearning.com/certificate.html and check the made-up code `HFL-AAAA-AAAA-AAAA`. It should
   say "We have no certificate with this code", not "Learning area is not switched on yet".
3. Sign up with your own email, confirm it, log in, and join one course.
4. Make yourself an admin. In Supabase **SQL Editor** run:
   `update public.members set role = 'admin' where email = 'your@email';`
   Use `facilitator` for a person who approves certificate links and sees the facilitator report.

### To switch it off again

Remove the three settings in Render and choose **Save and deploy**. The pages go back to keeping progress in the
visitor's own browser. Records already in the database stay there.

## Before inviting learners

- Final checks written, reviewed and loaded for the courses in the first group (see above).
- The joining rule decided: free pilot, request and approval by the team, or payment first.
- One named facilitator who approves certificate links.
- A fresh run of `tests/e2e` on the commit that is live.
