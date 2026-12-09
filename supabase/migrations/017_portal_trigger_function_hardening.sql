-- VERITAS MUN: harden trigger-only routines and pin database function search paths.
-- Triggers continue to execute automatically; direct API/RPC execution is revoked.

ALTER FUNCTION public.set_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION public.touch_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION public.department_matches_track(text, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.generate_vmqr_token_pair() SET search_path = public, pg_temp;
ALTER FUNCTION public.prevent_position_cycle() SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lowercase_roster_email() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_position_cycle() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_profile_self_escalation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_staff_qr_pass() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_applicant_qr_pass() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_vmqr_token_pair() FROM PUBLIC, anon, authenticated;
