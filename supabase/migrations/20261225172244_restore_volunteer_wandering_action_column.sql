ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS wandering_action text NOT NULL DEFAULT '';

COMMENT ON COLUMN public.applications.wandering_action IS
  'Volunteer application response describing the action the applicant would take when another volunteer is wandering during the conference.';

NOTIFY pgrst, 'reload schema';
