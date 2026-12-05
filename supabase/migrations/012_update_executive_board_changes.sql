-- Apply Executive Board & Secretariat updates:
-- 1. Laya Shahwan (DSG)
-- 2. Mohammad El Nahas (Volunteers Male head, Marketing Head)
-- 3. Jad Yassin capitalization + add Mira Yasin (Design) + remove Helen Manal Sadi (Design)
-- 4. Aiten Mohamed (Ceremonies Head) and Ghalyah Alabduldayem (Ceremonies Co-Head)

delete from public.eb_members;

insert into public.eb_members (department_id, full_name, role, sort_order)
select d.id, v.full_name, v.role, v.sort_order
from (
  values
    ('Secretariat', 'Laila Mohammad', 'Secretary General (SG)', 0),
    ('Secretariat', 'Laya Shahwan', 'Deputy Secretary General (DSG)', 1),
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

    ('Volunteers', 'Mohammad El Nahas', 'Male head', 0),
    ('Volunteers', 'Juana Hamdan', 'Female Head', 1),
    ('Volunteers', 'Thalia Barakat', 'Co-Head', 2),

    ('IT', 'Mohammed Magdi', 'Head', 0),
    ('IT', 'Saleh Samaha', 'Head', 1),
    ('IT', 'Ahmed Magdi', 'Co-Head', 2),

    ('Design', 'Jad Yassin', 'Head', 0),
    ('Design', 'Saud Alanzi', 'Head', 1),
    ('Design', 'Mira Yasin', 'Member', 2),

    ('Marketing', 'Naya Barakat', 'Head', 0),
    ('Marketing', 'Mohammad El Nahas', 'Head', 1),
    ('Marketing', 'Ahmed Tamer El Sayed', 'Member', 2),
    ('Marketing', 'Rital Marwan Dahdal', 'Member', 3),
    ('Marketing', 'Mostafa Mahmoud Abdou', 'Member', 4),
    ('Marketing', 'Ariana Ali', 'Member', 5),

    ('DCC', 'Leen Obeidat', 'Head', 0),
    ('DCC', 'Majd Alnajjar', 'Co-Head', 1),
    ('DCC', 'Rakan Samer', 'Co-Head', 2),

    ('Ceremonies', 'Aiten Mohamed', 'Head', 0),
    ('Ceremonies', 'Ghalyah Alabduldayem', 'Co-Head', 1),

    ('PR', 'Lily Rabia', 'Head', 0),
    ('PR', 'Ahmed Tamer El Sayed', 'Co-Head', 1)
) as v(dept_name, full_name, role, sort_order)
join public.eb_departments d on d.name = v.dept_name;
