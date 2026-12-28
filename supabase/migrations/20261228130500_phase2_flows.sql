-- DayBoard Phase 2 (flows): leave/busy approval, member status changes,
-- join-request review, realtime for join requests.

-- ------------------------------------------------------------ realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'join_requests'
  ) then
    alter publication supabase_realtime add table public.join_requests;
  end if;
end $$;

-- ------------------------------------------------------------ unavailability guard
-- Members file leave/busy as pending and cannot approve or change decisions.
create or replace function public.guard_unavailability_approval()
returns trigger language plpgsql as $$
begin
  if auth.uid() is null or public.is_studio_admin(new.studio_id) then
    return new;
  end if;
  if old.approval <> 'pending' then
    raise exception 'this request has already been decided';
  end if;
  if new.approval <> 'pending' then
    raise exception 'only admins can approve or reject requests';
  end if;
  if new.person_id is distinct from old.person_id or new.studio_id is distinct from old.studio_id then
    raise exception 'a request cannot be moved to someone else';
  end if;
  return new;
end;
$$;

drop trigger if exists unavailability_guard_approval on public.unavailability;
create trigger unavailability_guard_approval before update on public.unavailability
  for each row execute function public.guard_unavailability_approval();

-- ------------------------------------------------------------ task guard
-- Members who can see a task may only move its status (and review flag).
-- Title, notes, client, priority, due date, and assignees are admin-only.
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
     or new.assignee_ids is distinct from old.assignee_ids
     or new.team_id is distinct from old.team_id
     or new.created_by is distinct from old.created_by
     or new.studio_id is distinct from old.studio_id then
    raise exception 'only admins can change task details';
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_guard_fields on public.tasks;
create trigger tasks_guard_fields before update on public.tasks
  for each row execute function public.guard_task_fields();

-- ------------------------------------------------------------ join requests (admin list)
-- Requester names are not visible through profiles RLS to non-members, so admins read them here.
create or replace function public.list_join_requests(p_studio_id uuid)
returns table (
  id uuid,
  user_id uuid,
  display_name text,
  email text,
  message text,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_studio_admin(p_studio_id) then
    raise exception 'only studio admins can see join requests';
  end if;
  return query
    select jr.id, jr.user_id, p.display_name, p.email, jr.message, jr.created_at
    from public.join_requests jr
    join public.profiles p on p.id = jr.user_id
    where jr.studio_id = p_studio_id and jr.status = 'pending'
    order by jr.created_at;
end;
$$;

revoke execute on function public.list_join_requests(uuid) from public;
grant execute on function public.list_join_requests(uuid) to authenticated;

revoke execute on function public.guard_unavailability_approval() from public, anon, authenticated;
revoke execute on function public.guard_task_fields() from public, anon, authenticated;
