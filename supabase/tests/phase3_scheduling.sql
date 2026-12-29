-- DayBoard Phase 3: scheduling integrity tests.
-- One transaction that rolls back. Every expected failure is checked by message; an unexpected result raises.
-- Two admins booking the same person: the second booking must be refused. Overlap in the database is
-- impossible (exclusion constraint work_blocks_no_overlap), so concurrent bookings are serialised by it.

begin;

-- ------------------------------------------------------------ fixtures
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('ba000000-0000-0000-0000-000000000001','authenticated','authenticated','sch-owner@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Owner"}'::jsonb, now(), now()),
  ('ba000000-0000-0000-0000-000000000002','authenticated','authenticated','sch-admin2@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Second Admin"}'::jsonb, now(), now()),
  ('ba000000-0000-0000-0000-000000000003','authenticated','authenticated','sch-memberA@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Member A"}'::jsonb, now(), now()),
  ('ba000000-0000-0000-0000-000000000004','authenticated','authenticated','sch-memberB@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Member B"}'::jsonb, now(), now());

insert into public.studios (id, name, join_code, created_by) values
  ('bb000000-0000-0000-0000-000000000001','Sched Studio','SCHD01','ba000000-0000-0000-0000-000000000001');

insert into public.memberships (studio_id, user_id, role, status) values
  ('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000001','owner','active'),
  ('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','admin','active'),
  ('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000003','member','active'),
  ('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000004','member','active');

insert into public.tasks (id, studio_id, title, notes, status, created_by, assignee_ids) values
  ('bc000000-0000-0000-0000-000000000001','bb000000-0000-0000-0000-000000000001','Task One','', 'pending','ba000000-0000-0000-0000-000000000001','{}'),
  ('bc000000-0000-0000-0000-000000000002','bb000000-0000-0000-0000-000000000001','Task Two','', 'pending','ba000000-0000-0000-0000-000000000001','{}'),
  ('bc000000-0000-0000-0000-000000000003','bb000000-0000-0000-0000-000000000001','Own Task','', 'pending','ba000000-0000-0000-0000-000000000003','{}'),
  ('bc000000-0000-0000-0000-000000000004','bb000000-0000-0000-0000-000000000001','Owner Only','', 'pending','ba000000-0000-0000-0000-000000000001','{}');

-- ------------------------------------------------------------ 1. owner books two people
-- Runs as the database owner with JWT claims set per actor; RLS is not the subject of this file.
select set_config('request.jwt.claims', '{"sub":"ba000000-0000-0000-0000-000000000001","role":"authenticated","email":"sch-owner@test.local"}', true);

select public.set_task_schedule(
  'bc000000-0000-0000-0000-000000000001',
  array['ba000000-0000-0000-0000-000000000003','ba000000-0000-0000-0000-000000000004']::uuid[],
  '2027-01-04 10:00:00+05:30', '2027-01-04 12:00:00+05:30');

do $$
declare n int;
begin
  select count(*) into n from public.work_blocks where task_id = 'bc000000-0000-0000-0000-000000000001';
  if n <> 2 then raise exception 'expected 2 blocks for two assignees, got %', n; end if;
end $$;

-- ------------------------------------------------------------ 2. second admin tries the same slot
select set_config('request.jwt.claims', '{"sub":"ba000000-0000-0000-0000-000000000002","role":"authenticated","email":"sch-admin2@test.local"}', true);

do $$
begin
  begin
    perform public.set_task_schedule('bc000000-0000-0000-0000-000000000002', array['ba000000-0000-0000-0000-000000000003']::uuid[], '2027-01-04 11:00:00+05:30', '2027-01-04 13:00:00+05:30');
    raise exception 'EXPECTED FAILURE NOT RAISED: overlapping booking by second admin';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
    if sqlerrm not like '%Member A is working on Task One 10:00 AM–12:00 PM%' then
      raise exception 'wrong message for overlap: %', sqlerrm;
    end if;
  end;
end $$;

-- Touching slots are allowed: 12:00–13:00 starts when the first booking ends.
select public.set_task_schedule('bc000000-0000-0000-0000-000000000002', array['ba000000-0000-0000-0000-000000000003']::uuid[], '2027-01-04 12:00:00+05:30', '2027-01-04 13:00:00+05:30');

-- ------------------------------------------------------------ 3. approved leave blocks booking
select set_config('request.jwt.claims', '{"sub":"ba000000-0000-0000-0000-000000000001","role":"authenticated","email":"sch-owner@test.local"}', true);
insert into public.unavailability (id, studio_id, person_id, kind, starts_at, ends_at, approval, note) values
  ('bd000000-0000-0000-0000-000000000001','bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000004','leave','2027-01-04 14:00:00+05:30','2027-01-04 18:00:00+05:30','approved','Family');

do $$
begin
  begin
    perform public.set_task_schedule('bc000000-0000-0000-0000-000000000002', array['ba000000-0000-0000-0000-000000000004']::uuid[], '2027-01-04 15:00:00+05:30', '2027-01-04 16:00:00+05:30');
    raise exception 'EXPECTED FAILURE NOT RAISED: booking during leave';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
    if sqlerrm not like '%Member B is on leave 2:00 PM–6:00 PM%' then
      raise exception 'wrong message for leave: %', sqlerrm;
    end if;
  end;
end $$;

-- A raw insert that overlaps is refused by the database itself.
do $$
begin
  begin
    insert into public.work_blocks (studio_id, task_id, person_id, starts_at, ends_at)
    values ('bb000000-0000-0000-0000-000000000001','bc000000-0000-0000-0000-000000000002','ba000000-0000-0000-0000-000000000003','2027-01-04 11:30:00+05:30','2027-01-04 11:45:00+05:30');
    raise exception 'EXPECTED FAILURE NOT RAISED: raw overlapping insert';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
  end;
end $$;

-- Approving a leave request over scheduled work is refused.
insert into public.unavailability (id, studio_id, person_id, kind, starts_at, ends_at, approval, note) values
  ('bd000000-0000-0000-0000-000000000002','bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000004','leave','2027-01-04 10:30:00+05:30','2027-01-04 11:30:00+05:30','pending','Dentist');

do $$
begin
  begin
    update public.unavailability set approval = 'approved' where id = 'bd000000-0000-0000-0000-000000000002';
    raise exception 'EXPECTED FAILURE NOT RAISED: approving leave over work';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
    if sqlerrm not like '%already has work scheduled (Task One)%' then
      raise exception 'wrong message for approval clash: %', sqlerrm;
    end if;
  end;
end $$;

-- ------------------------------------------------------------ 4. members
select set_config('request.jwt.claims', '{"sub":"ba000000-0000-0000-0000-000000000003","role":"authenticated","email":"sch-memberA@test.local"}', true);

-- Member A cannot book Member B on a task they are on.
do $$
begin
  begin
    perform public.set_task_schedule('bc000000-0000-0000-0000-000000000002', array['ba000000-0000-0000-0000-000000000004']::uuid[], '2027-01-04 16:00:00+05:30', '2027-01-04 17:00:00+05:30');
    raise exception 'EXPECTED FAILURE NOT RAISED: member booked someone else';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
    if sqlerrm not like '%Members can only schedule tasks for themselves%' then
      raise exception 'wrong message for member booking: %', sqlerrm;
    end if;
  end;
end $$;

-- Member A can schedule their own task for themselves.
select public.set_task_schedule('bc000000-0000-0000-0000-000000000003', array['ba000000-0000-0000-0000-000000000003']::uuid[], '2027-01-04 15:00:00+05:30', '2027-01-04 16:00:00+05:30');

-- Member A cannot edit a task they are not on.
do $$
begin
  begin
    perform public.clear_task_schedule('bc000000-0000-0000-0000-000000000004');
    raise exception 'EXPECTED FAILURE NOT RAISED: member changed someone else''s task';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
    if sqlerrm not like '%You can only change tasks you created or are on%' then
      raise exception 'wrong message for member edit: %', sqlerrm;
    end if;
  end;
end $$;

-- ------------------------------------------------------------ 5. move and cancel (owner)
select set_config('request.jwt.claims', '{"sub":"ba000000-0000-0000-0000-000000000001","role":"authenticated","email":"sch-owner@test.local"}', true);

-- Move Task One to 13:00–15:00 for Member A only (no overlap with leave or Task Two).
select public.set_task_schedule('bc000000-0000-0000-0000-000000000001', array['ba000000-0000-0000-0000-000000000003']::uuid[], '2027-01-04 13:00:00+05:30', '2027-01-04 15:00:00+05:30');

-- Cancel Task Two's booking.
select public.clear_task_schedule('bc000000-0000-0000-0000-000000000002');

-- ------------------------------------------------------------ 6. Assign panel create (one call)
select set_config('request.jwt.claims', '{"sub":"ba000000-0000-0000-0000-000000000001","role":"authenticated","email":"sch-owner@test.local"}', true);

do $$
declare v_id uuid; n int;
begin
  v_id := public.create_task_scheduled('bb000000-0000-0000-0000-000000000001', 'Created Booked', null, '', 'normal', false, null, null,
    array['ba000000-0000-0000-0000-000000000003','ba000000-0000-0000-0000-000000000004']::uuid[],
    '2027-01-05 10:00:00+05:30', '2027-01-05 11:00:00+05:30');
  select count(*) into n from public.work_blocks where task_id = v_id;
  if n <> 2 then raise exception 'create_task_scheduled: expected 2 blocks, got %', n; end if;
  -- Same people, same time, via create: refused, and no task row is left behind.
  begin
    perform public.create_task_scheduled('bb000000-0000-0000-0000-000000000001', 'Clash Create', null, '', 'normal', false, null, null,
      array['ba000000-0000-0000-0000-000000000003']::uuid[],
      '2027-01-05 10:30:00+05:30', '2027-01-05 11:30:00+05:30');
    raise exception 'EXPECTED FAILURE NOT RAISED: create clash';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
    if sqlerrm not like '%Member A is working on Created Booked 10:00 AM–11:00 AM%' then
      raise exception 'wrong message for create clash: %', sqlerrm;
    end if;
  end;
  if exists (select 1 from public.tasks where title = 'Clash Create') then
    raise exception 'create_task_scheduled left a task behind after a clash';
  end if;
end $$;

-- ------------------------------------------------------------ final checks (rolled back)
select
  (select count(*) from public.work_blocks where task_id = 'bc000000-0000-0000-0000-000000000001') = 1 as moved_to_one_person,
  (select starts_at from public.work_blocks where task_id = 'bc000000-0000-0000-0000-000000000001') = '2027-01-04 13:00:00+05:30' as moved_start_correct,
  (select count(*) from public.work_blocks where task_id = 'bc000000-0000-0000-0000-000000000002') = 0 as booking_cancelled,
  (select cardinality(assignee_ids) from public.tasks where id = 'bc000000-0000-0000-0000-000000000002') = 0 as assignees_cleared,
  (select count(*) from public.task_activity where task_id = 'bc000000-0000-0000-0000-000000000002' and text = 'Booking cancelled') = 1 as cancel_logged,
  (select count(*) from public.tasks where title = 'Created Booked') = 1 as create_task_once,
  (select count(*) from public.work_blocks b join public.work_blocks c on b.person_id = c.person_id and b.id < c.id
     and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(c.starts_at, c.ends_at, '[)')) = 0 as no_overlaps_left;

rollback;
