-- VERITAS MUN: Head department/division isolation and mandatory Secretary General final review.
-- Additive migration. Existing application records, accounts, and passwords are preserved.

ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS secretariat_reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS secretariat_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS secretariat_review_note text NOT NULL DEFAULT '';

GRANT SELECT (
  secretariat_reviewed_by,
  secretariat_reviewed_at,
  secretariat_review_note
) ON public.applications TO authenticated;

CREATE INDEX IF NOT EXISTS idx_applications_head_review_queue
  ON public.applications (track, status, gender, recommendation, created_at DESC);

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Derive division from explicit profile.section first, then the roster position.
-- Female is checked before Male because "female" contains the substring "male".
CREATE OR REPLACE FUNCTION private.current_application_section()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN lower(trim(coalesce(p.section, ''))) IN ('male', 'female')
      THEN lower(trim(p.section))
    WHEN regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g') LIKE '%female%'
      THEN 'female'
    WHEN regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g') LIKE '%male%'
      THEN 'male'
    ELSE ''
  END
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.active = true
  LIMIT 1;
$$;

-- A Head can review only their own intake department and assigned gender division.
-- Unknown departments are denied; a blank section means the Head is not division-restricted.
CREATE OR REPLACE FUNCTION private.head_can_access_application(
  p_track text,
  p_gender text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND p.role = 'head'
      AND CASE lower(trim(coalesce(p_track, '')))
        WHEN 'security' THEN lower(trim(coalesce(p.department, ''))) IN ('security', 'security department')
        WHEN 'volunteers' THEN lower(trim(coalesce(p.department, ''))) IN ('volunteer', 'volunteers')
        WHEN 'press' THEN (
          lower(coalesce(p.department, '')) LIKE '%press%'
          OR lower(coalesce(p.department, '')) LIKE '%media%'
        )
        ELSE false
      END
      AND (
        private.current_application_section() = ''
        OR lower(trim(coalesce(p_gender, ''))) = private.current_application_section()
      )
  );
$$;

-- Cross-department application readers are the actual Secretariat leadership accounts.
-- This intentionally does not treat a generic applications.view JSON flag on a Head as global access.
CREATE OR REPLACE FUNCTION private.is_secretariat_application_viewer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND p.role = 'admin'
      AND lower(regexp_replace(coalesce(p.department, ''), '[^a-z]', '', 'g'))
          IN ('secretaries', 'secretary', 'secretariat', 'senioradvisors', 'senioradvisor')
      AND regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g')
          IN (
            'sg', 'secretarygeneral',
            'dsg', 'deputysecretarygeneral',
            'usg', 'undersecretarygeneral',
            'senioradvisor', 'senioradviser'
          )
  );
$$;

-- Final acceptance/rejection is reserved for the Secretary General.
-- The designated platform Super Admin retains exceptional operational recovery authority.
CREATE OR REPLACE FUNCTION private.is_secretary_general_reviewer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND p.role = 'admin'
      AND lower(trim(coalesce(p.department, ''))) IN ('secretaries', 'secretary', 'secretariat')
      AND regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g')
          IN ('sg', 'secretarygeneral')
  );
$$;

REVOKE ALL ON FUNCTION private.current_application_section() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.head_can_access_application(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_secretariat_application_viewer() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_secretary_general_reviewer() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.current_application_section() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.head_can_access_application(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_secretariat_application_viewer() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_secretary_general_reviewer() TO authenticated, service_role;

-- Backfill current division-specific Heads from their existing roster titles.
UPDATE public.profiles p
SET section = CASE
  WHEN regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g') LIKE '%female%' THEN 'Female'
  WHEN regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g') LIKE '%male%' THEN 'Male'
  ELSE p.section
END
WHERE coalesce(trim(p.section), '') = ''
  AND (
    regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g') LIKE '%female%'
    OR regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g') LIKE '%male%'
  );

-- Division membership is authorization data: users must not be able to broaden their own scope.
CREATE OR REPLACE FUNCTION public.prevent_profile_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_platform_super_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.active IS DISTINCT FROM OLD.active
       OR NEW.roster_id IS DISTINCT FROM OLD.roster_id
       OR NEW.permissions IS DISTINCT FROM OLD.permissions
       OR NEW.eb_rank IS DISTINCT FROM OLD.eb_rank
       OR NEW.department IS DISTINCT FROM OLD.department
       OR NEW.position IS DISTINCT FROM OLD.position
       OR NEW.section IS DISTINCT FROM OLD.section
       OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason THEN
      RAISE EXCEPTION 'Only the platform Super Admin can modify account roles, permissions, department, division, or status.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- Keep future roster-based signups aligned with division-aware Head permissions.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  r public.roster%rowtype;
  v_role text;
  v_eb_rank text;
  v_normalized_position text;
  v_section text;
  v_is_secretariat_admin boolean;
  v_permissions jsonb;
  v_email text;
  v_ignored_chars text := chr(173) || chr(8203) || chr(8204) || chr(8205)
    || chr(8206) || chr(8207) || chr(65279);
BEGIN
  v_email := lower(
    normalize(
      regexp_replace(
        translate(coalesce(new.email, ''), v_ignored_chars, ''),
        '^[[:space:]]+|[[:space:]]+$',
        '',
        'g'
      ),
      NFKC
    )
  );

  IF v_email = '' OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' THEN
    RAISE EXCEPTION 'Enter a valid email address for the approved Veritas team roster.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT *
    INTO r
  FROM public.roster
  WHERE lower(
    normalize(
      regexp_replace(
        translate(coalesce(email, ''), v_ignored_chars, ''),
        '^[[:space:]]+|[[:space:]]+$',
        '',
        'g'
      ),
      NFKC
    )
  ) = v_email
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This email is not on the approved Veritas team roster.'
      USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.profiles existing_profile
    WHERE existing_profile.roster_id = r.id
      AND existing_profile.id <> new.id
  ) THEN
    RAISE EXCEPTION 'This team-roster email already has a portal account. Sign in or reset the existing password.'
      USING ERRCODE = 'P0001';
  END IF;

  v_normalized_position := regexp_replace(lower(coalesce(r.position, '')), '[^a-z]', '', 'g');

  v_is_secretariat_admin := v_normalized_position IN (
    'sg',
    'secretarygeneral',
    'dsg',
    'deputysecretarygeneral',
    'usg',
    'undersecretarygeneral',
    'senioradvisor',
    'senioradviser'
  );

  v_role := CASE
    WHEN coalesce(r.make_admin, false) OR v_is_secretariat_admin THEN 'admin'
    WHEN v_normalized_position LIKE '%head%' THEN 'head'
    ELSE 'member'
  END;

  v_eb_rank := CASE
    WHEN v_normalized_position LIKE 'co%head' THEN 'co_head'
    WHEN v_normalized_position LIKE '%head%' THEN 'head'
    ELSE 'member'
  END;

  v_section := CASE
    WHEN v_normalized_position LIKE '%female%' THEN 'Female'
    WHEN v_normalized_position LIKE '%male%' THEN 'Male'
    ELSE ''
  END;

  v_permissions := CASE
    WHEN coalesce(r.make_admin, false) AND NOT v_is_secretariat_admin
      THEN jsonb_build_object('platform.super_admin', true)
    ELSE '{}'::jsonb
  END;

  INSERT INTO public.profiles (
    id, roster_id, email, full_name, department, position, role,
    active, eb_rank, section, permissions
  )
  VALUES (
    new.id, r.id, v_email, r.full_name, r.department, r.position, v_role,
    true, v_eb_rank, v_section, v_permissions
  )
  ON CONFLICT (id) DO UPDATE SET
    email = excluded.email,
    roster_id = coalesce(public.profiles.roster_id, excluded.roster_id),
    section = CASE
      WHEN coalesce(trim(public.profiles.section), '') = '' THEN excluded.section
      ELSE public.profiles.section
    END;

  RETURN new;
END;
$function$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Replace Head SELECT policies with one canonical server-side scope check.
DROP POLICY IF EXISTS app_security_head_read ON public.applications;
CREATE POLICY app_security_head_read
ON public.applications
FOR SELECT TO authenticated
USING (
  status = 'pending'
  AND private.head_can_access_application(track, gender)
);

DROP POLICY IF EXISTS app_volunteer_head_read ON public.applications;
CREATE POLICY app_volunteer_head_read
ON public.applications
FOR SELECT TO authenticated
USING (
  status = 'pending'
  AND private.head_can_access_application(track, gender)
);

DROP POLICY IF EXISTS applications_press_head_read ON public.applications;
CREATE POLICY applications_press_head_read
ON public.applications
FOR SELECT TO authenticated
USING (
  status = 'pending'
  AND private.head_can_access_application(track, gender)
);

-- Heads cannot obtain global application access from an accidentally assigned JSON permission.
DROP POLICY IF EXISTS applications_secretariat_global_read ON public.applications;
CREATE POLICY applications_secretariat_global_read
ON public.applications
FOR SELECT TO authenticated
USING (
  private.is_secretariat_application_viewer()
  OR public.is_platform_super_admin()
);

-- The audit timeline is visible to Secretariat/Admin reviewers, never to department Heads.
DROP POLICY IF EXISTS app_decision_history_select ON public.application_decision_history;
CREATE POLICY app_decision_history_select
ON public.application_decision_history
FOR SELECT TO authenticated
USING (
  private.is_secretariat_application_viewer()
  OR public.is_platform_super_admin()
);

-- Preserve private proof storage, but apply the exact same department + division check to Head downloads.
DROP POLICY IF EXISTS application_proofs_review_access ON storage.objects;
CREATE POLICY application_proofs_review_access
ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'application-proofs'
  AND (
    public.is_admin()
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
          AND private.head_can_access_application(a.track, a.gender)
          AND (
            (a.track = 'Security' AND name LIKE 'security-proofs/%')
            OR (a.track = 'Volunteers' AND name LIKE 'volunteer-proofs/%')
            OR (a.track = 'Press' AND name LIKE 'press-proofs/%')
          )
      )
    )
  )
);

-- Head Stage 1: recommendation only, with a row lock and scope validation before status checks.
CREATE OR REPLACE FUNCTION public.recommend_application(
  app_id uuid,
  rec text,
  note text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  app_rec public.applications%rowtype;
  actor_email_val text := '';
  clean_note text := left(coalesce(trim(note), ''), 3000);
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND p.role = 'head'
  ) THEN
    RAISE EXCEPTION 'Only active department Heads can submit Stage 1 recommendations.'
      USING ERRCODE = '42501';
  END IF;

  IF rec IS NULL OR rec NOT IN ('accept', 'reject') THEN
    RAISE EXCEPTION 'Invalid recommendation. Choose accept or reject.'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO app_rec
  FROM public.applications
  WHERE id = app_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application is no longer available for Head review.'
      USING ERRCODE = 'P0002';
  END IF;

  -- Evaluate department/division first so out-of-scope Heads cannot probe application status.
  IF NOT private.head_can_access_application(app_rec.track, app_rec.gender) THEN
    RAISE EXCEPTION 'This application is outside your assigned department or division.'
      USING ERRCODE = '42501';
  END IF;

  IF app_rec.status <> 'pending' THEN
    RAISE EXCEPTION 'Application is no longer available for Head review.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT email
    INTO actor_email_val
  FROM public.profiles
  WHERE id = auth.uid();

  UPDATE public.applications
  SET recommendation = rec,
      recommendation_note = clean_note,
      recommended_by = auth.uid(),
      recommended_at = now()
  WHERE id = app_id
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application is no longer available for Head review.'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.application_decision_history (
    application_id, action, previous_status, new_status, recommendation, note,
    is_override, actor_user_id, actor_email
  )
  VALUES (
    app_id, 'recommended', app_rec.status, app_rec.status, rec, clean_note,
    false, auth.uid(), coalesce(actor_email_val, '')
  );
END;
$function$;

-- Stage 2: only the Secretary General can make the normal final decision.
-- A Head recommendation is mandatory. Reopening clears the recommendation and requires a fresh Head review.
CREATE OR REPLACE FUNCTION public.decide_application(
  app_id uuid,
  decision text,
  note text DEFAULT '',
  override_reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  app_rec public.applications%rowtype;
  actor_email_val text := '';
  clean_note text := left(coalesce(trim(note), ''), 3000);
  clean_override text := left(coalesce(trim(override_reason), ''), 1000);
  is_locked_override boolean := false;
BEGIN
  IF auth.uid() IS NULL
     OR NOT (
       private.is_secretary_general_reviewer()
       OR public.is_platform_super_admin()
     ) THEN
    RAISE EXCEPTION 'Only the Secretary General can record the final application decision.'
      USING ERRCODE = '42501';
  END IF;

  IF decision IS NULL OR decision NOT IN ('accepted', 'rejected', 'waitlisted', 'pending') THEN
    RAISE EXCEPTION 'Invalid decision. Allowed: accepted, rejected, waitlisted, pending.'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO app_rec
  FROM public.applications
  WHERE id = app_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found.'
      USING ERRCODE = 'P0002';
  END IF;

  IF decision <> 'pending' AND app_rec.recommendation IS NULL THEN
    RAISE EXCEPTION 'A Department Head must submit Recommend Accept or Recommend Reject before Secretariat final review.'
      USING ERRCODE = '23514';
  END IF;

  IF decision = 'pending' AND app_rec.status = 'pending' THEN
    RAISE EXCEPTION 'Application is already pending.'
      USING ERRCODE = '23514';
  END IF;

  IF app_rec.decision_locked = true
     AND decision <> app_rec.status
     AND app_rec.decided_by IS DISTINCT FROM auth.uid() THEN
    IF NOT public.is_platform_super_admin() THEN
      RAISE EXCEPTION 'This decision is locked by another reviewer. Platform Super Admin override required.'
        USING ERRCODE = '42501';
    END IF;
    IF length(clean_override) < 5 THEN
      RAISE EXCEPTION 'Provide an override reason (minimum 5 characters) for the Super Admin override.'
        USING ERRCODE = '22023';
    END IF;
    is_locked_override := true;
  END IF;

  SELECT email
    INTO actor_email_val
  FROM public.profiles
  WHERE id = auth.uid();

  UPDATE public.applications
  SET status = decision,
      decision_note = CASE WHEN decision = 'pending' THEN '' ELSE clean_note END,
      decided_by = CASE WHEN decision = 'pending' THEN NULL ELSE auth.uid() END,
      decided_at = CASE WHEN decision = 'pending' THEN NULL ELSE now() END,
      decision_locked = CASE WHEN decision IN ('accepted', 'rejected') THEN true ELSE false END,
      recommendation = CASE WHEN decision = 'pending' THEN NULL ELSE recommendation END,
      recommendation_note = CASE WHEN decision = 'pending' THEN '' ELSE recommendation_note END,
      recommended_by = CASE WHEN decision = 'pending' THEN NULL ELSE recommended_by END,
      recommended_at = CASE WHEN decision = 'pending' THEN NULL ELSE recommended_at END,
      secretariat_reviewed_by = CASE WHEN decision = 'pending' THEN NULL ELSE auth.uid() END,
      secretariat_reviewed_at = CASE WHEN decision = 'pending' THEN NULL ELSE now() END,
      secretariat_review_note = CASE WHEN decision = 'pending' THEN '' ELSE clean_note END,
      last_override_reason = CASE WHEN is_locked_override THEN clean_override ELSE last_override_reason END
  WHERE id = app_id;

  INSERT INTO public.application_decision_history (
    application_id, action, previous_status, new_status, recommendation, note,
    is_override, actor_user_id, actor_email
  )
  VALUES (
    app_id,
    CASE
      WHEN is_locked_override THEN 'overridden'
      WHEN decision = 'pending' THEN 'reopened'
      ELSE 'decided'
    END,
    app_rec.status,
    decision,
    app_rec.recommendation,
    CASE WHEN is_locked_override THEN clean_override ELSE clean_note END,
    is_locked_override,
    auth.uid(),
    coalesce(actor_email_val, '')
  );

  INSERT INTO public.audit_log (user_id, user_email, action, details)
  VALUES (
    auth.uid(),
    coalesce(actor_email_val, ''),
    CASE WHEN is_locked_override THEN 'application_decision_override' ELSE 'application_decision' END,
    jsonb_build_object(
      'application_id', app_id,
      'applicant_email', app_rec.email,
      'track', app_rec.track,
      'previous_status', app_rec.status,
      'new_status', decision,
      'head_recommendation', app_rec.recommendation,
      'secretariat_review_note', clean_note,
      'override_reason', clean_override
    )
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.recommend_application(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decide_application(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recommend_application(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decide_application(uuid, text, text, text) TO authenticated, service_role;

-- Additive integrity checks: Head recommendations remain non-final and cannot alter final status.
COMMENT ON COLUMN public.applications.recommendation IS
  'Stage 1 Department Head recommendation: accept/reject. Not a final application status.';
COMMENT ON COLUMN public.applications.secretariat_reviewed_at IS
  'Timestamp of the Secretary General or platform Super Admin final review.';
