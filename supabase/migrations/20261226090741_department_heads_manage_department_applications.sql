-- Allow each active Department Head to review and decide only applications
-- within their assigned department and Male/Female division.
-- Preserve the existing central-review workflow for IT and Secretariat.

CREATE OR REPLACE FUNCTION public.decide_application(
  app_id uuid,
  decision text,
  note text DEFAULT ''::text,
  override_reason text DEFAULT ''::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  app_rec public.applications%rowtype;
  actor_email_val text := '';
  clean_note text := left(coalesce(trim(note), ''), 3000);
  clean_override text := left(coalesce(trim(override_reason), ''), 1000);
  is_locked_override boolean := false;
  is_central_reviewer boolean := false;
  is_department_reviewer boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be signed in to decide an application.'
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

  is_central_reviewer := private.can_manage_application_decisions();
  is_department_reviewer := private.head_can_access_application(app_rec.track, app_rec.gender);

  IF NOT (is_central_reviewer OR is_department_reviewer) THEN
    RAISE EXCEPTION 'Only authorized IT, Secretariat, or the assigned Department Head can decide this application.'
      USING ERRCODE = '42501';
  END IF;

  -- Central reviewers retain the existing two-stage approval requirement.
  -- A Department Head can make the final decision directly, but only for the
  -- application track and division already granted by head_can_access_application.
  IF decision <> 'pending' AND is_central_reviewer AND NOT is_department_reviewer THEN
    IF app_rec.recommendation IS NULL THEN
      RAISE EXCEPTION 'An authorized reviewer must submit Recommend Accept or Recommend Reject before the central final review.'
        USING ERRCODE = '23514';
    END IF;

    IF app_rec.secretariat_reviewed_at IS NULL THEN
      RAISE EXCEPTION 'An authorized IT or Secretariat reviewer must mark this application reviewed before the final decision.'
        USING ERRCODE = '23514';
    END IF;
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

  SELECT email INTO actor_email_val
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
      recommendation_source = CASE WHEN decision = 'pending' THEN NULL ELSE recommendation_source END,
      secretariat_reviewed_by = CASE WHEN decision = 'pending' THEN NULL ELSE secretariat_reviewed_by END,
      secretariat_reviewed_at = CASE WHEN decision = 'pending' THEN NULL ELSE secretariat_reviewed_at END,
      secretariat_review_note = CASE WHEN decision = 'pending' THEN '' ELSE secretariat_review_note END,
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
      'recommendation_source', app_rec.recommendation_source,
      'central_review_note', app_rec.secretariat_review_note,
      'final_decision_note', clean_note,
      'override_reason', clean_override,
      'decision_authority', CASE
        WHEN is_department_reviewer THEN 'department_head'
        WHEN private.is_professional_it_application_reviewer() THEN 'professional_it_team'
        WHEN private.is_secretariat_application_viewer() THEN 'secretariat'
        ELSE 'platform_super_admin'
      END
    )
  );
END;
$function$;

-- Heads can continue to see their own department/division applications
-- after the final decision, not only while the application is pending.
DROP POLICY IF EXISTS app_security_head_read ON public.applications;
CREATE POLICY app_security_head_read
ON public.applications
FOR SELECT
TO authenticated
USING (private.head_can_access_application(track, gender));

DROP POLICY IF EXISTS app_volunteer_head_read ON public.applications;
CREATE POLICY app_volunteer_head_read
ON public.applications
FOR SELECT
TO authenticated
USING (private.head_can_access_application(track, gender));

DROP POLICY IF EXISTS applications_press_head_read ON public.applications;
CREATE POLICY applications_press_head_read
ON public.applications
FOR SELECT
TO authenticated
USING (private.head_can_access_application(track, gender));

-- Keep the decision audit timeline visible only to authorized central reviewers
-- and the Head who is assigned to the application.
DROP POLICY IF EXISTS app_decision_history_select ON public.application_decision_history;
CREATE POLICY app_decision_history_select
ON public.application_decision_history
FOR SELECT
TO authenticated
USING (
  private.is_secretariat_application_viewer()
  OR private.is_professional_it_application_reviewer()
  OR public.is_platform_super_admin()
  OR EXISTS (
    SELECT 1
    FROM public.applications a
    WHERE a.id = application_decision_history.application_id
      AND private.head_can_access_application(a.track, a.gender)
  )
);

-- Keep private proof files protected, but allow the assigned Head to access
-- those files after a decision is recorded.
DROP POLICY IF EXISTS application_proofs_review_access ON storage.objects;
CREATE POLICY application_proofs_review_access
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'application-proofs'
  AND (
    is_admin()
    OR private.is_professional_it_application_reviewer()
    OR (
      name ~* '^(security|volunteer|press)-proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]+-[^/]+$'
      AND EXISTS (
        SELECT 1
        FROM public.profiles p
        JOIN public.applications a
          ON a.id = CASE
            WHEN objects.name ~* '^(security|volunteer|press)-proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
            THEN split_part(objects.name, '/', 2)::uuid
            ELSE NULL::uuid
          END
        WHERE p.id = auth.uid()
          AND p.active = true
          AND p.role = 'head'
          AND private.head_can_access_application(a.track, a.gender)
          AND (
            (a.track = 'Security' AND objects.name LIKE 'security-proofs/%')
            OR (a.track = 'Volunteers' AND objects.name LIKE 'volunteer-proofs/%')
            OR (a.track = 'Press' AND objects.name LIKE 'press-proofs/%')
          )
      )
    )
  )
);
