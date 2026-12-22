-- Member rows are changed only by the site's own server code. Safe to run more than once.
drop policy if exists "own row update" on public.members;
revoke all on public.members from anon, authenticated;
grant select on public.members to authenticated;
-- No longer used: members finish on another device with the 6-digit code from the email.
drop table if exists public.signin_handoff;
-- Check: this should list only people you made staff yourself.
select m.id, u.email, m.role from public.members m join auth.users u on u.id = m.id where m.role <> 'learner';
