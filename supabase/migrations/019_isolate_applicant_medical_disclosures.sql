-- VERITAS MUN: keep applicant-supplied medical disclosures in the Admin-only confidential record.
-- The public application INSERT flow remains unchanged; a trigger copies the disclosure
-- into the confidential table immediately after the application row is created.

ALTER TABLE public.application_confidential_notes
  ADD COLUMN IF NOT EXISTS applicant_medical_disclosure text NOT NULL DEFAULT '';

-- Backfill existing application disclosures without overwriting existing internal EB notes.
INSERT INTO public.application_confidential_notes (
  application_id,
  applicant_medical_disclosure
)
SELECT
  a.id,
  a.medical_concerns
FROM public.applications a
WHERE NULLIF(TRIM(COALESCE(a.medical_concerns, '')), '') IS NOT NULL
ON CONFLICT (application_id)
DO UPDATE SET
  applicant_medical_disclosure = EXCLUDED.applicant_medical_disclosure,
  updated_at = now();

CREATE OR REPLACE FUNCTION public.store_application_medical_disclosure()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NULLIF(TRIM(COALESCE(NEW.medical_concerns, '')), '') IS NOT NULL THEN
    INSERT INTO public.application_confidential_notes (
      application_id,
      applicant_medical_disclosure
    )
    VALUES (
      NEW.id,
      NEW.medical_concerns
    )
    ON CONFLICT (application_id)
    DO UPDATE SET
      applicant_medical_disclosure = EXCLUDED.applicant_medical_disclosure,
      updated_at = now();
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.store_application_medical_disclosure() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_store_application_medical_disclosure ON public.applications;
CREATE TRIGGER trg_store_application_medical_disclosure
AFTER INSERT ON public.applications
FOR EACH ROW
EXECUTE FUNCTION public.store_application_medical_disclosure();
