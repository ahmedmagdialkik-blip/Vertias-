-- Harden roster email normalization and preserve Secretariat Admin mapping for future signups.
-- Use explicit Unicode code points so copied zero-width and directional characters are removed.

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
