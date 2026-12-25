-- VERITAS MUN: make Secretary General review an explicit, separately audited stage.
-- Stage 1 Head recommendations invalidate any previous Secretariat review.
-- Stage 2 SG review is mandatory before the final status RPC can run.

CREATE OR REPLACE FUNCTION public.recommend_application(
  app_id uuid,
  rec text,
  note text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

  IF NOT private.head_can_access_application(app_rec.track, app_rec.gender) THEN
    RAISE EXCEPTION 'This application is outside your assigned department or division.'
      USING ERRCODE = '42501';
  END IF;

  IF app_rec.status <> 'pending' THEN
    RAISE EXCEPTION 'Application is no longer available for Head review.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT email INTO actor_email_val
  FROM public.profiles
  WHERE id = auth.uid();

  UPDATE public.applications
  SET recommendation = rec,
      recommendation_note = clean_note,
      recommended_by = auth.uid(),
      recommended_at = now(),
      secretariat_reviewed_by = NULL,
      secretariat_reviewed_at = NULL,
      secretariat_review_note = ''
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

CREATE OR REPLACE FUNCTION public.review_application(
  app_id uuid,
  note text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  app_rec public.applications%rowtype;
  actor_email_val text := '';
  clean_note text := left(coalesce(trim(note), ''), 3000);
BEGIN
  IF auth.uid() IS NULL OR NOT (
    private.is_secretary_general_reviewer()
    OR public.is_platform_super_admin()
  ) THEN
    RAISE EXCEPTION 'Only the Secretary General can record the Secretariat review.'
      USING ERRCODE = '42501';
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

  IF app_rec.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending applications can enter Secretariat review.'
      USING ERRCODE = '23514';
  END IF;

  IF app_rec.recommendation IS NULL THEN
    RAISE EXCEPTION 'A Department Head must submit Recommend Accept or Recommend Reject before Secretariat review.'
      USING ERRCODE = '23514';
  END IF;

  SELECT email INTO actor_email_val
  FROM public.profiles
  WHERE id = auth.uid();

  UPDATE public.applications
  SET secretariat_reviewed_by = auth.uid(),
      secretariat_reviewed_at = now(),
      secretariat_review_note = clean_note
  WHERE id = app_id
    AND status = 'pending'
    AND recommendation IS NOT NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application changed before the Secretariat review could be saved. Refresh and review it again.'
      USING ERRCODE = '40001';
  END IF;

  INSERT INTO public.application_decision_history (
    application_id, action, previous_status, new_status, recommendation, note,
    is_override, actor_user_id, actor_email
  )
  VALUES (
    app_id, 'secretariat_reviewed', app_rec.status, app_rec.status,
    app_rec.recommendation, clean_note, false, auth.uid(), coalesce(actor_email_val, '')
  );

  INSERT INTO public.audit_log (user_id, user_email, action, details)
  VALUES (
    auth.uid(),
    coalesce(actor_email_val, ''),
    'application_secretariat_reviewed',
    jsonb_build_object(
      'application_id', app_id,
      'track', app_rec.track,
      'head_recommendation', app_rec.recommendation,
      'review_note', clean_note
    )
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.review_application(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_application(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.decide_application(
  app_id uuid,
  decision text,
  note text DEFAULT '',
  override_reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

  IF decision <> 'pending' AND app_rec.secretariat_reviewed_at IS NULL THEN
    RAISE EXCEPTION 'The Secretary General must mark this application as reviewed before recording a final decision.'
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
      'secretariat_review_note', app_rec.secretariat_review_note,
      'final_decision_note', clean_note,
      'override_reason', clean_override
    )
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.recommend_application(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_application(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decide_application(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recommend_application(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.review_application(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decide_application(uuid, text, text, text) TO authenticated, service_role;
