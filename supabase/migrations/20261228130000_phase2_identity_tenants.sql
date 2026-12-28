-- DayBoard Phase 2 (part 1): identity, studios (tenancy), memberships, teams,
-- clients, invites, join requests, holidays + RLS + RPCs.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  email text not null,
  phone text,
  color text not null default '#2F5BEA',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- studios
create table public.studios (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Asia/Kolkata',
  working_days int[] not null default '{1,2,3,4,5}',
  work_start time not null default '10:00',
  work_end time not null default '19:00',
  join_code text not null unique,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------- memberships
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  status text not null default 'active' check (status in ('active', 'pending', 'inactive')),
  working_days int[] check (working_days is null or (working_days <> '{}' and working_days <@ '{0,1,2,3,4,5,6}')),
  work_start time,
  work_end time,
  invited_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (studio_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);
create index memberships_studio_status_idx on public.memberships (studio_id, status);

-- ------------------------------------------------------------------- teams
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index teams_studio_name_lower_idx on public.teams (studio_id, lower(name));

-- ----------------------------------------------------------------- clients
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  name text not null,
  color text not null default '#2F5BEA',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index clients_studio_name_lower_idx on public.clients (studio_id, lower(name));

-- ---------------------------------------------------------- membership_teams
create table public.membership_teams (
  membership_id uuid not null references public.memberships (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  studio_id uuid not null references public.studios (id) on delete cascade,
  primary key (membership_id, team_id)
);
create index membership_teams_studio_idx on public.membership_teams (studio_id);

-- ----------------------------------------------------------------- invites
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  team_ids uuid[] not null default '{}',
  invited_by uuid not null references public.profiles (id),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_by uuid references public.profiles (id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index invites_pending_unique_idx on public.invites (studio_id, lower(email)) where status = 'pending';

-- ------------------------------------------------------------ join_requests
create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  message text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index join_requests_pending_unique_idx on public.join_requests (studio_id, user_id) where status = 'pending';

-- ---------------------------------------------------------------- holidays
create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  date date not null,
  name text not null,
  created_at timestamptz not null default now(),
  unique (studio_id, date)
);

-- ------------------------------------------------------------- updated_at fn
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger studios_set_updated_at before update on public.studios
  for each row execute function public.set_updated_at();
create trigger memberships_set_updated_at before update on public.memberships
  for each row execute function public.set_updated_at();
create trigger teams_set_updated_at before update on public.teams
  for each row execute function public.set_updated_at();
create trigger clients_set_updated_at before update on public.clients
  for each row execute function public.set_updated_at();
create trigger invites_set_updated_at before update on public.invites
  for each row execute function public.set_updated_at();
create trigger join_requests_set_updated_at before update on public.join_requests
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------ helper fns
create or replace function public.is_studio_member(p_studio_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.studio_id = p_studio_id and m.user_id = auth.uid() and m.status = 'active'
  );
$$;

create or replace function public.is_studio_admin(p_studio_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.studio_id = p_studio_id and m.user_id = auth.uid()
      and m.status = 'active' and m.role in ('owner', 'admin')
  );
$$;

create or replace function public.is_studio_owner(p_studio_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.studio_id = p_studio_id and m.user_id = auth.uid()
      and m.status = 'active' and m.role = 'owner'
  );
$$;

create or replace function public.shares_studio_with(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.memberships a
    join public.memberships b on b.studio_id = a.studio_id
    where a.user_id = auth.uid() and b.user_id = p_user_id
      and a.status = 'active' and b.status = 'active'
  );
$$;

create or replace function public.my_email()
returns text language sql stable security definer set search_path = public as $$
  select email from public.profiles where id = auth.uid();
$$;

create or replace function public.has_pending_invite(p_studio_id uuid, p_email text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.invites i
    where i.studio_id = p_studio_id and lower(i.email) = lower(p_email)
      and i.status = 'pending' and i.expires_at > now()
  );
$$;

create or replace function public.is_studio_creator(p_studio_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.studios s
    where s.id = p_studio_id and s.created_by = auth.uid()
  );
$$;

create or replace function public.is_first_membership(p_studio_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.memberships m where m.studio_id = p_studio_id
  );
$$;

-- --------------------------------------------------- profile auto-create fn
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------- RLS + grants
alter table public.profiles enable row level security;
alter table public.studios enable row level security;
alter table public.memberships enable row level security;
alter table public.teams enable row level security;
alter table public.clients enable row level security;
alter table public.membership_teams enable row level security;
alter table public.invites enable row level security;
alter table public.join_requests enable row level security;
alter table public.holidays enable row level security;

revoke all on public.profiles, public.studios, public.memberships, public.teams,
  public.clients, public.membership_teams, public.invites, public.join_requests,
  public.holidays from anon;
grant select, insert, update, delete on public.profiles, public.studios, public.memberships,
  public.teams, public.clients, public.membership_teams, public.invites,
  public.join_requests, public.holidays to authenticated;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_studio_with(id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- studios
create policy studios_select on public.studios for select to authenticated
  using (public.is_studio_member(id));
create policy studios_insert on public.studios for insert to authenticated
  with check (created_by = auth.uid());
create policy studios_update on public.studios for update to authenticated
  using (public.is_studio_admin(id)) with check (public.is_studio_admin(id));
create policy studios_delete on public.studios for delete to authenticated
  using (public.is_studio_owner(id));

-- memberships
create policy memberships_select on public.memberships for select to authenticated
  using (public.is_studio_member(studio_id) or user_id = auth.uid());
create policy memberships_insert_self on public.memberships for insert to authenticated
  with check (
    user_id = auth.uid() and status = 'active' and (
      (public.is_studio_creator(studio_id) and public.is_first_membership(studio_id))
      or public.has_pending_invite(studio_id, public.my_email())
    )
  );
create policy memberships_insert_admin on public.memberships for insert to authenticated
  with check (public.is_studio_admin(studio_id));
create policy memberships_update on public.memberships for update to authenticated
  using (public.is_studio_admin(studio_id) or user_id = auth.uid())
  with check (public.is_studio_admin(studio_id) or user_id = auth.uid());
create policy memberships_delete on public.memberships for delete to authenticated
  using (public.is_studio_admin(studio_id));

-- teams / clients / holidays: members read, admins write
create policy teams_select on public.teams for select to authenticated
  using (public.is_studio_member(studio_id));
create policy teams_insert on public.teams for insert to authenticated
  with check (public.is_studio_admin(studio_id));
create policy teams_update on public.teams for update to authenticated
  using (public.is_studio_admin(studio_id)) with check (public.is_studio_admin(studio_id));
create policy teams_delete on public.teams for delete to authenticated
  using (public.is_studio_admin(studio_id));

create policy clients_select on public.clients for select to authenticated
  using (public.is_studio_member(studio_id));
create policy clients_insert on public.clients for insert to authenticated
  with check (public.is_studio_admin(studio_id));
create policy clients_update on public.clients for update to authenticated
  using (public.is_studio_admin(studio_id)) with check (public.is_studio_admin(studio_id));
create policy clients_delete on public.clients for delete to authenticated
  using (public.is_studio_admin(studio_id));

create policy holidays_select on public.holidays for select to authenticated
  using (public.is_studio_member(studio_id));
create policy holidays_insert on public.holidays for insert to authenticated
  with check (public.is_studio_admin(studio_id));
create policy holidays_update on public.holidays for update to authenticated
  using (public.is_studio_admin(studio_id)) with check (public.is_studio_admin(studio_id));
create policy holidays_delete on public.holidays for delete to authenticated
  using (public.is_studio_admin(studio_id));

-- membership_teams
create policy membership_teams_select on public.membership_teams for select to authenticated
  using (public.is_studio_member(studio_id));
create policy membership_teams_insert on public.membership_teams for insert to authenticated
  with check (
    exists (
      select 1 from public.memberships m
      where m.id = membership_teams.membership_id
        and (m.user_id = auth.uid() or public.is_studio_admin(m.studio_id))
    )
  );
create policy membership_teams_delete on public.membership_teams for delete to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.id = membership_teams.membership_id
        and (m.user_id = auth.uid() or public.is_studio_admin(m.studio_id))
    )
  );

-- invites
create policy invites_select on public.invites for select to authenticated
  using (public.is_studio_admin(studio_id) or lower(email) = lower(public.my_email()));
create policy invites_insert on public.invites for insert to authenticated
  with check (public.is_studio_admin(studio_id));
create policy invites_update on public.invites for update to authenticated
  using (public.is_studio_admin(studio_id)) with check (public.is_studio_admin(studio_id));
create policy invites_delete on public.invites for delete to authenticated
  using (public.is_studio_admin(studio_id));

-- join_requests
create policy join_requests_select on public.join_requests for select to authenticated
  using (public.is_studio_admin(studio_id) or user_id = auth.uid());
create policy join_requests_insert on public.join_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');
create policy join_requests_update on public.join_requests for update to authenticated
  using (public.is_studio_admin(studio_id)) with check (public.is_studio_admin(studio_id));
create policy join_requests_delete on public.join_requests for delete to authenticated
  using (public.is_studio_admin(studio_id) or user_id = auth.uid());

-- --------------------------------------------------------------------- RPCs
create or replace function public.accept_invite(p_invite_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_invite public.invites%rowtype;
  v_studio public.studios%rowtype;
  v_mid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  select * into v_invite from public.invites where id = p_invite_id;
  if not found then raise exception 'invite not found'; end if;
  if v_invite.status <> 'pending' then raise exception 'this invite is no longer pending'; end if;
  if v_invite.expires_at <= now() then
    update public.invites set status = 'expired' where id = v_invite.id;
    raise exception 'this invite has expired';
  end if;
  if lower(v_invite.email) <> lower(public.my_email()) then
    raise exception 'this invite was sent to a different email address';
  end if;
  if exists (
    select 1 from public.memberships
    where studio_id = v_invite.studio_id and user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'you are already a member of this studio';
  end if;

  select * into v_studio from public.studios where id = v_invite.studio_id;

  insert into public.memberships (studio_id, user_id, role, status, working_days, work_start, work_end, invited_by)
  values (v_studio.id, auth.uid(), v_invite.role, 'active', v_studio.working_days, v_studio.work_start, v_studio.work_end, v_invite.invited_by)
  on conflict (studio_id, user_id) do update
    set role = excluded.role, status = 'active',
        working_days = excluded.working_days, work_start = excluded.work_start, work_end = excluded.work_end
  returning id into v_mid;

  delete from public.membership_teams where membership_id = v_mid;
  insert into public.membership_teams (membership_id, team_id, studio_id)
  select v_mid, t.id, v_studio.id
  from public.teams t
  where t.id = any (v_invite.team_ids) and t.studio_id = v_studio.id;

  update public.invites set status = 'accepted', accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;

  return v_studio.id;
end;
$$;

create or replace function public.join_studio_by_code(p_code text, p_message text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_studio public.studios%rowtype;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  select * into v_studio from public.studios where upper(join_code) = upper(trim(p_code));
  if not found then raise exception 'no studio found for that code'; end if;

  if exists (
    select 1 from public.memberships
    where studio_id = v_studio.id and user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'you are already a member of this studio';
  end if;

  if exists (
    select 1 from public.join_requests
    where studio_id = v_studio.id and user_id = auth.uid() and status = 'pending'
  ) then
    return jsonb_build_object('studio_id', v_studio.id, 'studio_name', v_studio.name, 'status', 'pending');
  end if;

  insert into public.join_requests (studio_id, user_id, message)
  values (v_studio.id, auth.uid(), p_message);

  return jsonb_build_object('studio_id', v_studio.id, 'studio_name', v_studio.name, 'status', 'pending');
end;
$$;

create or replace function public.approve_join_request(p_request_id uuid, p_role text default 'member', p_team_ids uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_req public.join_requests%rowtype;
  v_studio public.studios%rowtype;
  v_mid uuid;
begin
  select * into v_req from public.join_requests where id = p_request_id;
  if not found then raise exception 'request not found'; end if;
  if not public.is_studio_admin(v_req.studio_id) then
    raise exception 'only studio admins can approve join requests';
  end if;
  if v_req.status <> 'pending' then raise exception 'this request is no longer pending'; end if;
  if p_role not in ('admin', 'member') then raise exception 'invalid role'; end if;

  select * into v_studio from public.studios where id = v_req.studio_id;

  insert into public.memberships (studio_id, user_id, role, status, working_days, work_start, work_end)
  values (v_studio.id, v_req.user_id, p_role, 'active', v_studio.working_days, v_studio.work_start, v_studio.work_end)
  on conflict (studio_id, user_id) do update
    set role = excluded.role, status = 'active',
        working_days = excluded.working_days, work_start = excluded.work_start, work_end = excluded.work_end
  returning id into v_mid;

  delete from public.membership_teams where membership_id = v_mid;
  insert into public.membership_teams (membership_id, team_id, studio_id)
  select v_mid, t.id, v_studio.id
  from public.teams t
  where t.id = any (p_team_ids) and t.studio_id = v_studio.id;

  update public.join_requests set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
  where id = v_req.id;

  return v_mid;
end;
$$;

revoke execute on function public.accept_invite(uuid) from public;
revoke execute on function public.join_studio_by_code(text, text) from public;
revoke execute on function public.approve_join_request(uuid, text, uuid[]) from public;
grant execute on function public.accept_invite(uuid) to authenticated;
grant execute on function public.join_studio_by_code(text, text) to authenticated;
grant execute on function public.approve_join_request(uuid, text, uuid[]) to authenticated;
