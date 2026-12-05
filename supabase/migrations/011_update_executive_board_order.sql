-- Update Executive Board department order and member roster cleanly
-- Keeps Secretariat first and places all 12 departments in ranked order below it.

insert into public.eb_departments (name, sort_order) values
  ('Secretariat', 0),
  ('Senior Advisors', 1),
  ('Logistics', 2),
  ('Security', 3),
  ('Media / Press', 4),
  ('Human Resources', 5),
  ('Volunteers', 6),
  ('IT', 7),
  ('Design', 8),
  ('Marketing', 9),
  ('DCC', 10),
  ('Ceremonies', 11),
  ('PR', 12)
on conflict (name) do update
  set sort_order = excluded.sort_order;

delete from public.eb_members;

insert into public.eb_members (department_id, full_name, role, sort_order)
select d.id, v.full_name, v.role, v.sort_order
from (
  values
    ('Secretariat', 'Laila Mohammad', 'Secretary General (SG)', 0),
    ('Secretariat', 'Laya', 'Deputy Secretary General (DSG)', 1),
    ('Secretariat', 'Zain Rawa sheda', 'Under-Secretary General (USG)', 2),

    ('Senior Advisors', 'Meshal Alqahtani', 'Senior Advisor', 0),
    ('Senior Advisors', 'Malak Awad', 'Senior Advisor', 1),

    ('Logistics', 'Ahmad El Amir', 'Logistics', 0),

    ('Security', 'Karma Mohammed', 'Female Head', 0),
    ('Security', 'Ali Al Ani', 'Male Head', 1),
    ('Security', 'Amal Houalla', 'Co-Female Head', 2),

    ('Media / Press', 'Dana Al Najjar', 'Female Head', 0),
    ('Media / Press', 'Yassin El Nahas', 'Male Head', 1),
    ('Media / Press', 'Najla Rami', 'Co-Head', 2),

    ('Human Resources', 'Rodina Mostafa', 'Head', 0),
    ('Human Resources', 'Adam Abu Ghalwa', 'Head', 1),
    ('Human Resources', 'Talia Almuhtadi', 'Co-Head', 2),

    ('Volunteers', 'Mohamed eh nahas', 'Male head', 0),
    ('Volunteers', 'Juana Hamdan', 'Female Head', 1),
    ('Volunteers', 'Thalia Barakat', 'Co-Head', 2),

    ('IT', 'Mohammed Magdi', 'Head', 0),
    ('IT', 'Saleh Samaha', 'Head', 1),
    ('IT', 'Ahmed Magdi', 'Co-Head', 2),

    ('Design', 'Jad yassin', 'Head', 0),
    ('Design', 'Saud Alanzi', 'Head', 1),
    ('Design', 'Helen Manal Sadi', 'Co-Head', 2),

    ('Marketing', 'Naya Barakat', 'Head', 0),
    ('Marketing', 'Mohammed El Nahas', 'Member', 1),
    ('Marketing', 'Ahmed Tamer El Sayed', 'Member', 2),
    ('Marketing', 'Rital Marwan Dahdal', 'Member', 3),
    ('Marketing', 'Mostafa Mahmoud Abdou', 'Member', 4),
    ('Marketing', 'Ariana Ali', 'Member', 5),

    ('DCC', 'Leen Obeidat', 'Head', 0),
    ('DCC', 'Majd Alnajjar', 'Co-Head', 1),
    ('DCC', 'Rakan Samer', 'Co-Head', 2),

    ('Ceremonies', 'Ghalyah Alabduldayem', 'Head', 0),
    ('Ceremonies', 'Aiten Mohamed', 'Co-Head', 1),

    ('PR', 'Lily Rabia', 'Head', 0)
) as v(dept_name, full_name, role, sort_order)
join public.eb_departments d on d.name = v.dept_name;
