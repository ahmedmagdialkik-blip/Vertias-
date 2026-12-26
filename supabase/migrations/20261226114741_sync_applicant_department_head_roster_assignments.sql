-- Reconcile current Executive Board roster assignments that affect
-- applicant-review permissions and prevent stale Press/Security access.

DO $$
DECLARE
  n integer;
BEGIN
  UPDATE public.roster
  SET position = 'Male Head'
  WHERE email = 'mamrsabry@gmail.com'
    AND department = 'Volunteers'
    AND full_name = 'Mohammed El Nahas'
    AND position = 'Member';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one Volunteers male-head roster row; updated %.', n;
  END IF;

  UPDATE public.profiles
  SET position = 'Male Head',
      role = 'head',
      eb_rank = 'head',
      section = 'Male'
  WHERE email = 'mamrsabry@gmail.com'
    AND department = 'Volunteers'
    AND full_name = 'Mohammed El Nahas'
    AND role = 'member'
    AND active = true;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one active Volunteers member account; updated %.', n;
  END IF;

  UPDATE public.roster
  SET department = 'Human Resources',
      position = 'Co-Head'
  WHERE email = 'tjmuhtadi@gmail.com'
    AND department = 'Media/Press'
    AND full_name = 'Talia Almuhtadi'
    AND position = 'Co-head';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one Talia Almuhtadi roster row; updated %.', n;
  END IF;

  UPDATE public.roster
  SET department = 'Human Resources',
      position = 'Co-Head'
  WHERE email = 'adghalwa@gmail.com'
    AND department = 'Media/Press'
    AND full_name = 'Adam Abu Ghalwa'
    AND position = 'Head';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one Adam Abu Ghalwa roster row; updated %.', n;
  END IF;

  UPDATE public.roster
  SET position = 'Member'
  WHERE email = 'amoulehoualla@gmail.com'
    AND department = 'Security'
    AND full_name = 'Amal Houalla'
    AND position = 'Co-female head';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one obsolete Security Co-Female Head row; updated %.', n;
  END IF;
END;
$$;

INSERT INTO public.audit_log (user_id, user_email, action, details)
VALUES
  (
    NULL, 'system', 'department_application_access_roster_correction',
    jsonb_build_object(
      'email', 'mamrsabry@gmail.com',
      'previous_position', 'Member',
      'new_position', 'Male Head',
      'department', 'Volunteers',
      'reason', 'Current Executive Board list supplied for application-access audit'
    )
  ),
  (
    NULL, 'system', 'department_roster_reassignment',
    jsonb_build_object(
      'email', 'tjmuhtadi@gmail.com',
      'previous_department', 'Media/Press',
      'new_department', 'Human Resources',
      'new_position', 'Co-Head',
      'reason', 'Current Executive Board list supplied for application-access audit'
    )
  ),
  (
    NULL, 'system', 'department_roster_reassignment',
    jsonb_build_object(
      'email', 'adghalwa@gmail.com',
      'previous_department', 'Media/Press',
      'new_department', 'Human Resources',
      'new_position', 'Co-Head',
      'reason', 'Current Executive Board list supplied for application-access audit'
    )
  ),
  (
    NULL, 'system', 'department_roster_role_downgrade',
    jsonb_build_object(
      'email', 'amoulehoualla@gmail.com',
      'previous_position', 'Co-female head',
      'new_position', 'Member',
      'department', 'Security',
      'reason', 'Current Executive Board list marks the Co-Female Head position as TBD'
    )
  );
