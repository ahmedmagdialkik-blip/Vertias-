-- Veritas MUN: Press Application Track, Unified Schema & Storage Migration
-- Run this script once in the Supabase SQL Editor (Dashboard -> SQL Editor).

-- 1. EXPAND GRADE CHECK CONSTRAINT TO INCLUDE 9TH GRADE & FULL GRADE LABELS
do $$
declare
  cname text;
begin
  for cname in
    select conname
    from pg_constraint
    where conrelid = 'public.applications'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%grade%'
  loop
    execute format('alter table public.applications drop constraint if exists %I', cname);
  end loop;
end $$;

alter table public.applications
  add constraint applications_grade_check
  check (
    grade in (
      '',
      '9',
      '9th Grade',
      '10',
      '10th Grade',
      '11',
      '11th Grade',
      '12',
      '12th Grade',
      'First Year University',
      'First year university'
    )
  );

-- 2. ADD PRESS & UNIFIED APPLICATION COLUMNS (PRESERVES ALL EXISTING ROWS)
alter table public.applications add column if not exists birth_date text not null default '';
alter table public.applications add column if not exists equipment text not null default '';
alter table public.applications add column if not exists upload_access boolean;
alter table public.applications add column if not exists attend_orientation boolean;
alter table public.applications add column if not exists medical_concerns text not null default 'N/A';
alter table public.applications add column if not exists extra_answers jsonb not null default '{}'::jsonb;

-- 3. SUPPORT PRESS / MEDIA HEADS IN DEPARTMENT-TO-TRACK MATCHING
create or replace function public.department_matches_track(dept text, target_track text)
returns boolean
language sql
immutable
as $$
  select
    lower(trim(coalesce(dept, ''))) = lower(trim(coalesce(target_track, '')))
    or (
      lower(trim(coalesce(target_track, ''))) = 'volunteers'
      and lower(trim(coalesce(dept, ''))) like '%volunteer%'
    )
    or (
      lower(trim(coalesce(target_track, ''))) = 'security'
      and lower(trim(coalesce(dept, ''))) like '%security%'
    )
    or (
      lower(trim(coalesce(target_track, ''))) = 'press'
      and (
        lower(trim(coalesce(dept, ''))) like '%press%'
        or lower(trim(coalesce(dept, ''))) like '%media%'
      )
    );
$$;

-- 4. ALLOW PRESS CERTIFICATES / PROOFS IN PRIVATE APPLICATION-PROOFS BUCKET
drop policy if exists "application_proofs_public_insert" on storage.objects;
create policy "application_proofs_public_insert" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'application-proofs'
    and (
      name like 'security-proofs/%'
      or name like 'volunteer-proofs/%'
      or name like 'press-proofs/%'
    )
    and position('..' in name) = 0
  );

drop policy if exists "application_proofs_eb_read" on storage.objects;
create policy "application_proofs_eb_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'application-proofs'
    and (
      public.is_admin()
      or (
        public.is_head_or_admin()
        and (
          (name like 'security-proofs/%' and public.department_matches_track(public.current_department(), 'Security'))
          or (name like 'volunteer-proofs/%' and public.department_matches_track(public.current_department(), 'Volunteers'))
          or (name like 'press-proofs/%' and public.department_matches_track(public.current_department(), 'Press'))
        )
      )
    )
  );
