-- Certificate accreditation ledger (signed fingerprints, chained) and HFL Pass grants. Run once in the Supabase SQL editor.
create table if not exists public.lms_accreditations (
  seq bigint generated always as identity primary key,
  code text not null unique references public.lms_certificates(code) on delete cascade,
  fingerprint text not null,       -- sha256 of the certificate facts
  prev_hash text not null,         -- hash of the previous ledger row (chain)
  entry_hash text not null,        -- sha256(prev_hash + fingerprint)
  signature text not null,         -- Ed25519 signature of entry_hash (public key verifies it)
  created_at timestamptz not null default now()
);
create table if not exists public.hfl_pass_grants (
  user_id uuid not null references auth.users(id) on delete cascade,
  course_key text not null,
  code text not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, course_key)
);
alter table public.lms_accreditations enable row level security;
alter table public.hfl_pass_grants enable row level security;
create table if not exists public.lms_accreditation_roots (
  day date primary key, merkle_root text not null, entries int not null,
  ots_proof text, created_at timestamptz not null default now()   -- ots_proof = OpenTimestamps proof (Bitcoin anchor)
);
alter table public.lms_accreditation_roots enable row level security;

-- Pramana Chain (own ledger): blocks linked by hash, signed by several validators.
create table if not exists public.chain_blocks (
  height bigint primary key, prev text not null, hash text not null unique, time timestamptz not null,
  count int not null, merkle text not null, codes jsonb not null, signatures jsonb not null
);
alter table public.chain_blocks enable row level security;
drop policy if exists chain_blocks_public_read on public.chain_blocks;
create policy chain_blocks_public_read on public.chain_blocks for select using (true);

-- Sakshi (own exam integrity check): flags kept with each final-check attempt for facilitator review.
alter table public.lms_attempts add column if not exists integrity jsonb;
