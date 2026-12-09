-- VERITAS MUN: Press applications and department-scoped proof access.
-- Security and Volunteer application policies are kept separate.
ALTER TABLE public.applications
  DROP CONSTRAINT IF EXISTS applications_track_check;
ALTER TABLE public.applications
  ADD CONSTRAINT applications_track_check
  CHECK (track IN ('Security', 'Volunteers', 'Press'));

DROP POLICY IF EXISTS "applications_press_public_insert" ON public.applications;
CREATE POLICY "applications_press_public_insert" ON public.applications
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    track = 'Press' AND status = 'pending'
    AND recommendation IS NULL AND decided_by IS NULL
    AND length(trim(full_name)) BETWEEN 2 AND 120
    AND email = lower(trim(email))
    AND email ~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    AND length(trim(coalesce(phone, ''))) BETWEEN 7 AND 40
    AND length(trim(coalesce(school, ''))) BETWEEN 3 AND 180
    AND grade IN ('9', '9th Grade', '10', '10th Grade', '11', '11th Grade',
                  '12', '12th Grade', 'First Year University', 'First year university')
    AND length(trim(coalesce(birth_date, ''))) > 0
    AND length(trim(coalesce(experience, ''))) BETWEEN 1 AND 3000
    AND length(trim(coalesce(why, ''))) BETWEEN 1 AND 3000
    AND length(trim(coalesce(equipment, ''))) BETWEEN 1 AND 3000
    AND length(trim(coalesce(role_understanding, ''))) BETWEEN 1 AND 3000
    AND upload_access IS NOT NULL AND attend_orientation IS NOT NULL
    AND attend_all_days IS NOT NULL
    AND length(trim(coalesce(issues_note, ''))) BETWEEN 1 AND 3000
    AND jsonb_typeof(proof_urls) = 'array'
    AND jsonb_array_length(proof_urls) <= 10
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(proof_urls) proof(value)
      WHERE coalesce(proof.value ->> 'path', '') !~ (
        '^press-proofs/' || id::text || '/[0-9]+-[^/]+$'
      )
    )
  );

DROP POLICY IF EXISTS "applications_press_admin_read" ON public.applications;
CREATE POLICY "applications_press_admin_read" ON public.applications
  FOR SELECT TO authenticated
  USING (track = 'Press' AND public.is_admin());

DROP POLICY IF EXISTS "applications_press_head_read" ON public.applications;
CREATE POLICY "applications_press_head_read" ON public.applications
  FOR SELECT TO authenticated
  USING (
    track = 'Press' AND public.is_head_or_admin()
    AND public.department_matches_track(public.current_department(), 'Press')
  );

DROP POLICY IF EXISTS "applications_press_admin_delete" ON public.applications;
CREATE POLICY "applications_press_admin_delete" ON public.applications
  FOR DELETE TO authenticated
  USING (track = 'Press' AND public.is_admin());

DROP POLICY IF EXISTS "volunteer_proofs_public_upload" ON storage.objects;
CREATE POLICY "volunteer_proofs_public_upload" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'application-proofs'
    AND name ~* '^volunteer-proofs/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9]+-[^/]+$'
  );

DROP POLICY IF EXISTS "press_proofs_public_upload" ON storage.objects;
CREATE POLICY "press_proofs_public_upload" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'application-proofs'
    AND name ~* '^press-proofs/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9]+-[^/]+$'
  );

DROP POLICY IF EXISTS "volunteer_press_proofs_reviewer_read" ON storage.objects;
CREATE POLICY "volunteer_press_proofs_reviewer_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'application-proofs'
    AND (
      public.is_admin()
      OR (name LIKE 'volunteer-proofs/%' AND public.is_head_or_admin()
          AND public.department_matches_track(public.current_department(), 'Volunteers'))
      OR (name LIKE 'press-proofs/%' AND public.is_head_or_admin()
          AND public.department_matches_track(public.current_department(), 'Press'))
    )
  );

DROP POLICY IF EXISTS "committees_admin_write" ON public.committees;
CREATE POLICY "committees_admin_write" ON public.committees
  FOR ALL TO authenticated
  USING (public.is_cms_authorized())
  WITH CHECK (public.is_cms_authorized());
