-- DayBoard holds: database tests.
-- One transaction that rolls back. Each check raises if it fails.
-- Covers: admin-only placing, confirming and releasing; members cannot read, add, change or remove holds;
-- holds are not busy and do not block bookings; a booking may go over a hold; confirm checks clashes;
-- two admins confirming the same slot; leave over a hold is information only; 15-minute steps;
-- no reminders for a hold, and reminders once it is confirmed.
-- RPC checks run as the owner (the RPCs check auth.uid()). Only the visibility checks switch to the
-- authenticated role, because RLS applies there.

begin;

create or replace function pg_temp.check(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAILED: %', p_msg; end if;
end;
$$;

-- Runs p_sql and requires it to fail with a message matching p_like.
create or replace function pg_temp.expect_fail(p_sql text, p_like text, p_msg text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FAILED: % (it succeeded)', p_msg;
exception when others then
  if sqlerrm like 'FAILED:%' or sqlerrm not like p_like then
    raise exception 'FAILED: % (got: %)', p_msg, sqlerrm;
  end if;
end;
$$;

create temp table h_state (k text primary key, v text);
grant select on h_state to authenticated;

-- ------------------------------------------------------------ fixtures
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('ed000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated','h-owner@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Owner"}'::jsonb, now(), now()),
  ('ed000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated','h-admin2@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Second Admin"}'::jsonb, now(), now()),
  ('ed000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated','h-member@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Member"}'::jsonb, now(), now());

insert into public.studios (id, name, join_code, created_by) values
  ('ee000000-0000-0000-0000-000000000001', 'Hold Studio', 'HOLDS1', 'ed000000-0000-0000-0000-000000000001');

insert into public.memberships (studio_id, user_id, role, status) values
  ('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000001', 'owner', 'active'),
  ('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000002', 'admin', 'active'),
  ('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003', 'member', 'active');

insert into public.tasks (id, studio_id, title, notes, status, needs_review, created_by, assignee_ids) values
  ('ef000000-0000-0000-0000-000000000001', 'ee000000-0000-0000-0000-000000000001', 'Confirmed edit', '', 'pending', false, 'ed000000-0000-0000-0000-000000000001', '{}');

-- Owner is the signed-in user for the RPC checks.
select set_config('request.jwt.claims', '{"sub":"ed000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- Baselines for "no reminder, no task change".
insert into h_state select 'outbox_before', count(*)::text from public.message_outbox;
insert into h_state select 'tasks_before', count(*)::text from public.tasks;

-- 1. An admin places a hold: a block with no task, flagged, with its label trimmed.
do $$
declare v_id uuid; r public.work_blocks%rowtype;
begin
  v_id := public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003',
    '2027-01-04 10:00:00+05:30', '2027-01-04 11:00:00+05:30', '  Acme pitch ');
  insert into h_state values ('hold1', v_id::text);
  select * into r from public.work_blocks where id = v_id;
  perform pg_temp.check(r.is_hold, 'hold: is_hold is set');
  perform pg_temp.check(r.task_id is null, 'hold: has no task');
  perform pg_temp.check(r.hold_label = 'Acme pitch', 'hold: label is trimmed and stored');
end $$;

-- 2. A hold sends no reminder and changes no task.
do $$
declare n_now bigint; t_now bigint;
begin
  select count(*) into n_now from public.message_outbox;
  perform pg_temp.check(n_now = (select v::bigint from h_state where k = 'outbox_before'),
    format('hold: no reminder queued (now %s)', n_now));
  select count(*) into t_now from public.tasks;
  perform pg_temp.check(t_now = (select v::bigint from h_state where k = 'tasks_before'), 'hold: no task created or changed');
end $$;

-- 3. A hold is not busy: the clash check ignores it, so the same window is still clear for bookings.
do $$
begin
  perform pg_temp.check(
    public._schedule_clash('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003',
      '2027-01-04 10:00:00+05:30', '2027-01-04 11:00:00+05:30', null) is null,
    'hold: not counted as busy');
end $$;

-- 4. Two holds may overlap each other.
do $$
declare v_id uuid;
begin
  v_id := public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003',
    '2027-01-04 10:30:00+05:30', '2027-01-04 11:30:00+05:30', 'Second pitch');
  insert into h_state values ('hold2', v_id::text);
end $$;

-- 5. A confirmed booking may be placed over a hold (the app warns first; the database allows it).
do $$
begin
  perform public.set_task_schedule('ef000000-0000-0000-0000-000000000001', array['ed000000-0000-0000-0000-000000000003']::uuid[],
    '2027-01-04 10:00:00+05:30', '2027-01-04 11:00:00+05:30');
  perform pg_temp.check(exists (select 1 from public.work_blocks where task_id = 'ef000000-0000-0000-0000-000000000001'),
    'booking over a hold: the booking is saved');
  perform pg_temp.check(exists (select 1 from public.work_blocks where id = (select v::uuid from h_state where k = 'hold1') and is_hold),
    'booking over a hold: the hold is untouched');
end $$;

-- 6. Confirming a hold into a clash is refused, and the hold stays.
do $$
begin
  perform pg_temp.expect_fail(
    format('select public.confirm_hold(%L::uuid, %L)', (select v from h_state where k = 'hold1'), 'Acme pitch'),
    '%working on%', 'confirm: refuses a clash with a confirmed booking');
  perform pg_temp.check(exists (select 1 from public.work_blocks where id = (select v::uuid from h_state where k = 'hold1') and is_hold),
    'confirm: the hold stays after a refused confirm');
end $$;

-- 7. Clear the clash, then confirm: a normal booking appears, the hold is gone, and the assigned reminder is queued.
do $$
declare v_task uuid; n bigint;
begin
  perform public.clear_task_schedule('ef000000-0000-0000-0000-000000000001');
  v_task := public.confirm_hold((select v::uuid from h_state where k = 'hold1'), 'Acme pitch');
  insert into h_state values ('task_acme', v_task::text);
  perform pg_temp.check(not exists (select 1 from public.work_blocks where id = (select v::uuid from h_state where k = 'hold1')),
    'confirm: the hold row is removed');
  perform pg_temp.check(exists (select 1 from public.work_blocks where task_id = v_task
    and person_id = 'ed000000-0000-0000-0000-000000000003' and not is_hold and starts_at = '2027-01-04 10:00:00+05:30'),
    'confirm: a normal booking is created at the same time');
  select count(*) into n from public.message_outbox where task_id = v_task and event = 'assigned';
  perform pg_temp.check(n >= 1, format('confirm: the assigned reminder is queued (got %s)', n));
end $$;

-- 8. Two admins, same slot: the second hold overlaps the booking that was just confirmed, so the second admin is refused.
select set_config('request.jwt.claims', '{"sub":"ed000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
begin
  perform pg_temp.expect_fail(
    format('select public.confirm_hold(%L::uuid, %L)', (select v from h_state where k = 'hold2'), 'Second pitch'),
    '%working on%', 'two admins, same slot: the second confirm is refused');
  perform pg_temp.check(exists (select 1 from public.work_blocks where id = (select v::uuid from h_state where k = 'hold2') and is_hold),
    'two admins, same slot: the second hold stays');
end $$;

-- 9. Release removes a hold (admin) and nothing else.
select set_config('request.jwt.claims', '{"sub":"ed000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform public.release_hold((select v::uuid from h_state where k = 'hold2'));
  perform pg_temp.check(not exists (select 1 from public.work_blocks where id = (select v::uuid from h_state where k = 'hold2')),
    'release: hold removed');
  perform pg_temp.check(exists (select 1 from public.work_blocks where task_id = (select v::uuid from h_state where k = 'task_acme')),
    'release: confirmed bookings are untouched');
end $$;

-- 10. Holds need a 15-minute step, a name, and an end after the start.
do $$
begin
  perform pg_temp.expect_fail(
    $q$select public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003', '2027-01-05 10:07:00+05:30', '2027-01-05 11:00:00+05:30', 'x')$q$,
    '%15-minute%', 'create: 15-minute steps');
  perform pg_temp.expect_fail(
    $q$select public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003', '2027-01-05 10:00:00+05:30', '2027-01-05 11:00:00+05:30', '   ')$q$,
    '%Name the hold%', 'create: name required');
  perform pg_temp.expect_fail(
    $q$select public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003', '2027-01-05 11:00:00+05:30', '2027-01-05 10:00:00+05:30', 'x')$q$,
    '%end time%', 'create: end after start');
end $$;

-- 11. Table constraints: a booking must have a task.
do $$
begin
  perform pg_temp.expect_fail(
    $q$insert into public.work_blocks (studio_id, task_id, person_id, starts_at, ends_at)
       values ('ee000000-0000-0000-0000-000000000001', null, 'ed000000-0000-0000-0000-000000000003', '2027-01-06 10:00+05:30', '2027-01-06 11:00+05:30')$q$,
    '%work_blocks_task_or_hold%', 'constraint: a booking needs a task');
end $$;

-- 12. Reminders: a hold on its own queues no morning schedule; once confirmed it does (positive control).
do $$
declare n bigint; v_hold uuid; v_task uuid;
begin
  v_hold := public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003',
    '2027-01-05 10:00:00+05:30', '2027-01-05 11:00:00+05:30', 'Quiet hold');
  insert into h_state values ('quiet_hold', v_hold::text);
  perform public.enqueue_due_reminders('2027-01-05 08:00:00+05:30');
  select count(*) into n from public.message_outbox
  where recipient_id = 'ed000000-0000-0000-0000-000000000003' and event = 'morning_schedule'
    and payload->>'date' = '2027-01-05';
  perform pg_temp.check(n = 0, format('reminders: a hold queues no morning schedule (got %s)', n));

  v_task := public.confirm_hold(v_hold, 'Quiet booking');
  perform public.enqueue_due_reminders('2027-01-05 08:00:00+05:30');
  select count(*) into n from public.message_outbox
  where recipient_id = 'ed000000-0000-0000-0000-000000000003' and event = 'morning_schedule'
    and payload->>'date' = '2027-01-05';
  perform pg_temp.check(n >= 1, format('reminders: a confirmed booking queues a morning schedule (got %s)', n));
end $$;

-- 13. Leave over a hold: the hold is listed as information, the approval is allowed, and a new hold over approved leave is refused.
do $$
declare v_unav uuid; v_hold uuid; n int;
begin
  insert into public.unavailability (studio_id, person_id, kind, starts_at, ends_at, approval, note)
  values ('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003', 'busy',
          '2027-01-07 15:30:00+05:30', '2027-01-07 16:30:00+05:30', 'pending', 'Dentist')
  returning id into v_unav;
  v_hold := public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003',
    '2027-01-07 16:00:00+05:30', '2027-01-07 17:00:00+05:30', 'Late hold');
  insert into h_state values ('late_hold', v_hold::text);
  select count(*) into n from public.leave_clashes(v_unav) where block_id = v_hold and task_title = 'Hold: Late hold';
  perform pg_temp.check(n = 1, format('leave clash: the hold is listed as information (got %s)', n));

  update public.unavailability set approval = 'approved' where id = v_unav;
  perform pg_temp.check((select approval from public.unavailability where id = v_unav) = 'approved',
    'leave: approval over a hold is allowed');

  perform pg_temp.expect_fail(
    $q$select public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003', '2027-01-07 15:45:00+05:30', '2027-01-07 16:15:00+05:30', 'Blocked')$q$,
    '%busy%', 'hold: refused over approved leave (shared "busy" wording)');
end $$;

-- ------------------------------------------------------------ member: visibility and permissions
-- RLS applies only to the authenticated role, so switch to it for these checks.
select set_config('request.jwt.claims', '{"sub":"ed000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n int; hid uuid;
begin
  hid := (select v::uuid from h_state where k = 'late_hold');

  -- 14. A member cannot read holds.
  select count(*) into n from public.work_blocks where is_hold;
  perform pg_temp.check(n = 0, format('rls: member cannot read holds (saw %s)', n));
  select count(*) into n from public.work_blocks where id = hid;
  perform pg_temp.check(n = 0, 'rls: member cannot read a hold by id');

  -- 15. A member cannot place, confirm or release a hold, even with the real id.
  perform pg_temp.expect_fail(
    $q$select public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003', '2027-01-08 10:00:00+05:30', '2027-01-08 11:00:00+05:30', 'Mine')$q$,
    '%Only admins%', 'rls: member cannot place a hold');
  perform pg_temp.expect_fail(
    format('select public.confirm_hold(%L::uuid, %L)', hid, 'x'),
    '%Only admins%', 'rls: member cannot confirm a hold');
  perform pg_temp.expect_fail(
    format('select public.release_hold(%L::uuid)', hid),
    '%Only admins%', 'rls: member cannot release a hold');

  -- 16. A member cannot insert a hold directly, and cannot change or delete one.
  perform pg_temp.expect_fail(
    $q$insert into public.work_blocks (studio_id, task_id, person_id, starts_at, ends_at, is_hold, hold_label)
       values ('ee000000-0000-0000-0000-000000000001', null, 'ed000000-0000-0000-0000-000000000003', '2027-01-08 10:00+05:30', '2027-01-08 11:00+05:30', true, 'Direct')$q$,
    '%violates%', 'rls: member cannot insert a hold directly');
  update public.work_blocks set hold_label = 'Changed' where id = hid;
  get diagnostics n = row_count;
  perform pg_temp.check(n = 0, format('rls: member cannot change a hold (changed %s)', n));
  delete from public.work_blocks where id = hid;
  get diagnostics n = row_count;
  perform pg_temp.check(n = 0, format('rls: member cannot delete a hold (deleted %s)', n));
end $$;

reset role;

-- The hold is still there after the member's attempts.
select set_config('request.jwt.claims', '{"sub":"ed000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
do $$
begin
  perform pg_temp.check(exists (select 1 from public.work_blocks where id = (select v::uuid from h_state where k = 'late_hold')
    and is_hold and hold_label = 'Late hold'), 'rls: the hold survives the member attempts');
end $$;

-- ------------------------------------------------------------ second admin places and confirms its own hold
select set_config('request.jwt.claims', '{"sub":"ed000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$
declare v_hold uuid; v_task uuid;
begin
  v_hold := public.create_hold('ee000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003',
    '2027-01-09 10:00:00+05:30', '2027-01-09 11:00:00+05:30', 'Admin two hold');
  v_task := public.confirm_hold(v_hold, 'Admin two booking');
  perform pg_temp.check(exists (select 1 from public.work_blocks where task_id = v_task and not is_hold),
    'a second admin can place and confirm a hold');
  -- The first admin's hold was already confirmed; a second confirm of it finds no hold.
  perform pg_temp.expect_fail(
    format('select public.confirm_hold(%L::uuid, %L)', (select v::uuid from h_state where k = 'quiet_hold'), 'Again'),
    '%Hold not found%', 'two admins, same hold: the second confirm is refused');
end $$;

-- Done: roll back so nothing is left behind.
rollback;
