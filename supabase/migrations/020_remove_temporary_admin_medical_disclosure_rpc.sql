-- VERITAS MUN: remove the temporary Admin-only medical disclosure RPC.
-- Applicant medical disclosures are now read only from application_confidential_notes,
-- protected by the existing Admin-only RLS policy.
DROP FUNCTION IF EXISTS public.get_application_medical_concerns(uuid);
