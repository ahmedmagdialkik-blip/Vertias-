-- The platform-super-admin predicate only reads the caller's own profile.
-- Run it as invoker so it does not add another exposed SECURITY DEFINER endpoint.
CREATE OR REPLACE FUNCTION public.is_platform_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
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
