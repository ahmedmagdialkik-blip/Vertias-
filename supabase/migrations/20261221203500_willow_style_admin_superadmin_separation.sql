-- Separate Willow-style Admin access from owner-level account and override powers.
-- Ordinary Admins (including SG, DSG, USG and Senior Advisors) retain application,
-- CMS, announcements and operational access. Only roster entries explicitly marked
-- make_admin retain owner-level account/role administration and global overrides.

CREATE OR REPLACE FUNCTION public.is_platform_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.active = true
      AND p.role = 'admin'
      AND coalesce(p.permissions ->> 'platform.super_admin', 'false') = 'true'
  );
$function$;

REVOKE ALL ON FUNCTION public.is_platform_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_super_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  r public.roster%rowtype;
  v_role text;
  v_eb_rank text;
  v_normalized_position text;
  v_is_secretariat_admin boolean;
  v_permissions jsonb;
  v_email text;
BEGIN
  v_email := lower(
    normalize(
      regexp_replace(
        translate(
          coalesce(new.email, ''),
          U&'\\00AD\\200B\\200C\\200D\\200E\\200F\\FEFF',
          ''
        ),
        '^[[:space:]]+|[[:space:]]+$',
        '',
        'g'
      ),
      NFKC
    )
  );

  SELECT *
    INTO r
  FROM public.roster
  WHERE lower(
    normalize(
      regexp_replace(
        translate(
          coalesce(email, ''),
          U&'\\00AD\\200B\\200C\\200D\\200E\\200F\\FEFF',
          ''
        ),
        '^[[:space:]]+|[[:space:]]+$',
        '',
        'g'
      ),
      NFKC
    )
  ) = v_email
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This email is not on the team list';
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

  v_permissions := CASE
    WHEN coalesce(r.make_admin, false) AND NOT v_is_secretariat_admin
      THEN jsonb_build_object('platform.super_admin', true)
    ELSE '{}'::jsonb
  END;

  INSERT INTO public.profiles (
    id, roster_id, email, full_name, department, position, role, active, eb_rank, permissions
  )
  VALUES (
    new.id,
    r.id,
    v_email,
    r.full_name,
    r.department,
    r.position,
    v_role,
    true,
    v_eb_rank,
    v_permissions
  )
  ON CONFLICT (id) DO UPDATE SET
    email = excluded.email,
    roster_id = coalesce(public.profiles.roster_id, excluded.roster_id);

  RETURN new;
END;
$function$;

UPDATE public.profiles p
SET permissions = coalesce(p.permissions, '{}'::jsonb)
  || jsonb_build_object('platform.super_admin', true)
FROM public.roster r
WHERE r.id = p.roster_id
  AND r.make_admin = true
  AND p.role = 'admin'
  AND regexp_replace(lower(coalesce(r.position, '')), '[^a-z]', '', 'g')
      NOT IN ('sg','secretarygeneral','dsg','deputysecretarygeneral',
              'usg','undersecretarygeneral','senioradvisor','senioradviser');

UPDATE public.profiles p
SET permissions = coalesce(p.permissions, '{}'::jsonb) - 'platform.super_admin'
WHERE regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g')
      IN ('sg','secretarygeneral','dsg','deputysecretarygeneral',
          'usg','undersecretarygeneral','senioradvisor','senioradviser')
   OR EXISTS (
     SELECT 1
     FROM public.roster r
     WHERE r.id = p.roster_id
       AND regexp_replace(lower(coalesce(r.position, '')), '[^a-z]', '', 'g')
          IN ('sg','secretarygeneral','dsg','deputysecretarygeneral',
              'usg','undersecretarygeneral','senioradvisor','senioradviser')
   );

DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
CREATE POLICY profiles_admin_update
ON public.profiles
FOR UPDATE
TO authenticated
USING ((SELECT public.is_platform_super_admin()))
WITH CHECK ((SELECT public.is_platform_super_admin()));

CREATE OR REPLACE FUNCTION public.prevent_profile_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
       OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason THEN
      RAISE EXCEPTION 'Only the platform Super Admin can modify account roles, permissions, department, or status.';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP POLICY IF EXISTS roster_admin ON public.roster;
CREATE POLICY roster_admin_select
ON public.roster
FOR SELECT
TO authenticated
USING ((SELECT public.is_admin()));

CREATE POLICY roster_admin_manage
ON public.roster
FOR ALL
TO authenticated
USING ((SELECT public.is_platform_super_admin()))
WITH CHECK ((SELECT public.is_platform_super_admin()));

CREATE OR REPLACE FUNCTION public.reset_all_qr_attendance(
  p_confirmation text,
  p_reason text DEFAULT 'Conference day reset'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  actor_email_val text := '';
  affected integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Platform Super Admin access is required for a global attendance reset.';
  END IF;
  IF coalesce(p_confirmation, '') <> 'RESET' THEN
    RAISE EXCEPTION 'Type RESET in all caps to confirm global attendance reset.';
  END IF;

  SELECT email INTO actor_email_val FROM public.profiles WHERE id = auth.uid();

  UPDATE public.qr_passes
  SET
    checked_in_at = NULL,
    checked_in_by = NULL,
    checked_in_gate = '',
    checked_out_at = NULL,
    checked_out_by = NULL,
    checked_out_gate = ''
  WHERE checked_in_at IS NOT NULL OR checked_out_at IS NOT NULL;

  GET DIAGNOSTICS affected = ROW_COUNT;

  INSERT INTO public.qr_attendance_resets (reset_by, reset_by_email, reason, affected_count)
  VALUES (
    auth.uid(),
    coalesce(actor_email_val, ''),
    coalesce(nullif(trim(p_reason), ''), 'Conference day reset'),
    affected
  );

  INSERT INTO public.audit_log (user_id, user_email, action, details)
  VALUES (
    auth.uid(),
    coalesce(actor_email_val, ''),
    'qr_attendance_global_reset',
    jsonb_build_object('affected_count', affected, 'reason', p_reason)
  );

  RETURN jsonb_build_object('ok', true, 'affected_count', affected);
END;
$function$;

DROP POLICY IF EXISTS qr_attendance_resets_admin_select ON public.qr_attendance_resets;
CREATE POLICY qr_attendance_resets_admin_select
ON public.qr_attendance_resets
FOR SELECT
TO authenticated
USING ((SELECT public.is_platform_super_admin()));

CREATE OR REPLACE FUNCTION public.decide_application(
  app_id uuid,
  decision text,
  note text DEFAULT '',
  override_reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  app_rec public.applications%rowtype;
  actor_email_val text := '';
  clean_note text := coalesce(trim(note), '');
  clean_override text := coalesce(trim(override_reason), '');
  is_locked_override boolean := false;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only Admins can make final application decisions.';
  END IF;

  IF decision NOT IN ('accepted', 'rejected', 'waitlisted', 'pending') THEN
    RAISE EXCEPTION 'Invalid decision. Allowed: accepted, rejected, waitlisted, pending.';
  END IF;

  SELECT * INTO app_rec
  FROM public.applications
  WHERE id = app_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found.';
  END IF;

  IF app_rec.decision_locked = true AND decision <> app_rec.status
     AND app_rec.decided_by IS DISTINCT FROM auth.uid() THEN
    IF NOT public.is_platform_super_admin() THEN
      RAISE EXCEPTION 'This decision is locked by another reviewer. Platform Super Admin override required.';
    END IF;
    IF length(clean_override) < 5 THEN
      RAISE EXCEPTION 'Provide an override reason (minimum 5 characters) for the Super Admin override.';
    END IF;
    is_locked_override := true;
  END IF;

  SELECT email INTO actor_email_val FROM public.profiles WHERE id = auth.uid();

  UPDATE public.applications
  SET
    status = decision,
    decision_note = clean_note,
    decided_by = CASE WHEN decision = 'pending' THEN NULL ELSE auth.uid() END,
    decided_at = CASE WHEN decision = 'pending' THEN NULL ELSE now() END,
    decision_locked = CASE WHEN decision IN ('accepted', 'rejected') THEN true ELSE false END,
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
      'note', clean_note,
      'override_reason', clean_override
    )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_signup_authorized_emails()
RETURNS TABLE(
  email text, full_name text, department text, job_position text, access_source text,
  roster_allowed boolean, invite_allowed boolean, added_at timestamptz,
  invite_expires_at timestamptz, is_registered boolean, account_active boolean,
  registered_at timestamptz, email_confirmed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Platform Super Admin access required'
      USING errcode = '42501';
  END IF;

  RETURN QUERY
  WITH sources AS (
    SELECT
      lower(trim(r.email)) AS email,
      nullif(trim(r.full_name), '') AS full_name,
      nullif(trim(r.department), '') AS department,
      nullif(trim(r.position), '') AS job_position,
      true AS via_roster,
      false AS via_invite,
      r.created_at AS added_at,
      NULL::timestamptz AS invite_expires_at
    FROM public.roster r
    WHERE nullif(trim(r.email), '') IS NOT NULL
    UNION ALL
    SELECT
      lower(trim(i.recipient_email)),
      nullif(trim(i.recipient_name), ''),
      nullif(trim(i.department), ''),
      nullif(trim(i.position), ''),
      false,
      true,
      i.created_at,
      i.expires_at
    FROM public.signup_invites i
    LEFT JOIN public.applications a ON a.id = i.application_id
    WHERE nullif(trim(i.recipient_email), '') IS NOT NULL
      AND i.revoked_at IS NULL
      AND i.use_count < i.max_uses
      AND (i.expires_at IS NULL OR i.expires_at > now())
      AND (i.invite_kind <> 'applicant_personal'
           OR (i.application_id IS NOT NULL AND a.status = 'accepted'))
  ),
  grouped AS (
    SELECT
      s.email,
      coalesce(max(s.full_name) FILTER (WHERE s.via_roster), max(s.full_name)) AS full_name,
      coalesce(max(s.department) FILTER (WHERE s.via_roster), max(s.department)) AS department,
      coalesce(max(s.job_position) FILTER (WHERE s.via_roster), max(s.job_position)) AS job_position,
      bool_or(s.via_roster) AS roster_allowed,
      bool_or(s.via_invite) AS invite_allowed,
      max(s.added_at) FILTER (WHERE s.via_roster) AS added_at,
      min(s.invite_expires_at) FILTER (WHERE s.via_invite) AS invite_expires_at
    FROM sources s
    GROUP BY s.email
  )
  SELECT
    g.email, g.full_name, g.department, g.job_position,
    CASE WHEN g.roster_allowed AND g.invite_allowed THEN 'Team Roster + Active Invite'
         WHEN g.roster_allowed THEN 'Team Roster' ELSE 'Active Invite' END,
    g.roster_allowed, g.invite_allowed, g.added_at, g.invite_expires_at,
    (u.id IS NOT NULL), p.active, u.created_at, u.email_confirmed_at
  FROM grouped g
  LEFT JOIN LATERAL (
    SELECT au.id, au.created_at, au.email_confirmed_at
    FROM auth.users au
    WHERE lower(trim(au.email)) = g.email AND au.deleted_at IS NULL
    ORDER BY au.created_at DESC LIMIT 1
  ) u ON true
  LEFT JOIN public.profiles p ON p.id = u.id
  ORDER BY g.email;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_signup_email_directory()
RETURNS TABLE(
  roster_id uuid, full_name text, email text, department text, job_position text,
  added_at timestamptz, is_registered boolean, account_active boolean,
  registered_at timestamptz, email_confirmed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Platform Super Admin access required'
      USING errcode = '42501';
  END IF;

  RETURN QUERY
  SELECT
    r.id, r.full_name, lower(trim(r.email)), r.department, r.position, r.created_at,
    (u.id IS NOT NULL), p.active, u.created_at, u.email_confirmed_at
  FROM public.roster r
  LEFT JOIN LATERAL (
    SELECT au.id, au.created_at, au.email_confirmed_at
    FROM auth.users au
    WHERE lower(trim(au.email)) = lower(trim(r.email))
    ORDER BY au.created_at DESC LIMIT 1
  ) u ON true
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE nullif(trim(r.email), '') IS NOT NULL
  ORDER BY r.full_name ASC, r.email ASC;
END;
$function$;
