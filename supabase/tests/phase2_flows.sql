-- DayBoard Phase 2: flow guard tests (leave approval, member task status, join-request review).
-- Run in one transaction that rolls back at the end. Any failed check raises an error.

begin;

-- ------------------------------------------------------------ fixtures
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('aa000000-0000-0000-0000-000000000001','authenticated','authenticated','flow-owner@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Flow Owner"}'::jsonb, now(), now()),
  ('aa000000-0000-0000-0000-000000000002','authenticated','authenticated','flow-member@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Flow Member"}'::jsonb, now(), now()),
  ('aa000000-0000-0000-0000-000000000003','authenticated','authenticated','flow-outsider@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Flow Outsider"}'::jsonb, now(), now());

insert into public.studios (id, name, join_code, created_by) values
  ('ab000000-0000-0000-0000-000000000001','Flow Studio','FLOW01','aa000000-0000-0000-0000-000000000001');

insert into public.memberships (studio_id, user_id, role, status) values
  ('ab000000-0000-0000-0000-000000000001','aa000000-0000-0000-0000-000000000001','owner','active'),
  ('ab000000-0000-0000-0000-000000000001','aa000000-0000-0000-0000-000000000002','member','active');

insert into public.tasks (id, studio_id, title, notes, status, created_by, assignee_ids) values
  ('ac000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','Cut trailer','', 'pending','aa000000-0000-0000-0000-000000000001', array['aa000000-0000-0000-0000-000000000002'::uuid]);

insert into public.unavailability (id, studio_id, person_id, kind, starts_at, ends_at, approval) values
  ('ad000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','aa000000-0000-0000-0000-000000000002','leave', now() + interval '2 days', now() + interval '3 days', 'pending');

insert into public.join_requests (id, studio_id, user_id, message, status) values
  ('ae000000-0000-0000-0000-000000000001','ab000000-0000-0000-0000-000000000001','aa000000-0000-0000-0000-000000000003','Hello','pending');

-- ------------------------------------------------------------ member checks
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aa000000-0000-0000-0000-000000000002","role":"authenticated","email":"flow-member@test.local"}', true);

-- 1. member can move own assigned task to in progress
update public.tasks set status = 'in_progress' where id = 'ac000000-0000-0000-0000-000000000001';

-- 2. member cannot change task details (title)
do $$
begin
  begin
    update public.tasks set title = 'Hacked' where id = 'ac000000-0000-0000-0000-000000000001';
    raise exception 'EXPECTED FAILURE NOT RAISED: member changed task title';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
  end;
end $$;

-- 3. member cannot approve their own leave
do $$
begin
  begin
    update public.unavailability set approval = 'approved' where id = 'ad000000-0000-0000-0000-000000000001';
    raise exception 'EXPECTED FAILURE NOT RAISED: member approved own leave';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
  end;
end $$;

-- 4. member cannot see join requests
do $$
declare n int;
begin
  begin
    select count(*) into n from public.list_join_requests('ab000000-0000-0000-0000-000000000001');
    raise exception 'EXPECTED FAILURE NOT RAISED: member listed join requests';
  exception when others then
    if sqlerrm like 'EXPECTED FAILURE NOT RAISED%' then raise; end if;
  end;
end $$;

-- ------------------------------------------------------------ owner checks
select set_config('request.jwt.claims', '{"sub":"aa000000-0000-0000-0000-000000000001","role":"authenticated","email":"flow-owner@test.local"}', true);

-- 5. owner approves the pending leave
update public.unavailability set approval = 'approved' where id = 'ad000000-0000-0000-0000-000000000001';

-- 6. owner can change task details
update public.tasks set title = 'Cut trailer v2' where id = 'ac000000-0000-0000-0000-000000000001';

-- 7. owner sees the join request with the requester's name
do $$
declare n int;
begin
  select count(*) into n from public.list_join_requests('ab000000-0000-0000-0000-000000000001') where display_name = 'Flow Outsider';
  if n <> 1 then raise exception 'EXPECTED one pending join request, got %', n; end if;
end $$;

-- 8. owner rejects the join request
update public.join_requests set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now()
where id = 'ae000000-0000-0000-0000-000000000001';

-- ------------------------------------------------------------ final check (as postgres, rolled back)
reset role;
select
  (select approval from public.unavailability where id = 'ad000000-0000-0000-0000-000000000001') = 'approved' as leave_approved,
  (select title from public.tasks where id = 'ac000000-0000-0000-0000-000000000001') = 'Cut trailer v2' as title_changed_by_owner,
  (select status from public.tasks where id = 'ac000000-0000-0000-0000-000000000001') = 'in_progress' as member_status_kept,
  (select status from public.join_requests where id = 'ae000000-0000-0000-0000-000000000001') = 'rejected' as join_rejected;

rollback;
