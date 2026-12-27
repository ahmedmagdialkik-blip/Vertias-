-- Harden the private impersonation audit tables against default table grants.
-- Runtime service_role retains the permissions required by the Edge Function.
grant all privileges on table public.impersonation_handoffs to service_role;
revoke all privileges on table public.impersonation_sessions from public, anon, authenticated;
grant select on table public.impersonation_sessions to authenticated;
grant all privileges on table public.impersonation_sessions to service_role;
