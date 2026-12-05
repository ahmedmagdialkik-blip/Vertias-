-- Place Volunteers before Human Resources in Executive Board department order
-- so Human Resources appears after Secretariat, Security, and Volunteers.

update public.eb_departments
set sort_order = 5
where name = 'Volunteers';

update public.eb_departments
set sort_order = 6
where name = 'Human Resources';
