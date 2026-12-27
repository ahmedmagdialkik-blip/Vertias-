-- Add Adel Naimi to the approved VERITAS MUN Secretariat roster.
-- Senior Advisor is recognized by handle_new_user() as a Secretariat admin role.
-- Keep make_admin=false so this does not grant Platform Super Admin permission.
insert into public.roster (full_name, email, department, position, make_admin)
values (
  'Adel Naimi',
  'adel.naimi2010@gmail.com',
  'Senior Advisors',
  'Senior Advisor',
  false
)
on conflict (email) do update
set full_name = excluded.full_name,
    department = excluded.department,
    position = excluded.position,
    make_admin = false;
