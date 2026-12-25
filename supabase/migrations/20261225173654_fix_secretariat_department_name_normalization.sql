-- Correct case normalization so the stored "Secretaries" department is recognized.
CREATE OR REPLACE FUNCTION private.is_secretariat_application_viewer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND p.role = 'admin'
      AND regexp_replace(lower(coalesce(p.department, '')), '[^a-z]', '', 'g')
          IN ('secretaries', 'secretary', 'secretariat', 'senioradvisors', 'senioradvisor')
      AND regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g')
          IN (
            'sg', 'secretarygeneral',
            'dsg', 'deputysecretarygeneral',
            'usg', 'undersecretarygeneral',
            'senioradvisor', 'senioradviser'
          )
  );
$function$;

REVOKE ALL ON FUNCTION private.is_secretariat_application_viewer() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_secretariat_application_viewer() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
