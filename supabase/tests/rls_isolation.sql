-- DayBoard Phase 2: RLS isolation tests.
-- Run in the Supabase SQL editor (or via the Management API) against a dev
-- project. Everything happens in one transaction that rolls back at the end.
-- Proves: studios cannot read/change each other's data; members cannot see
-- other members' tasks; invite/join flows and escalation guards work.

begin;

-- ------------------------------------------------------------ fixtures
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('11111111-1111-1111-1111-111111111111','authenticated','authenticated','owner1@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Owner One"}'::jsonb, now(), now()),
  ('22222222-2222-2222-2222-222222222222','authenticated','authenticated','member1@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Member One"}'::jsonb, now(), now()),
  ('33333333-3333-3333-3333-333333333333','authenticated','authenticated','member2@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Member Two"}'::jsonb, now(), now()),
  ('44444444-4444-4444-4444-444444444444','authenticated','authenticated','owner2@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Owner Two"}'::jsonb, now(), now()),
  ('55555555-5555-5555-5555-555555555555','authenticated','authenticated','outsider@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Out Sider"}'::jsonb, now(), now()),
  ('66666666-6666-6666-6666-666666666666','authenticated','authenticated','invitee@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"In Vite"}'::jsonb, now(), now()),
  ('77777777-7777-7777-7777-777777777777','authenticated','authenticated','joiner@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Join Er"}'::jsonb, now(), now());

insert into public.studios (id, name, join_code, created_by) values
  ('a1111111-1111-1111-1111-111111111111','Studio One','TEST01','11111111-1111-1111-1111-111111111111'),
  ('a2222222-2222-2222-2222-222222222222','Studio Two','TEST02','44444444-4444-4444-4444-444444444444');

insert into public.memberships (studio_id, user_id, role, status) values
  ('a1111111-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','owner','active'),
  ('a1111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','member','active'),
  ('a1111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333','member','active'),
  ('a2222222-2222-2222-2222-222222222222','44444444-4444-4444-4444-444444444444','owner','active');

insert into public.teams (id, studio_id, name) values
  ('b1111111-1111-1111-1111-111111111111','a1111111-1111-1111-1111-111111111111','Edit'),
  ('b2222222-2222-2222-2222-222222222222','a2222222-2222-2222-2222-222222222222','Other');

insert into public.clients (id, studio_id, name, color) values
  ('c1111111-1111-1111-1111-111111111111','a1111111-1111-1111-1111-111111111111','Client One','#2F5BEA'),
  ('c2222222-2222-2222-2222-222222222222','a2222222-2222-2222-2222-222222222222','Client Two','#0F7047');

insert into public.membership_teams (membership_id, team_id, studio_id)
select m.id, 'b1111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111'
from public.memberships m
where m.user_id = '22222222-2222-2222-2222-222222222222' and m.studio_id = 'a1111111-1111-1111-1111-111111111111';

insert into public.tasks (id, studio_id, title, assignee_ids, created_by) values
  ('d1111111-1111-1111-1111-111111111111','a1111111-1111-1111-1111-111111111111','Task A', array['22222222-2222-2222-2222-222222222222']::uuid[], '11111111-1111-1111-1111-111111111111'),
  ('d2222222-2222-2222-2222-222222222222','a1111111-1111-1111-1111-111111111111','Task B', array['33333333-3333-3333-3333-333333333333']::uuid[], '11111111-1111-1111-1111-111111111111'),
  ('d3333333-3333-3333-3333-333333333333','a2222222-2222-2222-2222-222222222222','Task C', array['44444444-4444-4444-4444-444444444444']::uuid[], '44444444-4444-4444-4444-444444444444');

insert into public.work_blocks (id, studio_id, task_id, person_id, starts_at, ends_at) values
  ('91111111-1111-1111-1111-111111111111','a1111111-1111-1111-1111-111111111111','d1111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222', now(), now() + interval '2 hours'),
  ('92222222-2222-2222-2222-222222222222','a1111111-1111-1111-1111-111111111111','d2222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333', now(), now() + interval '2 hours');

insert into public.task_comments (id, studio_id, task_id, author_id, body) values
  ('81111111-1111-1111-1111-111111111111','a1111111-1111-1111-1111-111111111111','d1111111-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','comment on A'),
  ('82222222-2222-2222-2222-222222222222','a1111111-1111-1111-1111-111111111111','d2222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','comment on B');

insert into public.invites (id, studio_id, email, role, team_ids, invited_by) values
  ('e1111111-1111-1111-1111-111111111111','a1111111-1111-1111-1111-111111111111','invitee@test.local','member', array['b1111111-1111-1111-1111-111111111111']::uuid[], '11111111-1111-1111-1111-111111111111');

insert into public.join_requests (id, studio_id, user_id, status) values
  ('f1111111-1111-1111-1111-111111111111','a1111111-1111-1111-1111-111111111111','77777777-7777-7777-7777-777777777777','pending');

-- ------------------------------------------------------------ as owner1 (studio 1 owner)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","email":"owner1@test.local"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.studios; if n <> 1 then raise exception 'FAIL owner1 studios=% exp 1', n; end if;
  select count(*) into n from public.tasks; if n <> 2 then raise exception 'FAIL owner1 tasks=% exp 2 (studio1 only)', n; end if;
  select count(*) into n from public.profiles where id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333'); if n <> 3 then raise exception 'FAIL owner1 co-member profiles=% exp 3', n; end if;
  select count(*) into n from public.profiles where id = '44444444-4444-4444-4444-444444444444'; if n <> 0 then raise exception 'FAIL owner1 can see studio2 owner profile'; end if;
  raise notice 'owner1 read isolation ok';
end $$;

-- ------------------------------------------------------------ as member1 (studio 1 member)
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","email":"member1@test.local"}', true);
do $$
declare n int; rc int; ok boolean;
begin
  select count(*) into n from public.studios; if n <> 1 then raise exception 'FAIL member1 studios=% exp 1', n; end if;
  select count(*) into n from public.tasks; if n <> 1 then raise exception 'FAIL member1 tasks=% exp 1 (only assigned Task A)', n; end if;
  select count(*) into n from public.work_blocks; if n <> 1 then raise exception 'FAIL member1 work_blocks=% exp 1', n; end if;
  select count(*) into n from public.task_comments; if n <> 1 then raise exception 'FAIL member1 comments=% exp 1 (only on Task A)', n; end if;
  select count(*) into n from public.teams; if n <> 1 then raise exception 'FAIL member1 teams=% exp 1', n; end if;
  select count(*) into n from public.profiles; if n <> 3 then raise exception 'FAIL member1 profiles=% exp 3 co-members', n; end if;

  -- cannot modify another member's task
  update public.tasks set title = 'Hacked' where id = 'd2222222-2222-2222-2222-222222222222';
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL member1 updated Task B rows=%', rc; end if;

  -- cannot promote self to admin (admin-only membership update policy)
  update public.memberships set role = 'admin' where studio_id = 'a1111111-1111-1111-1111-111111111111' and user_id = auth.uid();
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL member1 self-promoted rows=%', rc; end if;

  -- cannot change own profile email (invite matching trusts it)
  ok := false;
  begin
    update public.profiles set email = 'invitee@test.local' where id = auth.uid();
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL member1 changed profile email'; end if;

  -- cannot create a team (admin-only)
  begin
    insert into public.teams (studio_id, name) values ('a1111111-1111-1111-1111-111111111111', 'Hacked Team');
    raise exception 'FAIL member1 inserted a team';
  exception when insufficient_privilege then null;
  end;

  -- cannot insert a task into another studio
  begin
    insert into public.tasks (studio_id, title, created_by) values ('a2222222-2222-2222-2222-222222222222', 'Cross Studio', auth.uid());
    raise exception 'FAIL member1 inserted task into studio 2';
  exception when insufficient_privilege then null;
  end;

  -- cannot comment on a task assigned to someone else
  begin
    insert into public.task_comments (studio_id, task_id, author_id, body) values ('a1111111-1111-1111-1111-111111111111','d2222222-2222-2222-2222-222222222222', auth.uid(), 'sneaky');
    raise exception 'FAIL member1 commented on Task B';
  exception when insufficient_privilege then null;
  end;

  -- cannot file pre-approved leave (members file as pending only)
  begin
    insert into public.unavailability (studio_id, person_id, kind, starts_at, ends_at, approval) values ('a1111111-1111-1111-1111-111111111111', auth.uid(), 'leave', now() + interval '1 day', now() + interval '2 days', 'approved');
    raise exception 'FAIL member1 inserted approved leave';
  exception when insufficient_privilege then null;
  end;

  -- cannot file leave for someone else
  begin
    insert into public.unavailability (studio_id, person_id, kind, starts_at, ends_at, approval) values ('a1111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'leave', now() + interval '1 day', now() + interval '2 days', 'pending');
    raise exception 'FAIL member1 filed leave for member2';
  exception when insufficient_privilege then null;
  end;

  -- cannot accept an invite sent to a different email
  ok := false;
  begin
    perform public.accept_invite('e1111111-1111-1111-1111-111111111111');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL member1 accepted someone elses invite'; end if;

  -- cannot approve join requests (admin-only RPC)
  ok := false;
  begin
    perform public.approve_join_request('f1111111-1111-1111-1111-111111111111', 'member', '{}');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL member1 approved a join request'; end if;

  -- allowed: comment on own task, file pending leave, edit own hours via RPC
  insert into public.task_comments (studio_id, task_id, author_id, body) values ('a1111111-1111-1111-1111-111111111111','d1111111-1111-1111-1111-111111111111', auth.uid(), 'my comment');
  insert into public.unavailability (studio_id, person_id, kind, starts_at, ends_at, approval) values ('a1111111-1111-1111-1111-111111111111', auth.uid(), 'leave', now() + interval '1 day', now() + interval '2 days', 'pending');
  perform public.update_my_membership_hours('a1111111-1111-1111-1111-111111111111', array[1,2,3,4,5], '10:00', '18:00');

  -- invalid hours rejected by the RPC
  ok := false;
  begin
    perform public.update_my_membership_hours('a1111111-1111-1111-1111-111111111111', null, '18:00', '10:00');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL invalid working hours accepted'; end if;

  raise notice 'member1 isolation + allowed writes ok';
end $$;

-- ------------------------------------------------------------ as member2
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","email":"member2@test.local"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.tasks; if n <> 1 then raise exception 'FAIL member2 tasks=% exp 1 (only Task B)', n; end if;
  select count(*) into n from public.task_comments where task_id = 'd1111111-1111-1111-1111-111111111111'; if n <> 0 then raise exception 'FAIL member2 sees Task A comments'; end if;
  raise notice 'member2 isolation ok';
end $$;

-- ------------------------------------------------------------ as outsider (no studio)
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated","email":"outsider@test.local"}', true);
do $$
declare n int; ok boolean; res jsonb;
begin
  select count(*) into n from public.studios; if n <> 0 then raise exception 'FAIL outsider studios=% exp 0', n; end if;
  select count(*) into n from public.tasks; if n <> 0 then raise exception 'FAIL outsider tasks=% exp 0', n; end if;
  select count(*) into n from public.profiles; if n <> 1 then raise exception 'FAIL outsider profiles=% exp 1 (self only)', n; end if;

  res := public.join_studio_by_code('test01', 'please add me');
  if res ->> 'status' <> 'pending' then raise exception 'FAIL join_by_code status=%', res ->> 'status'; end if;
  res := public.join_studio_by_code('TEST01', 'again');
  select count(*) into n from public.join_requests where user_id = auth.uid() and status = 'pending';
  if n <> 1 then raise exception 'FAIL join_by_code duplicated request n=%', n; end if;

  ok := false;
  begin
    perform public.join_studio_by_code('NOPE99');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL join_by_code accepted a bad code'; end if;

  raise notice 'outsider + join-by-code ok';
end $$;

-- ------------------------------------------------------------ as invitee (accept invite)
select set_config('request.jwt.claims', '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated","email":"invitee@test.local"}', true);
do $$
declare n int; sid uuid;
begin
  sid := public.accept_invite('e1111111-1111-1111-1111-111111111111');
  if sid <> 'a1111111-1111-1111-1111-111111111111' then raise exception 'FAIL accept_invite studio=%', sid; end if;
  select count(*) into n from public.memberships where user_id = auth.uid() and status = 'active';
  if n <> 1 then raise exception 'FAIL invitee memberships=% exp 1', n; end if;
  select count(*) into n from public.membership_teams mt join public.memberships m on m.id = mt.membership_id
    where m.user_id = auth.uid() and mt.team_id = 'b1111111-1111-1111-1111-111111111111';
  if n <> 1 then raise exception 'FAIL invitee team assignment=% exp 1', n; end if;
  raise notice 'invitee accept ok';
end $$;

-- ------------------------------------------------------------ as owner1 (approve join requests)
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","email":"owner1@test.local"}', true);
do $$
declare n int; req uuid;
begin
  perform public.approve_join_request('f1111111-1111-1111-1111-111111111111', 'member', array['b1111111-1111-1111-1111-111111111111']::uuid[]);
  select id into req from public.join_requests where user_id = '55555555-5555-5555-5555-555555555555' and status = 'pending';
  if req is null then raise exception 'FAIL outsider request not found'; end if;
  perform public.approve_join_request(req, 'member', '{}');
  select count(*) into n from public.memberships where studio_id = 'a1111111-1111-1111-1111-111111111111' and status = 'active';
  if n <> 6 then raise exception 'FAIL studio1 active memberships=% exp 6', n; end if;
  raise notice 'join approvals ok';
end $$;

-- ------------------------------------------------------------ as owner2 (cross-studio attacks)
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated","email":"owner2@test.local"}', true);
do $$
declare n int; rc int;
begin
  select count(*) into n from public.tasks where studio_id = 'a1111111-1111-1111-1111-111111111111'; if n <> 0 then raise exception 'FAIL owner2 sees studio1 tasks'; end if;
  select count(*) into n from public.clients where studio_id = 'a1111111-1111-1111-1111-111111111111'; if n <> 0 then raise exception 'FAIL owner2 sees studio1 clients'; end if;
  select count(*) into n from public.profiles where id = '11111111-1111-1111-1111-111111111111'; if n <> 0 then raise exception 'FAIL owner2 sees studio1 owner profile'; end if;

  update public.tasks set title = 'Hacked' where id = 'd1111111-1111-1111-1111-111111111111';
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL owner2 updated studio1 task rows=%', rc; end if;

  begin
    insert into public.memberships (studio_id, user_id, role, status) values ('a1111111-1111-1111-1111-111111111111','55555555-5555-5555-5555-555555555555','member','active');
    raise exception 'FAIL owner2 inserted membership into studio 1';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.studios (name, join_code, created_by) values ('Evil Studio', 'EVIL01', '11111111-1111-1111-1111-111111111111');
    raise exception 'FAIL owner2 created studio as someone else';
  exception when insufficient_privilege then null;
  end;

  raise notice 'owner2 cross-studio isolation ok';
end $$;

-- ------------------------------------------------------------ final state (superuser view)
reset role;
do $$
declare n int; v text;
begin
  select title into v from public.tasks where id = 'd2222222-2222-2222-2222-222222222222';
  if v <> 'Task B' then raise exception 'FAIL Task B title changed to %', v; end if;
  select role into v from public.memberships where user_id = '22222222-2222-2222-2222-222222222222' and studio_id = 'a1111111-1111-1111-1111-111111111111';
  if v <> 'member' then raise exception 'FAIL member1 role changed to %', v; end if;
  select email into v from public.profiles where id = '22222222-2222-2222-2222-222222222222';
  if v <> 'member1@test.local' then raise exception 'FAIL member1 email changed to %', v; end if;
  select count(*) into n from public.task_comments; if n <> 3 then raise exception 'FAIL comments=% exp 3', n; end if;
  raise notice 'ALL RLS ISOLATION TESTS PASSED';
end $$;

rollback;
