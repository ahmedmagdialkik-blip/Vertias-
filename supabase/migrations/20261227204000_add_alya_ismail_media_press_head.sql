-- Add Alya Ismail as the unsegmented department Head for Media/Press.
-- A generic Head position keeps section neutral (rather than assigning Male/Female).
-- make_admin=false prevents Platform Super Admin assignment.
insert into public.roster (full_name, email, department, position, make_admin)
values (
  'Alya Ismail',
  'alyaismail410@gmail.com',
  'Media/Press',
  'Head',
  false
)
on conflict (email) do update
set full_name = excluded.full_name,
    department = excluded.department,
    position = excluded.position,
    make_admin = false;
