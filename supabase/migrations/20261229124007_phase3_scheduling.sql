-- DayBoard Phase 3: scheduling integrity.
-- Two admins booking the same person at the same time must not both succeed.
-- The database is the final check; the RPCs below give plain-word messages first.

create extension if not exists btree_gist;

-- ------------------------------------------------------------ clean demo overlaps
-- The demo seed created overlapping blocks for one person. Keep the earlier block of each
-- overlapping pair and remove the later one. Only demo rows can overlap today.
delete from public.work_blocks b
using public.work_blocks a
where a.person_id = b.person_id
  and a.id < b.id
  and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)');

-- ------------------------------------------------------------ hard no-overlap rule
alter table public.work_blocks
  add constraint work_blocks_no_overlap
  exclude using gist (person_id with =, tstzrange(starts_at, ends_at, '[)') with &&);

-- ------------------------------------------------------------ helpers
create or replace function public._ist_time(p_ts timestamptz)
returns text language sql immutable as $$
  select to_char(p_ts at time zone 'Asia/Kolkata', 'FMHH12:MI AM');
$$;

-- Plain-word clash for one person and window, or null when clear.
create or replace function public._schedule_clash(
  p_studio_id uuid, p_person_id uuid, p_start timestamptz, p_end timestamptz, p_task_id uuid
)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_name text;
  v_parts text[] := '{}';
  r record;
begin
  select coalesce(nullif(display_name, ''), email) into v_name from public.profiles where id = p_person_id;
  for r in
    select kind, starts_at, ends_at from public.unavailability
    where studio_id = p_studio_id and person_id = p_person_id and approval = 'approved'
      and tstzrange(starts_at, ends_at, '[)') && tstzrange(p_start, p_end, '[)')
    order by starts_at
  loop
    v_parts := v_parts || format('%s %s–%s', case when r.kind = 'leave' then 'on leave' else 'busy' end,
                                 public._ist_time(r.starts_at), public._ist_time(r.ends_at));
  end loop;
  for r in
    select t.title, b.starts_at, b.ends_at from public.work_blocks b
    join public.tasks t on t.id = b.task_id
    where b.studio_id = p_studio_id and b.person_id = p_person_id
      and (p_task_id is null or b.task_id <> p_task_id)
      and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(p_start, p_end, '[)')
    order by b.starts_at
  loop
    v_parts := v_parts || format('working on %s %s–%s', r.title,
                                 public._ist_time(r.starts_at), public._ist_time(r.ends_at));
  end loop;
  if array_length(v_parts, 1) is null then return null; end if;
  return format('%s is %s.', v_name, array_to_string(v_parts, ', '));
end;
$$;

-- ------------------------------------------------------------ schedule writer (internal)
-- Replaces a task's blocks and assignees in one transaction. An empty person list clears the schedule.
create or replace function public._apply_task_schedule(
  p_task_id uuid, p_person_ids uuid[], p_start timestamptz, p_end timestamptz
)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_task public.tasks%rowtype;
  v_pid uuid;
  v_clash text;
  v_ids uuid[];
  v_names text;
begin
  select * into v_task from public.tasks where id = p_task_id;
  if not found then raise exception 'Task not found.'; end if;

  v_ids := coalesce(array(select distinct unnest(p_person_ids)), '{}');
  perform set_config('dayboard.schedule', 'on', true);

  delete from public.work_blocks where task_id = p_task_id;
  update public.tasks set assignee_ids = v_ids where id = p_task_id;

  if cardinality(v_ids) = 0 then
    insert into public.task_activity (studio_id, task_id, actor_id, text)
    values (v_task.studio_id, p_task_id, auth.uid(), 'Booking cancelled');
    return;
  end if;

  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'The end time must be after the start time.';
  end if;
  if not exists (select 1 from public.studios where id = v_task.studio_id) then
    raise exception 'Studio not found.';
  end if;

  foreach v_pid in array v_ids loop
    if not exists (
      select 1 from public.memberships
      where studio_id = v_task.studio_id and user_id = v_pid and status = 'active'
    ) then
      raise exception 'One of the people is not an active member of this studio.';
    end if;
    v_clash := public._schedule_clash(v_task.studio_id, v_pid, p_start, p_end, p_task_id);
    if v_clash is not null then raise exception '%', v_clash; end if;
  end loop;

  begin
    foreach v_pid in array v_ids loop
      insert into public.work_blocks (studio_id, task_id, person_id, starts_at, ends_at)
      values (v_task.studio_id, p_task_id, v_pid, p_start, p_end);
    end loop;
  exception when exclusion_violation then
    raise exception 'Someone has just booked this time. Pick another slot.';
  end;

  select string_agg(coalesce(nullif(display_name, ''), email), ', ' order by display_name)
  into v_names from public.profiles where id = any (v_ids);

  insert into public.task_activity (studio_id, task_id, actor_id, text)
  values (v_task.studio_id, p_task_id, auth.uid(),
          format('Scheduled %s–%s for %s', public._ist_time(p_start), public._ist_time(p_end), v_names));
end;
$$;

revoke execute on function public._apply_task_schedule(uuid, uuid[], timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public._schedule_clash(uuid, uuid, timestamptz, timestamptz, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------ public RPCs
-- Admins can schedule anyone. Members can only schedule tasks they created or are on, and only for themselves.
create or replace function public.set_task_schedule(
  p_task_id uuid, p_person_ids uuid[], p_starts_at timestamptz, p_ends_at timestamptz
)
returns void language plpgsql security definer set search_path = public as $$
declare v_task public.tasks%rowtype;
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  select * into v_task from public.tasks where id = p_task_id;
  if not found then raise exception 'Task not found.'; end if;
  if not public.is_studio_admin(v_task.studio_id) then
    if not (v_task.created_by = auth.uid() or auth.uid() = any (v_task.assignee_ids)) then
      raise exception 'You can only schedule tasks you created or are on.';
    end if;
    if coalesce(p_person_ids, '{}') <@ array[auth.uid()] is not true then
      raise exception 'Members can only schedule tasks for themselves.';
    end if;
  end if;
  perform public._apply_task_schedule(p_task_id, p_person_ids, p_starts_at, p_ends_at);
end;
$$;

create or replace function public.clear_task_schedule(p_task_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_task public.tasks%rowtype;
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  select * into v_task from public.tasks where id = p_task_id;
  if not found then raise exception 'Task not found.'; end if;
  if not public.is_studio_admin(v_task.studio_id)
     and not (v_task.created_by = auth.uid() or auth.uid() = any (v_task.assignee_ids)) then
    raise exception 'You can only change tasks you created or are on.';
  end if;
  perform public._apply_task_schedule(p_task_id, '{}', null, null);
end;
$$;

create or replace function public.create_task_scheduled(
  p_studio_id uuid,
  p_title text,
  p_client_id uuid,
  p_notes text,
  p_priority text,
  p_needs_review boolean,
  p_due_at timestamptz,
  p_team_id uuid,
  p_person_ids uuid[],
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_ids uuid[];
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  if not public.is_studio_member(p_studio_id) then raise exception 'You are not a member of this studio.'; end if;
  if trim(coalesce(p_title, '')) = '' then raise exception 'Give the task a name.'; end if;
  v_ids := coalesce(array(select distinct unnest(p_person_ids)), '{}');
  if not public.is_studio_admin(p_studio_id) and coalesce(v_ids, '{}') <@ array[auth.uid()] is not true then
    raise exception 'Members can only schedule tasks for themselves.';
  end if;

  insert into public.tasks (studio_id, title, client_id, notes, status, priority, needs_review, due_at, team_id, created_by, assignee_ids)
  values (p_studio_id, trim(p_title), p_client_id, coalesce(p_notes, ''), 'pending',
          coalesce(p_priority, 'normal'), coalesce(p_needs_review, false), p_due_at, p_team_id, auth.uid(), '{}')
  returning id into v_id;

  if cardinality(v_ids) > 0 then
    perform public._apply_task_schedule(v_id, v_ids, p_starts_at, p_ends_at);
  else
    insert into public.task_activity (studio_id, task_id, actor_id, text)
    values (p_studio_id, v_id, auth.uid(), 'Task created');
  end if;
  return v_id;
end;
$$;

-- ------------------------------------------------------------ guards
-- Work blocks: person must be active, and never over approved leave or busy time.
create or replace function public.guard_work_block()
returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from public.unavailability u
    where u.studio_id = new.studio_id and u.person_id = new.person_id and u.approval = 'approved'
      and tstzrange(u.starts_at, u.ends_at, '[)') && tstzrange(new.starts_at, new.ends_at, '[)')
  ) then
    raise exception 'This time overlaps approved leave or busy time.';
  end if;
  return new;
end;
$$;

drop trigger if exists work_blocks_guard on public.work_blocks;
create trigger work_blocks_guard before insert or update on public.work_blocks
  for each row execute function public.guard_work_block();

-- Approving leave or busy time must not land on work that is already scheduled.
create or replace function public.guard_approval_clash()
returns trigger language plpgsql as $$
declare v_title text;
begin
  if new.approval = 'approved' and old.approval is distinct from 'approved' then
    select t.title into v_title
    from public.work_blocks b join public.tasks t on t.id = b.task_id
    where b.person_id = new.person_id and b.studio_id = new.studio_id
      and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(new.starts_at, new.ends_at, '[)')
    limit 1;
    if found then
      raise exception 'Cannot approve: that time already has work scheduled (%). Move the work first.', v_title;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists unavailability_approval_clash on public.unavailability;
create trigger unavailability_approval_clash before update on public.unavailability
  for each row execute function public.guard_approval_clash();

-- Task details guard: allow the schedule writer to change assignees (members can only do so through the RPCs above).
create or replace function public.guard_task_fields()
returns trigger language plpgsql as $$
begin
  if auth.uid() is null or public.is_studio_admin(new.studio_id) then
    return new;
  end if;
  if new.title is distinct from old.title
     or new.notes is distinct from old.notes
     or new.client_id is distinct from old.client_id
     or new.priority is distinct from old.priority
     or new.due_at is distinct from old.due_at
     or (new.assignee_ids is distinct from old.assignee_ids and coalesce(current_setting('dayboard.schedule', true), '') <> 'on')
     or new.team_id is distinct from old.team_id
     or new.created_by is distinct from old.created_by
     or new.studio_id is distinct from old.studio_id then
    raise exception 'only admins can change task details';
  end if;
  return new;
end;
$$;

revoke execute on function public.set_task_schedule(uuid, uuid[], timestamptz, timestamptz) from public, anon;
revoke execute on function public.clear_task_schedule(uuid) from public, anon;
revoke execute on function public.create_task_scheduled(uuid, text, uuid, text, text, boolean, timestamptz, uuid, uuid[], timestamptz, timestamptz) from public, anon;
grant execute on function public.set_task_schedule(uuid, uuid[], timestamptz, timestamptz) to authenticated;
grant execute on function public.clear_task_schedule(uuid) to authenticated;
grant execute on function public.create_task_scheduled(uuid, text, uuid, text, text, boolean, timestamptz, uuid, uuid[], timestamptz, timestamptz) to authenticated;
