create table if not exists public.delegate_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null,
  date_of_birth date not null,
  school text not null,
  grade text not null,
  emergency_contact_name text not null,
  emergency_contact_phone text not null,
  past_experience text not null,
  proof_files jsonb not null default '[]'::jsonb,
  committee_preferences jsonb not null,
  pre_conference_training boolean not null,
  skills_to_develop text not null,
  status text not null default 'pending',
  decision_note text not null default '',
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint delegate_applications_name_length check (char_length(btrim(full_name)) between 2 and 120),
  constraint delegate_applications_email_valid check (
    email = lower(btrim(email))
    and char_length(email) between 5 and 254
    and email ~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
  ),
  constraint delegate_applications_phone_valid check (phone ~ '^\+9665[0-9]{8}$'),
  constraint delegate_applications_emergency_phone_valid check (emergency_contact_phone ~ '^\+9665[0-9]{8}$'),
  constraint delegate_applications_school_length check (char_length(btrim(school)) between 2 and 180),
  constraint delegate_applications_grade_length check (char_length(btrim(grade)) between 2 and 50),
  constraint delegate_applications_emergency_name_length check (char_length(btrim(emergency_contact_name)) between 2 and 120),
  constraint delegate_applications_experience_length check (char_length(btrim(past_experience)) between 1 and 3000),
  constraint delegate_applications_proofs_shape check (
    jsonb_typeof(proof_files) = 'array' and jsonb_array_length(proof_files) <= 5
  ),
  constraint delegate_applications_preferences_shape check (
    jsonb_typeof(committee_preferences) = 'array' and jsonb_array_length(committee_preferences) = 3
  ),
  constraint delegate_applications_skills_length check (char_length(btrim(skills_to_develop)) between 5 and 3000),
  constraint delegate_applications_status_valid check (status in ('pending', 'accepted', 'rejected', 'waitlisted')),
  constraint delegate_applications_decision_note_length check (char_length(decision_note) <= 2500),
  constraint delegate_applications_birth_date_valid check (date_of_birth >= date '1900-01-01')
);

create index if not exists delegate_applications_created_at_idx
  on public.delegate_applications (created_at desc);
create index if not exists delegate_applications_email_idx
  on public.delegate_applications (email);

alter table public.delegate_applications enable row level security;

revoke all on table public.delegate_applications from anon, authenticated;
grant insert (
  id, full_name, email, phone, date_of_birth, school, grade,
  emergency_contact_name, emergency_contact_phone, past_experience,
  proof_files, committee_preferences, pre_conference_training, skills_to_develop
) on table public.delegate_applications to anon, authenticated;
grant select on table public.delegate_applications to authenticated;
grant update (status, decision_note, decided_by, decided_at)
  on table public.delegate_applications to authenticated;

drop policy if exists delegate_applications_public_insert on public.delegate_applications;
create policy delegate_applications_public_insert
  on public.delegate_applications
  for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and decision_note = ''
    and decided_by is null
    and decided_at is null
    and char_length(btrim(full_name)) between 2 and 120
    and email = lower(btrim(email))
    and email ~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    and phone ~ '^\+9665[0-9]{8}$'
    and emergency_contact_phone ~ '^\+9665[0-9]{8}$'
    and date_of_birth >= date '1900-01-01'
    and date_of_birth < current_date
    and char_length(btrim(school)) between 2 and 180
    and char_length(btrim(grade)) between 2 and 50
    and char_length(btrim(emergency_contact_name)) between 2 and 120
    and char_length(btrim(past_experience)) between 1 and 3000
    and jsonb_typeof(proof_files) = 'array'
    and jsonb_array_length(proof_files) <= 5
    and jsonb_typeof(committee_preferences) = 'array'
    and jsonb_array_length(committee_preferences) = 3
    and pre_conference_training is not null
    and char_length(btrim(skills_to_develop)) between 5 and 3000
  );

drop policy if exists delegate_applications_admin_read on public.delegate_applications;
create policy delegate_applications_admin_read
  on public.delegate_applications
  for select
  to authenticated
  using (is_admin());

drop policy if exists delegate_applications_admin_update on public.delegate_applications;
create policy delegate_applications_admin_update
  on public.delegate_applications
  for update
  to authenticated
  using (is_admin())
  with check (
    is_admin()
    and status in ('pending', 'accepted', 'rejected', 'waitlisted')
    and char_length(decision_note) <= 2500
  );

create or replace function public.normalize_and_validate_delegate_application()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_preference_count integer;
  v_canonical_preferences jsonb;
  v_file jsonb;
begin
  new.full_name := btrim(regexp_replace(new.full_name, '\s+', ' ', 'g'));
  new.email := lower(btrim(new.email));
  new.school := btrim(regexp_replace(new.school, '\s+', ' ', 'g'));
  new.grade := btrim(new.grade);
  new.emergency_contact_name := btrim(regexp_replace(new.emergency_contact_name, '\s+', ' ', 'g'));
  new.past_experience := btrim(new.past_experience);
  new.skills_to_develop := btrim(new.skills_to_develop);

  if new.phone !~ '^\+9665[0-9]{8}$' or new.emergency_contact_phone !~ '^\+9665[0-9]{8}$' then
    raise exception 'Enter valid Saudi mobile numbers in international format.';
  end if;

  if new.date_of_birth >= current_date then
    raise exception 'Date of birth must be in the past.';
  end if;

  if jsonb_typeof(new.committee_preferences) <> 'array'
     or jsonb_array_length(new.committee_preferences) <> 3 then
    raise exception 'Select exactly three committee preferences.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(new.committee_preferences) as pref(value)
    where coalesce(pref.value ->> 'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'A selected committee is invalid.';
  end if;

  select count(distinct pref.value ->> 'id')
    into v_preference_count
  from jsonb_array_elements(new.committee_preferences) as pref(value);

  if v_preference_count <> 3 then
    raise exception 'Each committee preference must be different.';
  end if;

  select
    count(*)::integer,
    jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by pref.ordinality)
  into v_preference_count, v_canonical_preferences
  from jsonb_array_elements(new.committee_preferences) with ordinality as pref(value, ordinality)
  join public.committees c
    on c.id = (pref.value ->> 'id')::uuid
   and c.enabled = true;

  if v_preference_count <> 3 then
    raise exception 'The selected committees are no longer available. Refresh the form and try again.';
  end if;

  new.committee_preferences := v_canonical_preferences;

  if jsonb_typeof(new.proof_files) <> 'array' or jsonb_array_length(new.proof_files) > 5 then
    raise exception 'Attach no more than five proof files.';
  end if;

  for v_file in select value from jsonb_array_elements(new.proof_files)
  loop
    if coalesce(v_file ->> 'path', '') !~ (
      '^delegate-proofs/' || new.id::text || '/[0-9]+-[0-9]+-[A-Za-z0-9][A-Za-z0-9._-]{0,180}$'
    ) then
      raise exception 'A proof attachment path is invalid.';
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_normalize_validate_delegate_application on public.delegate_applications;
create trigger trg_normalize_validate_delegate_application
  before insert on public.delegate_applications
  for each row execute function public.normalize_and_validate_delegate_application();

revoke all on function public.normalize_and_validate_delegate_application() from public;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'delegate-application-proofs',
  'delegate-application-proofs',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists delegate_proofs_public_upload on storage.objects;
create policy delegate_proofs_public_upload
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'delegate-application-proofs'
    and name ~* '^delegate-proofs/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]+-[0-9]+-[A-Za-z0-9][A-Za-z0-9._-]{0,180}$'
  );

drop policy if exists delegate_proofs_admin_read on storage.objects;
create policy delegate_proofs_admin_read
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'delegate-application-proofs' and is_admin());
