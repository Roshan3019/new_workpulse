-- DayBoard Phase 2 (part 2): tasks, work blocks, unavailability, comments,
-- links, activity + RLS. Members only see tasks assigned to them or created
-- by them; studio admins/owners see all studio tasks.

-- -------------------------------------------------------------------- tasks
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  title text not null,
  client_id uuid references public.clients (id) on delete set null,
  notes text not null default '',
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'in_review', 'done')),
  priority text not null default 'normal' check (priority in ('normal', 'urgent')),
  needs_review boolean not null default false,
  due_at timestamptz,
  assignee_ids uuid[] not null default '{}',
  team_id uuid references public.teams (id) on delete set null,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_studio_status_idx on public.tasks (studio_id, status);
create index tasks_assignees_gin_idx on public.tasks using gin (assignee_ids);
create index tasks_created_by_idx on public.tasks (created_by);

create trigger tasks_set_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

-- --------------------------------------------------------------- work_blocks
create table public.work_blocks (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  person_id uuid not null references public.profiles (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  created_at timestamptz not null default now()
);
create index work_blocks_studio_person_idx on public.work_blocks (studio_id, person_id, starts_at);
create index work_blocks_task_idx on public.work_blocks (task_id);

-- ------------------------------------------------------------ unavailability
create table public.unavailability (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  person_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('leave', 'busy')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'rejected')),
  note text,
  created_at timestamptz not null default now()
);
create index unavailability_studio_person_idx on public.unavailability (studio_id, person_id, starts_at);

-- ------------------------------------------------------------ task_comments
create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index task_comments_task_created_idx on public.task_comments (task_id, created_at);

-- --------------------------------------------------------------- task_links
create table public.task_links (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  label text not null,
  url text not null,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index task_links_task_idx on public.task_links (task_id);

-- ------------------------------------------------------------ task_activity
create table public.task_activity (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  text text not null,
  created_at timestamptz not null default now()
);
create index task_activity_task_created_idx on public.task_activity (task_id, created_at);

-- ------------------------------------------------------------- RLS + grants
alter table public.tasks enable row level security;
alter table public.work_blocks enable row level security;
alter table public.unavailability enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_links enable row level security;
alter table public.task_activity enable row level security;

revoke all on public.tasks, public.work_blocks, public.unavailability,
  public.task_comments, public.task_links, public.task_activity from anon;
grant select, insert, update, delete on public.tasks, public.work_blocks,
  public.unavailability, public.task_comments, public.task_links,
  public.task_activity to authenticated;

-- tasks: admins see all; members see own-created or assigned-to-them only
create policy tasks_select on public.tasks for select to authenticated
  using (
    public.is_studio_admin(studio_id)
    or created_by = auth.uid()
    or auth.uid() = any (assignee_ids)
  );
create policy tasks_insert on public.tasks for insert to authenticated
  with check (
    public.is_studio_member(studio_id)
    and (public.is_studio_admin(studio_id) or created_by = auth.uid())
  );
create policy tasks_update on public.tasks for update to authenticated
  using (
    public.is_studio_admin(studio_id)
    or created_by = auth.uid()
    or auth.uid() = any (assignee_ids)
  )
  with check (
    public.is_studio_admin(studio_id)
    or created_by = auth.uid()
    or auth.uid() = any (assignee_ids)
  );
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.is_studio_admin(studio_id) or created_by = auth.uid());

-- work_blocks: visible if you can see the task, or it's your own block
create policy work_blocks_select on public.work_blocks for select to authenticated
  using (
    public.is_studio_member(studio_id)
    and (
      public.is_studio_admin(studio_id)
      or person_id = auth.uid()
      or exists (select 1 from public.tasks t where t.id = work_blocks.task_id)
    )
  );
create policy work_blocks_insert on public.work_blocks for insert to authenticated
  with check (
    public.is_studio_member(studio_id)
    and (public.is_studio_admin(studio_id) or person_id = auth.uid())
  );
create policy work_blocks_update on public.work_blocks for update to authenticated
  using (
    public.is_studio_member(studio_id)
    and (public.is_studio_admin(studio_id) or person_id = auth.uid())
  )
  with check (
    public.is_studio_member(studio_id)
    and (public.is_studio_admin(studio_id) or person_id = auth.uid())
  );
create policy work_blocks_delete on public.work_blocks for delete to authenticated
  using (public.is_studio_admin(studio_id) or person_id = auth.uid());

-- unavailability: own rows + admins see all; members insert as pending only
create policy unavailability_select on public.unavailability for select to authenticated
  using (person_id = auth.uid() or public.is_studio_admin(studio_id));
create policy unavailability_insert on public.unavailability for insert to authenticated
  with check (
    person_id = auth.uid()
    and public.is_studio_member(studio_id)
    and (public.is_studio_admin(studio_id) or approval = 'pending')
  );
create policy unavailability_update on public.unavailability for update to authenticated
  using (person_id = auth.uid() or public.is_studio_admin(studio_id))
  with check (person_id = auth.uid() or public.is_studio_admin(studio_id));
create policy unavailability_delete on public.unavailability for delete to authenticated
  using (person_id = auth.uid() or public.is_studio_admin(studio_id));

-- task_comments / links / activity: follow the parent task's visibility
-- (the exists() subquery is itself filtered by the tasks RLS policies)
create policy task_comments_select on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_comments.task_id));
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.tasks t where t.id = task_comments.task_id)
  );
create policy task_comments_update on public.task_comments for update to authenticated
  using (author_id = auth.uid() or public.is_studio_admin(studio_id))
  with check (author_id = auth.uid() or public.is_studio_admin(studio_id));
create policy task_comments_delete on public.task_comments for delete to authenticated
  using (author_id = auth.uid() or public.is_studio_admin(studio_id));

create policy task_links_select on public.task_links for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_links.task_id));
create policy task_links_insert on public.task_links for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (select 1 from public.tasks t where t.id = task_links.task_id)
  );
create policy task_links_update on public.task_links for update to authenticated
  using (created_by = auth.uid() or public.is_studio_admin(studio_id))
  with check (created_by = auth.uid() or public.is_studio_admin(studio_id));
create policy task_links_delete on public.task_links for delete to authenticated
  using (created_by = auth.uid() or public.is_studio_admin(studio_id));

create policy task_activity_select on public.task_activity for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_activity.task_id));
create policy task_activity_insert on public.task_activity for insert to authenticated
  with check (
    actor_id = auth.uid()
    and exists (select 1 from public.tasks t where t.id = task_activity.task_id)
  );
