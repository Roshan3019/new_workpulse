-- DayBoard Phase 4: daily work.
-- In-app notifications, review-flow rules for members, and the leave-clash list an admin
-- sees before approving leave that overlaps scheduled work.

-- ------------------------------------------------------------ notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('assigned', 'review_requested', 'done', 'comment', 'leave_filed', 'leave_decided')),
  title text not null,
  task_id uuid references public.tasks (id) on delete cascade,
  unavailability_id uuid references public.unavailability (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, read_at, created_at desc);

alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select to authenticated
  using (recipient_id = auth.uid());
-- Recipients can mark their own notifications read, and nothing else about them.
create policy notifications_mark_read on public.notifications for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create or replace function public.guard_notification_update()
returns trigger language plpgsql as $$
begin
  if new.id is distinct from old.id or new.studio_id is distinct from old.studio_id
     or new.recipient_id is distinct from old.recipient_id or new.kind is distinct from old.kind
     or new.title is distinct from old.title or new.task_id is distinct from old.task_id
     or new.unavailability_id is distinct from old.unavailability_id or new.created_at is distinct from old.created_at then
    raise exception 'only the read time of a notification can change';
  end if;
  return new;
end;
$$;

drop trigger if exists notifications_guard_update on public.notifications;
create trigger notifications_guard_update before update on public.notifications
  for each row execute function public.guard_notification_update();

revoke all on public.notifications from public, anon;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ------------------------------------------------------------ helpers
-- Owners and admins of a studio who are active.
create or replace function public._studio_admin_ids(p_studio uuid)
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(m.user_id), '{}')
  from public.memberships m
  where m.studio_id = p_studio and m.status = 'active' and m.role in ('owner', 'admin');
$$;

-- Writes one notification per recipient, never to the person who caused it.
create or replace function public._notify(
  p_studio uuid, p_recipients uuid[], p_actor uuid, p_kind text, p_title text,
  p_task uuid, p_unavailability uuid
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (studio_id, recipient_id, kind, title, task_id, unavailability_id)
  select p_studio, r, p_kind, p_title, p_task, p_unavailability
  from (select distinct unnest(p_recipients) as r) recipients
  where r is not null and r is distinct from p_actor;
end;
$$;

create or replace function public._person_name(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(display_name), ''), email, 'Someone') from public.profiles where id = p_user;
$$;

-- ------------------------------------------------------------ task notifications
-- New assignees are told when they are added to a task.
create or replace function public._notify_task_assignees()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_added uuid[];
begin
  if tg_op = 'INSERT' then
    v_added := new.assignee_ids;
  else
    select coalesce(array_agg(a), '{}') into v_added
    from unnest(new.assignee_ids) a
    where a <> all (old.assignee_ids);
  end if;
  if coalesce(array_length(v_added, 1), 0) > 0 then
    perform public._notify(new.studio_id, v_added, auth.uid(), 'assigned',
      'You were assigned: ' || new.title, new.id, null);
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_notify_assignees_insert on public.tasks;
create trigger tasks_notify_assignees_insert after insert on public.tasks
  for each row execute function public._notify_task_assignees();
drop trigger if exists tasks_notify_assignees_update on public.tasks;
create trigger tasks_notify_assignees_update after update of assignee_ids on public.tasks
  for each row execute function public._notify_task_assignees();

-- Status moves that matter to someone else: ready for review, and done.
create or replace function public._notify_task_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  if new.status = 'in_review' then
    perform public._notify(new.studio_id, public._studio_admin_ids(new.studio_id), auth.uid(), 'review_requested',
      'Ready for review: ' || new.title, new.id, null);
  elsif new.status = 'done' then
    perform public._notify(new.studio_id, public._studio_admin_ids(new.studio_id) || new.assignee_ids, auth.uid(), 'done',
      'Done: ' || new.title, new.id, null);
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_notify_status on public.tasks;
create trigger tasks_notify_status after update of status on public.tasks
  for each row execute function public._notify_task_status();

-- Comments reach the people working on the task and the admins, except the author.
create or replace function public._notify_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_task record;
begin
  select id, studio_id, title, assignee_ids into v_task from public.tasks where id = new.task_id;
  if not found then return new; end if;
  perform public._notify(v_task.studio_id,
    public._studio_admin_ids(v_task.studio_id) || v_task.assignee_ids,
    new.author_id, 'comment',
    public._person_name(new.author_id) || ' commented on ' || v_task.title,
    v_task.id, null);
  return new;
end;
$$;

drop trigger if exists task_comments_notify on public.task_comments;
create trigger task_comments_notify after insert on public.task_comments
  for each row execute function public._notify_comment();

-- ------------------------------------------------------------ leave notifications
create or replace function public._notify_leave()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.kind = 'leave' and new.approval = 'pending' then
    perform public._notify(new.studio_id, public._studio_admin_ids(new.studio_id), new.person_id, 'leave_filed',
      public._person_name(new.person_id) || ' asked for leave', null, new.id);
  elsif tg_op = 'UPDATE' and new.approval is distinct from old.approval and new.approval in ('approved', 'rejected') then
    perform public._notify(new.studio_id, array[new.person_id], auth.uid(), 'leave_decided',
      case when new.approval = 'approved' then 'Your leave was approved' else 'Your leave was not approved' end,
      null, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists unavailability_notify on public.unavailability;
create trigger unavailability_notify after insert or update on public.unavailability
  for each row execute function public._notify_leave();

-- ------------------------------------------------------------ leave clash list
-- Work already scheduled over a leave request. Admins see it before approving, so they can
-- move the work first. The approval guard stays the final check.
create or replace function public.leave_clashes(p_unavailability_id uuid)
returns table (block_id uuid, task_id uuid, task_title text, starts_at timestamptz, ends_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_unav public.unavailability;
begin
  select * into v_unav from public.unavailability where id = p_unavailability_id;
  if not found then raise exception 'Leave request not found.'; end if;
  if not public.is_studio_admin(v_unav.studio_id) then
    raise exception 'Only admins can check leave clashes.';
  end if;
  return query
    select b.id, t.id, t.title, b.starts_at, b.ends_at
    from public.work_blocks b
    join public.tasks t on t.id = b.task_id
    where b.person_id = v_unav.person_id and b.studio_id = v_unav.studio_id
      and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(v_unav.starts_at, v_unav.ends_at, '[)')
    order by b.starts_at;
end;
$$;

-- ------------------------------------------------------------ member review flow
-- Members move their own work forward only:
--   pending -> in_progress (start)
--   in_progress -> in_review (send for review, when the task needs review)
--   in_progress -> done (finish, when it does not)
-- Moving back, skipping review, and approving review are admin actions.
create or replace function public.guard_task_status()
returns trigger language plpgsql as $$
begin
  if new.status is not distinct from old.status then return new; end if;
  if auth.uid() is null or public.is_studio_admin(new.studio_id) then return new; end if;
  if (old.status = 'pending' and new.status = 'in_progress')
     or (old.status = 'in_progress' and new.status = 'in_review' and old.needs_review)
     or (old.status = 'in_progress' and new.status = 'done' and not old.needs_review) then
    return new;
  end if;
  raise exception 'Members can start, send for review, or finish a task. An admin moves it from here.';
end;
$$;

drop trigger if exists tasks_guard_status on public.tasks;
create trigger tasks_guard_status before update of status on public.tasks
  for each row execute function public.guard_task_status();

revoke execute on function public._studio_admin_ids(uuid) from public, anon, authenticated;
revoke execute on function public._notify(uuid, uuid[], uuid, text, text, uuid, uuid) from public, anon, authenticated;
revoke execute on function public._person_name(uuid) from public, anon, authenticated;
revoke execute on function public._notify_task_assignees() from public, anon, authenticated;
revoke execute on function public._notify_task_status() from public, anon, authenticated;
revoke execute on function public._notify_comment() from public, anon, authenticated;
revoke execute on function public._notify_leave() from public, anon, authenticated;
revoke execute on function public.guard_task_status() from public, anon, authenticated;
revoke execute on function public.leave_clashes(uuid) from public, anon;
grant execute on function public.leave_clashes(uuid) to authenticated;
