-- Give the Secretariat leadership positions the same VERITAS Admin role.
-- This is intentionally NOT Super Admin: no super-admin role or override privileges are granted.
-- Applies to existing profiles and future roster-based account creation.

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
  v_email text;
BEGIN
  -- Normalize user-entered and stored email text the same way.
  -- This removes zero-width/directional characters and soft hyphens that can
  -- be introduced when copying an address, then applies Unicode NFKC.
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
          '',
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

  v_role := CASE
    WHEN coalesce(r.make_admin, false) THEN 'admin'
    WHEN v_normalized_position IN (
      'sg',
      'secretarygeneral',
      'dsg',
      'deputysecretarygeneral',
      'usg',
      'undersecretarygeneral',
      'senioradvisor',
      'senioradviser'
    ) THEN 'admin'
    WHEN v_normalized_position LIKE '%head%' THEN 'head'
    ELSE 'member'
  END;

  v_eb_rank := CASE
    WHEN v_normalized_position LIKE 'co%head' THEN 'co_head'
    WHEN v_normalized_position LIKE '%head%' THEN 'head'
    ELSE 'member'
  END;

  INSERT INTO public.profiles (
    id, roster_id, email, full_name, department, position, role, active, eb_rank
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
    v_eb_rank
  )
  ON CONFLICT (id) DO UPDATE SET
    email = excluded.email,
    roster_id = coalesce(public.profiles.roster_id, excluded.roster_id);

  RETURN new;
END;
$function$;

-- Upgrade every already-created account whose current profile OR linked roster
-- identifies it as SG, DSG, USG, or Senior Advisor/Adviser. Preserve all other fields.
UPDATE public.profiles p
SET role = 'admin'
WHERE
  regexp_replace(lower(coalesce(p.position, '')), '[^a-z]', '', 'g')
    IN ('sg', 'secretarygeneral', 'dsg', 'deputysecretarygeneral',
        'usg', 'undersecretarygeneral', 'senioradvisor', 'senioradviser')
  OR EXISTS (
    SELECT 1
    FROM public.roster r
    WHERE r.id = p.roster_id
      AND regexp_replace(lower(coalesce(r.position, '')), '[^a-z]', '', 'g')
        IN ('sg', 'secretarygeneral', 'dsg', 'deputysecretarygeneral',
            'usg', 'undersecretarygeneral', 'senioradvisor', 'senioradviser')
  );
