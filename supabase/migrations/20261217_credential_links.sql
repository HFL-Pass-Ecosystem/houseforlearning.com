-- Certificate links: a verified House for Learning certificate offered by its holder to the Marketplace,
-- the Workplace talent pool or HFL-Pass membership. Used by netlify/functions/credential-links.mjs.
-- Run after supabase/lms.sql (needs public.lms_certificates). Safe to run more than once.
create table if not exists public.lms_credential_links (
  id uuid primary key default gen_random_uuid(),
  certificate_code text not null references public.lms_certificates(code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  target text not null check (target in ('marketplace', 'workplace', 'hfl_pass')),
  status text not null default 'pending_review' check (status in ('pending_review', 'approved', 'declined', 'withdrawn')),
  headline text not null default '' check (length(headline) <= 160),
  -- snapshot of the certificate when it was offered (a certificate never changes; the digest proves it)
  holder text not null,
  title text not null,
  pct int not null,
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),  -- SHA-256 of the canonical certificate record; dry run, not anchored
  consent_at timestamptz not null default now(),
  review_note text not null default '',
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  pass_sent_at timestamptz,                                 -- when HFL-Pass accepted the credit (hfl_pass links only)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (certificate_code, target)
);
alter table public.lms_credential_links add column if not exists pass_sent_at timestamptz;
create index if not exists lms_credential_links_user on public.lms_credential_links (user_id);
create index if not exists lms_credential_links_target on public.lms_credential_links (target, status);

-- locked down like the other lms_ tables: no policy, so the browser (anon key) reads nothing; only the function's service key can.
alter table public.lms_credential_links enable row level security;
