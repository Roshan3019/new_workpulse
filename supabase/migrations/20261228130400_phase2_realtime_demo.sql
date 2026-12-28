-- DayBoard Phase 2 (part 5): realtime change streams, demo workspace seed,
-- and the demo teammate accounts the seed attaches to a studio.
-- Demo teammates cannot sign in (their password hash is empty); they exist
-- so the demo studio shows a realistic team.

-- ------------------------------------------------------------ realtime
-- Subscribers still go through RLS, so they only receive rows they can read.
-- REPLICA IDENTITY FULL lets DELETE events carry studio_id for the filter.
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array[
    'memberships', 'teams', 'clients', 'holidays', 'tasks', 'work_blocks',
    'unavailability', 'task_comments', 'task_links', 'task_activity'
  ] loop
    execute format('alter table public.%I replica identity full', t);
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ------------------------------------------------------- demo teammates
insert into auth.users (id, email, instance_id, aud, role, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('d0000000-0000-0000-0000-000000000001', 'aisha@demo.dayboard.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', now(), '{"display_name":"Aisha Khan"}', now(), now()),
  ('d0000000-0000-0000-0000-000000000002', 'dev@demo.dayboard.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', now(), '{"display_name":"Dev Patel"}', now(), now()),
  ('d0000000-0000-0000-0000-000000000003', 'sara@demo.dayboard.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', now(), '{"display_name":"Sara Fernandes"}', now(), now()),
  ('d0000000-0000-0000-0000-000000000004', 'arjun@demo.dayboard.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', now(), '{"display_name":"Arjun Nair"}', now(), now()),
  ('d0000000-0000-0000-0000-000000000005', 'mira@demo.dayboard.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', now(), '{"display_name":"Mira Shah"}', now(), now()),
  ('d0000000-0000-0000-0000-000000000006', 'vikram@demo.dayboard.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', now(), '{"display_name":"Vikram Rao"}', now(), now()),
  ('d0000000-0000-0000-0000-000000000007', 'neha@demo.dayboard.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '', now(), '{"display_name":"Neha Iyer"}', now(), now())
on conflict (id) do nothing;

update public.profiles set color = case id
  when 'd0000000-0000-0000-0000-000000000001' then '#7C3AED'
  when 'd0000000-0000-0000-0000-000000000002' then '#0F7047'
  when 'd0000000-0000-0000-0000-000000000003' then '#C2410C'
  when 'd0000000-0000-0000-0000-000000000004' then '#B7791F'
  when 'd0000000-0000-0000-0000-000000000005' then '#DB2777'
  when 'd0000000-0000-0000-0000-000000000006' then '#0E7490'
  when 'd0000000-0000-0000-0000-000000000007' then '#4D7C0F'
end
where id::text like 'd0000000-0000-0000-0000-00000000000%';

-- ------------------------------------------- demo time helper (IST wall time)
-- Returns a timestamptz for `p_time` on the IST day `p_offset` days from today.
create or replace function public._demo_ts(p_offset int, p_time time)
returns timestamptz
language sql
stable
set search_path = public
as $$
  select ((((now() at time zone 'Asia/Kolkata')::date + p_offset) + p_time) at time zone 'Asia/Kolkata');
$$;

-- ------------------------------------------------ create the demo studio
-- Called by a signed-in user who has no studio yet. The caller becomes the owner.
create or replace function public.create_demo_studio()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  sid uuid := gen_random_uuid();
  aisha uuid := 'd0000000-0000-0000-0000-000000000001';
  dev uuid := 'd0000000-0000-0000-0000-000000000002';
  sara uuid := 'd0000000-0000-0000-0000-000000000003';
  arjun uuid := 'd0000000-0000-0000-0000-000000000004';
  mira uuid := 'd0000000-0000-0000-0000-000000000005';
  vikram uuid := 'd0000000-0000-0000-0000-000000000006';
  neha uuid := 'd0000000-0000-0000-0000-000000000007';
  t_edit uuid := gen_random_uuid();
  t_design uuid := gen_random_uuid();
  t_motion uuid := gen_random_uuid();
  c_aurelia uuid := gen_random_uuid();
  c_kite uuid := gen_random_uuid();
  c_lumen uuid := gen_random_uuid();
  c_monsoon uuid := gen_random_uuid();
  c_northwind uuid := gen_random_uuid();
  k1 uuid := gen_random_uuid(); k2 uuid := gen_random_uuid(); k3 uuid := gen_random_uuid();
  k4 uuid := gen_random_uuid(); k5 uuid := gen_random_uuid(); k6 uuid := gen_random_uuid();
  k7 uuid := gen_random_uuid(); k8 uuid := gen_random_uuid(); k9 uuid := gen_random_uuid();
  k10 uuid := gen_random_uuid();
begin
  if uid is null then
    raise exception 'Sign in before creating a demo studio.' using errcode = '42501';
  end if;
  if exists (select 1 from public.memberships where user_id = uid and status = 'active') then
    raise exception 'You already belong to a studio.' using errcode = '42501';
  end if;

  insert into public.studios (id, name, created_by, join_code, working_days, work_start, work_end)
  values (sid, 'Cinegem Studio (demo)', uid, 'DEMO' || upper(substr(replace(sid::text, '-', ''), 1, 6)),
          '{1,2,3,4,5,6}', '10:00', '19:00');

  insert into public.memberships (studio_id, user_id, role, status, working_days, work_start, work_end) values
    (sid, uid, 'owner', 'active', null, null, null),
    (sid, aisha, 'admin', 'active', null, null, null),
    (sid, dev, 'member', 'active', null, null, null),
    (sid, sara, 'member', 'active', '{1,2,3,4,5}', '11:00', '20:00'),
    (sid, arjun, 'member', 'active', '{1,2,3,4,5,6}', '09:00', '18:00'),
    (sid, mira, 'member', 'active', '{1,2,3,4,5}', '10:00', '18:00'),
    (sid, vikram, 'member', 'active', '{1,2,3,4,5,6}', '12:00', '21:00'),
    (sid, neha, 'member', 'inactive', '{1,2,3,4,5}', '10:00', '18:00');

  insert into public.teams (id, studio_id, name) values
    (t_edit, sid, 'Edit'), (t_design, sid, 'Design'), (t_motion, sid, 'Motion');

  insert into public.membership_teams (membership_id, team_id, studio_id)
  select m.id, t.id, sid
  from public.memberships m
  join public.teams t on t.studio_id = sid
  where m.studio_id = sid and (
    (m.user_id in (uid, aisha, dev, neha) and t.id = t_edit) or
    (m.user_id in (sara, mira) and t.id = t_design) or
    (m.user_id in (arjun, vikram) and t.id = t_motion)
  );

  insert into public.clients (id, studio_id, name, color) values
    (c_aurelia, sid, 'Aurelia Jewels', '#B7791F'),
    (c_kite, sid, 'Kite Foods', '#2F5BEA'),
    (c_lumen, sid, 'Lumen Realty', '#0F7047'),
    (c_monsoon, sid, 'Monsoon Films', '#7C3AED'),
    (c_northwind, sid, 'Northwind Travel', '#C2410C');

  insert into public.holidays (studio_id, date, name) values
    (sid, (now() at time zone 'Asia/Kolkata')::date + 9, 'Christmas'),
    (sid, (now() at time zone 'Asia/Kolkata')::date + 15, 'New Year''s Day'),
    (sid, (now() at time zone 'Asia/Kolkata')::date + 2, 'Studio Founder''s Day');

  insert into public.tasks (id, studio_id, title, client_id, notes, status, priority, needs_review, due_at, assignee_ids, team_id, created_by) values
    (k1, sid, 'Aurelia launch teaser edit', c_aurelia, 'Trim to 30s. Client wants the pendant shot first.', 'in_progress', 'urgent', true, public._demo_ts(0, '18:00'), array[aisha, dev], t_edit, uid),
    (k2, sid, 'Kite Foods hero banner', c_kite, 'Two variants: 1200x628 and 1080x1080.', 'in_progress', 'normal', false, public._demo_ts(0, '17:00'), array[sara], t_design, uid),
    (k3, sid, 'Lumen Realty walkthrough motion', c_lumen, '2-minute walkthrough. Music to be added after client picks a track.', 'pending', 'normal', true, public._demo_ts(2, '18:00'), array[arjun, vikram], t_motion, aisha),
    (k4, sid, 'Monsoon Films poster concepts', c_monsoon, 'Three directions. Present on Friday.', 'in_review', 'normal', true, public._demo_ts(1, '12:00'), array[mira], t_design, uid),
    (k5, sid, 'Northwind Travel reels batch', c_northwind, 'Six reels from the shoot.', 'pending', 'normal', false, null, array[dev], t_edit, uid),
    (k6, sid, 'Aurelia Diwali campaign retouch', c_aurelia, 'Retouch 12 stills. Keep skin natural.', 'done', 'normal', false, public._demo_ts(-1, '18:00'), array[mira], t_design, aisha),
    (k7, sid, 'Kite Foods packaging mockups', c_kite, '', 'done', 'normal', false, public._demo_ts(-2, '18:00'), array[sara], t_design, uid),
    (k8, sid, 'Studio showreel 2026', null, 'Pick 6 best pieces. 90s max.', 'pending', 'normal', false, public._demo_ts(6, '18:00'), array[uid], null, uid),
    (k9, sid, 'Lumen site plan illustration', c_lumen, 'Match the brand teal.', 'in_progress', 'normal', false, public._demo_ts(3, '18:00'), array[mira], t_design, aisha),
    (k10, sid, 'Monsoon short film color grade', c_monsoon, '', 'pending', 'urgent', false, public._demo_ts(1, '18:00'), array[dev, vikram], t_edit, uid);

  insert into public.work_blocks (studio_id, task_id, person_id, starts_at, ends_at) values
    (sid, k1, aisha, public._demo_ts(0, '10:00'), public._demo_ts(0, '12:30')),
    (sid, k1, dev, public._demo_ts(0, '13:00'), public._demo_ts(0, '16:00')),
    (sid, k2, sara, public._demo_ts(0, '11:00'), public._demo_ts(0, '14:00')),
    (sid, k9, mira, public._demo_ts(0, '10:00'), public._demo_ts(0, '13:00')),
    (sid, k3, arjun, public._demo_ts(1, '09:00'), public._demo_ts(1, '13:00')),
    (sid, k3, vikram, public._demo_ts(1, '12:00'), public._demo_ts(1, '17:00')),
    (sid, k4, mira, public._demo_ts(1, '14:00'), public._demo_ts(1, '17:00')),
    (sid, k10, vikram, public._demo_ts(1, '18:00'), public._demo_ts(1, '21:00')),
    (sid, k9, mira, public._demo_ts(2, '10:00'), public._demo_ts(2, '15:00')),
    (sid, k5, dev, public._demo_ts(2, '10:00'), public._demo_ts(2, '12:00')),
    (sid, k8, uid, public._demo_ts(3, '11:00'), public._demo_ts(3, '14:00')),
    (sid, k6, mira, public._demo_ts(-1, '11:00'), public._demo_ts(-1, '16:00'));

  insert into public.unavailability (studio_id, person_id, kind, starts_at, ends_at, approval, note) values
    (sid, sara, 'leave', public._demo_ts(1, '00:00'), public._demo_ts(1, '23:59'), 'approved', 'Personal day'),
    (sid, vikram, 'busy', public._demo_ts(0, '12:00'), public._demo_ts(0, '14:00'), 'approved', 'Doctor''s appointment');

  insert into public.task_comments (studio_id, task_id, author_id, body, created_at) values
    (sid, k4, aisha, 'Direction 2 is strongest. Let''s refine the type hierarchy.', now() - interval '90 minutes'),
    (sid, k1, dev, 'Pendant shot is in. Waiting on the final music.', now() - interval '30 minutes');

  insert into public.task_links (studio_id, task_id, label, url, created_by) values
    (sid, k1, 'Aurelia teaser v3 (Drive)', 'https://example.com/aurelia-v3', uid),
    (sid, k2, 'Kite brand kit (Figma)', 'https://example.com/kite-kit', uid);

  insert into public.task_activity (studio_id, task_id, actor_id, text, created_at) values
    (sid, k1, uid, 'Assigned to Aisha Khan and Dev Patel', now() - interval '10 hours'),
    (sid, k4, mira, 'Sent for review by Mira Shah', now() - interval '45 minutes'),
    (sid, k6, mira, 'Marked Done by Mira Shah', now() - interval '1 day');

  return sid;
end;
$$;

revoke all on function public.create_demo_studio() from public, anon;
grant execute on function public.create_demo_studio() to authenticated;
revoke all on function public._demo_ts(int, time) from public, anon, authenticated;
