-- Grant Platform Super Admin privileges to diavlo3444@gmail.com (Mohammed Magdi).
-- Sets make_admin = true on the team roster (for future signups via handle_new_user)
-- and updates any existing matching profile with role = 'admin', active = true,
-- and permissions['platform.super_admin'] = true while preserving other permissions.

DO $$
DECLARE
  v_target_email constant text := 'diavlo3444@gmail.com';
  v_ignored_chars constant text := chr(173) || chr(8203) || chr(8204) || chr(8205)
    || chr(8206) || chr(8207) || chr(65279);
  v_roster_id uuid;
  v_roster_matches integer := 0;
  v_profiles_updated integer := 0;
  v_has_account_role boolean := false;
BEGIN
  SELECT count(*), (array_agg(id))[1]
    INTO v_roster_matches, v_roster_id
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
  ) = v_target_email;

  IF v_roster_matches <> 1 THEN
    RAISE EXCEPTION 'Expected exactly 1 roster row for %, found %.', v_target_email, v_roster_matches;
  END IF;

  UPDATE public.roster
  SET make_admin = true
  WHERE id = v_roster_id;

  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'roster'
      AND column_name = 'account_role'
  ) INTO v_has_account_role;

  IF v_has_account_role THEN
    UPDATE public.roster
    SET account_role = 'admin'
    WHERE id = v_roster_id;
  END IF;

  UPDATE public.profiles
  SET
    role = 'admin',
    active = true,
    roster_id = coalesce(roster_id, v_roster_id),
    permissions = coalesce(permissions, '{}'::jsonb)
      || jsonb_build_object('platform.super_admin', true)
  WHERE roster_id = v_roster_id
     OR lower(
       normalize(
         regexp_replace(
           translate(coalesce(email, ''), v_ignored_chars, ''),
           '^[[:space:]]+|[[:space:]]+$',
           '',
           'g'
         ),
         NFKC
       )
     ) = v_target_email;

  GET DIAGNOSTICS v_profiles_updated = ROW_COUNT;

  INSERT INTO public.audit_log (user_id, user_email, action, details)
  VALUES (
    NULL,
    'system',
    'platform_super_admin_granted',
    jsonb_build_object(
      'email', v_target_email,
      'roster_id', v_roster_id,
      'profiles_updated', v_profiles_updated,
      'make_admin', true,
      'permission', 'platform.super_admin'
    )
  );
END;
$$;
