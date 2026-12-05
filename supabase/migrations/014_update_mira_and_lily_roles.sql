-- Update Mira Yasin (Design) to Head and Lily Rabia (PR) to Co-Head

update public.eb_members m
set role = 'Head'
from public.eb_departments d
where m.department_id = d.id
  and d.name = 'Design'
  and m.full_name = 'Mira Yasin';

update public.eb_members m
set role = 'Co-Head'
from public.eb_departments d
where m.department_id = d.id
  and d.name = 'PR'
  and m.full_name = 'Lily Rabia';
