-- VERITAS MUN: additive portal compatibility foundation.
-- Preserves all existing users, passwords, profiles, applications, RLS and stored files.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '';
ALTER TABLE public.audit_log
  ADD COLUMN IF NOT EXISTS user_email text NOT NULL DEFAULT '';

UPDATE public.profiles p
SET email = lower(trim(u.email))
FROM auth.users u
WHERE p.id = u.id AND u.email IS NOT NULL AND trim(u.email) <> ''
  AND (p.email IS NULL OR trim(p.email) = '');

UPDATE public.profiles p
SET email = lower(trim(r.email))
FROM public.roster r
WHERE p.roster_id = r.id AND r.email IS NOT NULL AND trim(r.email) <> ''
  AND (p.email IS NULL OR trim(p.email) = '');

CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_lower_unique_idx
  ON public.profiles (lower(email)) WHERE trim(email) <> '';

-- Keep new profile email values synchronized from Supabase Auth.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.roster%rowtype; v_role text;
BEGIN
  SELECT * INTO r FROM public.roster WHERE email = lower(new.email);
  IF NOT FOUND THEN RAISE EXCEPTION 'This email is not on the team list'; END IF;
  v_role := CASE
    WHEN r.make_admin OR lower(trim(coalesce(r.department,''))) IN ('it','secretaries','secretary','secretariat') THEN 'admin'
    WHEN coalesce(r.position,'') ILIKE '%head%' THEN 'head' ELSE 'member' END;
  INSERT INTO public.profiles (id, roster_id, email, full_name, department, position, role, active)
  VALUES (new.id, r.id, lower(trim(new.email)), r.full_name, r.department, r.position, v_role, true)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    roster_id = COALESCE(public.profiles.roster_id, EXCLUDED.roster_id);
  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$$;

CREATE OR REPLACE FUNCTION public.is_active_member()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND active = true);
$$;

CREATE OR REPLACE FUNCTION public.is_head_or_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND active = true AND role IN ('head', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.current_department()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(department, '') FROM public.profiles
  WHERE id = auth.uid() AND active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.department_matches_track(dept text, target_track text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT
    lower(trim(coalesce(dept, ''))) = lower(trim(coalesce(target_track, '')))
    OR (lower(trim(coalesce(target_track, ''))) = 'volunteers' AND lower(trim(coalesce(dept, ''))) LIKE '%volunteer%')
    OR (lower(trim(coalesce(target_track, ''))) = 'security' AND lower(trim(coalesce(dept, ''))) LIKE '%security%')
    OR (lower(trim(coalesce(target_track, ''))) = 'press'
        AND (lower(trim(coalesce(dept, ''))) LIKE '%press%' OR lower(trim(coalesce(dept, ''))) LIKE '%media%'));
$$;

REVOKE ALL ON FUNCTION public.is_active_member() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_head_or_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.current_department() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_member() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_head_or_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_department() TO authenticated;
GRANT EXECUTE ON FUNCTION public.department_matches_track(text, text) TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.committees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  description text NOT NULL DEFAULT '',
  image_url text NOT NULL DEFAULT '',
  abbreviation text NOT NULL DEFAULT '',
  chamber text NOT NULL DEFAULT 'General Assembly',
  difficulty text NOT NULL DEFAULT 'Intermediate',
  topics jsonb NOT NULL DEFAULT '[]'::jsonb,
  chair_name text NOT NULL DEFAULT '',
  vice_chair_name text NOT NULL DEFAULT '',
  capacity integer NOT NULL DEFAULT 30 CHECK (capacity > 0),
  sort_order integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_committees_sort_order
  ON public.committees (sort_order ASC, created_at ASC);
ALTER TABLE public.committees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "committees_public_read_enabled" ON public.committees;
CREATE POLICY "committees_public_read_enabled" ON public.committees
  FOR SELECT TO anon, authenticated
  USING (enabled = true OR public.is_admin());

DROP POLICY IF EXISTS "committees_admin_write" ON public.committees;
CREATE POLICY "committees_admin_write" ON public.committees
  FOR ALL TO authenticated
  USING (public.is_cms_authorized())
  WITH CHECK (public.is_cms_authorized());

DROP TRIGGER IF EXISTS trg_committees_updated_at ON public.committees;
CREATE TRIGGER trg_committees_updated_at
BEFORE UPDATE ON public.committees
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

UPDATE storage.buckets
SET file_size_limit = 1073741824
WHERE id = 'application-proofs';
