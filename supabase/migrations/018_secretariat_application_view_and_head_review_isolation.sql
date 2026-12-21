-- VERITAS MUN: Secretariat application visibility + reference-style Head review isolation.
-- The SG receives a narrow applications.view grant, not an Admin role.
-- Admin-only confidential notes / final decisions remain unchanged.

UPDATE public.profiles p
SET permissions = COALESCE(p.permissions, '{}'::jsonb) ||
                 jsonb_build_object('applications.view', true)
FROM public.roster r
WHERE r.id = p.roster_id
  AND p.active = true
  AND lower(trim(coalesce(r.department, ''))) IN ('secretaries', 'secretary', 'secretariat')
  AND regexp_replace(lower(trim(coalesce(r.position, ''))), '[^a-z]', '', 'g')
      IN ('sg', 'secretarygeneral');

CREATE OR REPLACE FUNCTION public.assign_secretariat_application_view_permission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  profile_position text;
  profile_department text;
BEGIN
  SELECT p.position, p.department
    INTO profile_position, profile_department
  FROM public.profiles p
  WHERE p.id = NEW.id AND p.active = true;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF lower(trim(coalesce(profile_department, ''))) IN ('secretaries', 'secretary', 'secretariat')
     AND regexp_replace(lower(trim(coalesce(profile_position, ''))), '[^a-z]', '', 'g')
         IN ('sg', 'secretarygeneral') THEN
    UPDATE public.profiles
    SET permissions = COALESCE(permissions, '{}'::jsonb) ||
                      jsonb_build_object('applications.view', true)
    WHERE id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_secretariat_application_view_permission() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_assign_secretariat_application_view_permission ON auth.users;
CREATE TRIGGER zz_assign_secretariat_application_view_permission
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.assign_secretariat_application_view_permission();

DROP POLICY IF EXISTS applications_secretariat_global_read ON public.applications;
CREATE POLICY applications_secretariat_global_read
ON public.applications
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND COALESCE(p.permissions ->> 'applications.view', 'false') = 'true'
  )
);

DROP POLICY IF EXISTS app_security_admin_read ON public.applications;
CREATE POLICY app_security_admin_read
ON public.applications
FOR SELECT TO authenticated
USING (track = 'Security' AND public.is_admin());

DROP POLICY IF EXISTS app_security_head_read ON public.applications;
CREATE POLICY app_security_head_read
ON public.applications
FOR SELECT TO authenticated
USING (
  track = 'Security'
  AND status = 'pending'
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND p.role = 'head'
      AND lower(trim(coalesce(p.department, ''))) IN ('security', 'security department')
  )
);

DROP POLICY IF EXISTS app_volunteer_admin_read ON public.applications;
CREATE POLICY app_volunteer_admin_read
ON public.applications
FOR SELECT TO authenticated
USING (track = 'Volunteers' AND public.is_admin());

DROP POLICY IF EXISTS app_volunteer_head_read ON public.applications;
CREATE POLICY app_volunteer_head_read
ON public.applications
FOR SELECT TO authenticated
USING (
  track = 'Volunteers'
  AND status = 'pending'
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND p.role = 'head'
      AND lower(trim(coalesce(p.department, ''))) IN ('volunteer', 'volunteers')
  )
);

DROP POLICY IF EXISTS applications_press_admin_read ON public.applications;
CREATE POLICY applications_press_admin_read
ON public.applications
FOR SELECT TO authenticated
USING (track = 'Press' AND public.is_admin());

DROP POLICY IF EXISTS applications_press_head_read ON public.applications;
CREATE POLICY applications_press_head_read
ON public.applications
FOR SELECT TO authenticated
USING (
  track = 'Press'
  AND status = 'pending'
  AND public.is_head_or_admin()
  AND public.department_matches_track(public.current_department(), 'Press')
);

DROP POLICY IF EXISTS app_decision_history_select ON public.application_decision_history;
CREATE POLICY app_decision_history_select
ON public.application_decision_history
FOR SELECT TO authenticated
USING (
  public.is_admin()
  OR EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND COALESCE(p.permissions ->> 'applications.view', 'false') = 'true'
  )
);

DROP POLICY IF EXISTS security_proofs_reviewer_read ON storage.objects;
DROP POLICY IF EXISTS volunteer_press_proofs_reviewer_read ON storage.objects;
DROP POLICY IF EXISTS application_proofs_review_access ON storage.objects;

CREATE POLICY application_proofs_review_access
ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'application-proofs'
  AND (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.active = true
        AND COALESCE(p.permissions ->> 'applications.view', 'false') = 'true'
    )
    OR (
      name ~* '^(security|volunteer|press)-proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]+-[^/]+$'
      AND EXISTS (
        SELECT 1
        FROM public.profiles p
        JOIN public.applications a
          ON a.id = CASE
            WHEN name ~* '^(security|volunteer|press)-proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
              THEN split_part(name, '/', 2)::uuid
            ELSE NULL
          END
        WHERE p.id = auth.uid()
          AND p.active = true
          AND p.role = 'head'
          AND a.status = 'pending'
          AND (
            (a.track = 'Security'
              AND name LIKE 'security-proofs/%'
              AND lower(trim(coalesce(p.department, ''))) IN ('security', 'security department'))
            OR
            (a.track = 'Volunteers'
              AND name LIKE 'volunteer-proofs/%'
              AND lower(trim(coalesce(p.department, ''))) IN ('volunteer', 'volunteers'))
            OR
            (a.track = 'Press'
              AND name LIKE 'press-proofs/%'
              AND (lower(coalesce(p.department, '')) LIKE '%press%'
                   OR lower(coalesce(p.department, '')) LIKE '%media%'))
          )
      )
    )
  )
);

CREATE OR REPLACE FUNCTION public.get_application_medical_concerns(p_application_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  disclosure text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only authorized administrators can view medical disclosures.';
  END IF;

  SELECT a.medical_concerns
    INTO disclosure
  FROM public.applications a
  WHERE a.id = p_application_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found.';
  END IF;

  RETURN disclosure;
END;
$$;

REVOKE ALL ON FUNCTION public.get_application_medical_concerns(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_application_medical_concerns(uuid) TO authenticated;

REVOKE SELECT ON public.applications FROM authenticated;
GRANT SELECT (
  id, track, full_name, email, phone, school, grade, experience, why,
  status, recommendation, recommendation_note, recommended_by, recommended_at,
  decision_note, decided_by, decided_at, created_at, emergency_contact, gender,
  proof_urls, role_understanding, fight_precautions, rules_enforcement,
  attend_all_days, issues_note, section, decision_locked, last_override_reason,
  email_sent_at, email_status, birth_date, equipment, upload_access,
  attend_orientation, extra_answers
) ON public.applications TO authenticated;
