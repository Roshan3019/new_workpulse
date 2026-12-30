-- DayBoard Phase 4: daily work tests.
-- One transaction that rolls back. Every expected refusal is checked by message; an unexpected result raises.

begin;

-- ------------------------------------------------------------ fixtures
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('da000000-0000-0000-0000-000000000001','authenticated','authenticated','p4-owner@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Owner"}'::jsonb, now(), now()),
  ('da000000-0000-0000-0000-000000000002','authenticated','authenticated','p4-member@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Member"}'::jsonb, now(), now()),
  ('da000000-0000-0000-0000-000000000003','authenticated','authenticated','p4-other@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Other"}'::jsonb, now(), now());

insert into public.studios (id, name, join_code, created_by) values
  ('db000000-0000-0000-0000-000000000001','Daily Studio','DLYW01','da000000-0000-0000-0000-000000000001');

insert into public.memberships (studio_id, user_id, role, status) values
  ('db000000-0000-0000-0000-000000000001','da000000-0000-0000-0000-000000000001','owner','active'),
  ('db000000-0000-0000-0000-000000000001','da000000-0000-0000-0000-000000000002','member','active'),
  ('db000000-0000-0000-0000-000000000001','da000000-0000-0000-0000-000000000003','member','active');

insert into public.tasks (id, studio_id, title, notes, status, needs_review, created_by, assignee_ids) values
  ('dc000000-0000-0000-0000-000000000001','db000000-0000-0000-0000-000000000001','Review me','', 'in_progress', true,  'da000000-0000-0000-0000-000000000001', '{}'),
  ('dc000000-0000-0000-0000-000000000002','db000000-0000-0000-0000-000000000001','No review','', 'in_progress', false, 'da000000-0000-0000-0000-000000000001', '{}'),
  ('dc000000-0000-0000-0000-000000000003','db000000-0000-0000-0000-000000000001','Assign me','', 'pending', false, 'da000000-0000-0000-0000-000000000001', '{}');

-- Assignment goes through the schedule RPC, as it does in the app.
select set_config('request.jwt.claims', '{"sub":"da000000-0000-0000-0000-000000000001","role":"authenticated","email":"p4-owner@test.local"}', true);
update public.tasks set assignee_ids = array['da000000-0000-0000-0000-000000000002']::uuid[]
  where id in ('dc000000-0000-0000-0000-000000000001','dc000000-0000-0000-0000-000000000002');

-- ------------------------------------------------------------ 1. assignment notifies the new assignee
do $$
declare n int;
begin
  select count(*) into n from public.notifications
  where recipient_id = 'da000000-0000-0000-0000-000000000002' and kind = 'assigned' and task_id = 'dc000000-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'expected 1 assigned notification for the member, got %', n; end if;
end $$;

-- ------------------------------------------------------------ 2. member review flow
-- Member starts pending work: allowed by the trigger only as pending -> in_progress.
select set_config('request.jwt.claims', '{"sub":"da000000-0000-0000-0000-000000000002","role":"authenticated","email":"p4-member@test.local"}', true);

update public.tasks set status = 'in_review' where id = 'dc000000-0000-0000-0000-000000000001';
do $$
declare st text;
begin
  select status into st from public.tasks where id = 'dc000000-0000-0000-0000-000000000001';
  if st <> 'in_review' then raise exception 'member should send a review-needed task for review, got %', st; end if;
end $$;

-- Member cannot skip review on a task that needs one.
select set_config('request.jwt.claims', '{"sub":"da000000-0000-0000-0000-000000000002","role":"authenticated","email":"p4-member@test.local"}', true);
do $$
begin
  begin
    update public.tasks set status = 'done' where id = 'dc000000-0000-0000-0000-000000000001';
  exception when others then
    if sqlerrm not like '%An admin moves it from here%' then raise; end if;
    return;
  end;
  raise exception 'member should not finish a task that needs review';
end $$;

-- Member finishes a task that needs no review.
update public.tasks set status = 'done' where id = 'dc000000-0000-0000-0000-000000000002';
do $$
declare st text;
begin
  select status into st from public.tasks where id = 'dc000000-0000-0000-0000-000000000002';
  if st <> 'done' then raise exception 'member should finish a no-review task, got %', st; end if;
end $$;

-- Member cannot move a task they are not assigned to (refused, or hidden by RLS so nothing changes).
select set_config('request.jwt.claims', '{"sub":"da000000-0000-0000-0000-000000000002","role":"authenticated","email":"p4-member@test.local"}', true);
do $$
declare st text;
begin
  begin
    update public.tasks set status = 'done' where id = 'dc000000-0000-0000-0000-000000000003';
  exception when others then
    null;
  end;
  select status into st from public.tasks where id = 'dc000000-0000-0000-0000-000000000003';
  if st <> 'pending' then raise exception 'member changed an unassigned task to %', st; end if;
end $$;

-- ------------------------------------------------------------ 3. admin approves; "done" notifies the assignee
select set_config('request.jwt.claims', '{"sub":"da000000-0000-0000-0000-000000000001","role":"authenticated","email":"p4-owner@test.local"}', true);
update public.tasks set status = 'done' where id = 'dc000000-0000-0000-0000-000000000001';
do $$
declare n int;
begin
  select count(*) into n from public.notifications
  where recipient_id = 'da000000-0000-0000-0000-000000000002' and kind = 'done' and task_id = 'dc000000-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'expected 1 done notification for the member, got %', n; end if;
  -- The owner is an admin, so the review request reached them; their own done move does not.
  select count(*) into n from public.notifications
  where recipient_id = 'da000000-0000-0000-0000-000000000001' and kind = 'review_requested' and task_id = 'dc000000-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'admin should be told the task is ready for review, got %', n; end if;
  select count(*) into n from public.notifications
  where recipient_id = 'da000000-0000-0000-0000-000000000001' and kind = 'done' and task_id = 'dc000000-0000-0000-0000-000000000001';
  if n <> 0 then raise exception 'actor should not be notified of their own move, got %', n; end if;
end $$;

-- ------------------------------------------------------------ 4. comments notify the team except the author
select set_config('request.jwt.claims', '{"sub":"da000000-0000-0000-0000-000000000001","role":"authenticated","email":"p4-owner@test.local"}', true);
insert into public.task_comments (studio_id, task_id, author_id, body)
values ('db000000-0000-0000-0000-000000000001','dc000000-0000-0000-0000-000000000002','da000000-0000-0000-0000-000000000001','Looks good');
do $$
declare n int;
begin
  select count(*) into n from public.notifications
  where recipient_id = 'da000000-0000-0000-0000-000000000002' and kind = 'comment';
  if n < 1 then raise exception 'member should be notified of a comment on their task'; end if;
  select count(*) into n from public.notifications
  where recipient_id = 'da000000-0000-0000-0000-000000000001' and kind = 'comment';
  if n <> 0 then raise exception 'comment author should not be notified, got %', n; end if;
end $$;

-- ------------------------------------------------------------ 5. leave clash: listed, then refused on approval
-- Member is booked 10:00-12:00 IST on 2027-01-04 for "Assign me".
select set_config('request.jwt.claims', '{"sub":"da000000-0000-0000-0000-000000000001","role":"authenticated","email":"p4-owner@test.local"}', true);
select public.set_task_schedule(
  'dc000000-0000-0000-0000-000000000003',
  array['da000000-0000-0000-0000-000000000002']::uuid[],
  '2027-01-04 10:00:00+05:30', '2027-01-04 12:00:00+05:30');

-- Leave filed by the member for 11:00-13:00 the same day.
insert into public.unavailability (id, studio_id, person_id, kind, starts_at, ends_at, approval, note)
values ('dd000000-0000-0000-0000-000000000001','db000000-0000-0000-0000-000000000001','da000000-0000-0000-0000-000000000002','leave','2027-01-04 11:00:00+05:30','2027-01-04 13:00:00+05:30','pending','Dentist');

do $$
declare n int;
begin
  select count(*) into n from public.notifications
  where recipient_id = 'da000000-0000-0000-0000-000000000001' and kind = 'leave_filed' and unavailability_id = 'dd000000-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'expected 1 leave_filed notification for the admin, got %', n; end if;
  select count(*) into n from public.leave_clashes('dd000000-0000-0000-0000-000000000001');
  if n <> 1 then raise exception 'expected 1 clash for the leave, got %', n; end if;
end $$;

do $$
begin
  begin
    update public.unavailability set approval = 'approved' where id = 'dd000000-0000-0000-0000-000000000001';
  exception when others then
    if sqlerrm not like '%Move the work first%' then raise; end if;
    return;
  end;
  raise exception 'approval over scheduled work should be refused';
end $$;

-- Admin reschedules the work away, then the leave clears and approval goes through.
select public.set_task_schedule(
  'dc000000-0000-0000-0000-000000000003',
  array['da000000-0000-0000-0000-000000000002']::uuid[],
  '2027-01-04 14:00:00+05:30', '2027-01-04 15:00:00+05:30');
do $$
declare n int;
begin
  select count(*) into n from public.leave_clashes('dd000000-0000-0000-0000-000000000001');
  if n <> 0 then raise exception 'rescheduled work should clear the clash, got %', n; end if;
end $$;
update public.unavailability set approval = 'approved' where id = 'dd000000-0000-0000-0000-000000000001';
do $$
declare n int;
begin
  select count(*) into n from public.notifications
  where recipient_id = 'da000000-0000-0000-0000-000000000002' and kind = 'leave_decided' and unavailability_id = 'dd000000-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'expected 1 leave_decided notification for the member, got %', n; end if;
end $$;

-- A member cannot list clashes for a leave request.
select set_config('request.jwt.claims', '{"sub":"da000000-0000-0000-0000-000000000002","role":"authenticated","email":"p4-member@test.local"}', true);
do $$
begin
  begin
    perform * from public.leave_clashes('dd000000-0000-0000-0000-000000000001');
  exception when others then
    if sqlerrm not like '%Only admins%' then raise; end if;
    return;
  end;
  raise exception 'members should not list leave clashes';
end $$;

-- ------------------------------------------------------------ 6. notifications: members mark read only
-- The member sees only their own notifications.
do $$
declare n int;
begin
  select count(*) into n from public.notifications;
  if n = 0 then raise exception 'member should see their own notifications'; end if;
end $$;

-- Only read_at can change.
do $$
begin
  begin
    update public.notifications set title = 'changed'
    where recipient_id = 'da000000-0000-0000-0000-000000000002';
  exception when others then
    if sqlerrm not like '%only the read time%' then raise; end if;
    return;
  end;
  raise exception 'a notification title should not be editable';
end $$;

rollback;
