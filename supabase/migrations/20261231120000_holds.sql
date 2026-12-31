-- DayBoard holds (pencil-in): time kept for client work that is not confirmed yet.
-- A hold:
--   * is a work_block with is_hold = true and no task yet (task_id is null);
--   * does not count as busy (no overlap rule, no clash message, not in Free time);
--   * sends no reminders (every reminder path joins through tasks, and a hold has none);
--   * is visible to owners and admins only (RLS below);
--   * is placed, confirmed and released by admins only, through the RPCs below.
-- Confirming turns a hold into a normal booking: a task is created and scheduled through the same
-- writer as any booking, so the clash checks, activity and reminders all run as usual.
-- Existing rows keep is_hold = false and their task_id. No data is removed.

-- ------------------------------------------------------------ columns and checks
alter table public.work_blocks alter column task_id drop not null;

alter table public.work_blocks
  add column is_hold boolean not null default false,
  add column hold_label text;

alter table public.work_blocks
  add constraint work_blocks_task_or_hold check (is_hold or task_id is not null);

alter table public.work_blocks
  add constraint work_blocks_hold_label check (not is_hold or (hold_label is not null and length(btrim(hold_label)) > 0));

-- ------------------------------------------------------------ no-overlap rule: confirmed bookings only
alter table public.work_blocks drop constraint work_blocks_no_overlap;
alter table public.work_blocks
  add constraint work_blocks_no_overlap
  exclude using gist (person_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
  where (not is_hold);

-- ------------------------------------------------------------ RLS: holds are admin-only
drop policy if exists work_blocks_select on public.work_blocks;
create policy work_blocks_select on public.work_blocks for select to authenticated
  using (
    public.is_studio_member(studio_id)
    and (
      (is_hold and public.is_studio_admin(studio_id))
      or (
        not is_hold
        and (
          public.is_studio_admin(studio_id)
          or person_id = auth.uid()
          or exists (select 1 from public.tasks t where t.id = work_blocks.task_id)
        )
      )
    )
  );

drop policy if exists work_blocks_insert on public.work_blocks;
create policy work_blocks_insert on public.work_blocks for insert to authenticated
  with check (
    public.is_studio_member(studio_id)
    and (public.is_studio_admin(studio_id) or (person_id = auth.uid() and not is_hold))
  );

drop policy if exists work_blocks_update on public.work_blocks;
create policy work_blocks_update on public.work_blocks for update to authenticated
  using (
    public.is_studio_member(studio_id)
    and (public.is_studio_admin(studio_id) or (person_id = auth.uid() and not is_hold))
  )
  with check (
    public.is_studio_member(studio_id)
    and (public.is_studio_admin(studio_id) or (person_id = auth.uid() and not is_hold))
  );

drop policy if exists work_blocks_delete on public.work_blocks;
create policy work_blocks_delete on public.work_blocks for delete to authenticated
  using (public.is_studio_admin(studio_id) or (person_id = auth.uid() and not is_hold));

-- ------------------------------------------------------------ leave clashes: holds are information, not blockers
-- Shows what is already booked or held over a leave request. Holds appear with a "Hold:" title.
-- The approval guard (guard_approval_clash) still looks only at tasks, so it does not block on holds.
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
    select b.id, t.id,
           coalesce(t.title, 'Hold: ' || b.hold_label),
           b.starts_at, b.ends_at
    from public.work_blocks b
    left join public.tasks t on t.id = b.task_id
    where b.person_id = v_unav.person_id and b.studio_id = v_unav.studio_id
      and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(v_unav.starts_at, v_unav.ends_at, '[)')
    order by b.starts_at;
end;
$$;

-- ------------------------------------------------------------ RPCs
-- Place a hold. Admins only. The time must fit the person's free time like a booking does
-- (approved leave, busy time and confirmed bookings are checked). Other holds do not block it.
create or replace function public.create_hold(
  p_studio_id uuid, p_person_id uuid, p_start timestamptz, p_end timestamptz, p_label text
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_clash text;
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  if not public.is_studio_admin(p_studio_id) then raise exception 'Only admins can place holds.'; end if;
  if p_label is null or length(btrim(p_label)) = 0 then raise exception 'Name the hold.'; end if;
  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'The end time must be after the start time.';
  end if;
  if extract(epoch from p_start)::bigint % 900 <> 0 or extract(epoch from p_end)::bigint % 900 <> 0 then
    raise exception 'Times must be in 15-minute steps.';
  end if;
  if not exists (
    select 1 from public.memberships
    where studio_id = p_studio_id and user_id = p_person_id and status = 'active'
  ) then
    raise exception 'One of the people is not an active member of this studio.';
  end if;

  v_clash := public._schedule_clash(p_studio_id, p_person_id, p_start, p_end, null);
  if v_clash is not null then raise exception '%', v_clash; end if;

  insert into public.work_blocks (studio_id, task_id, person_id, starts_at, ends_at, is_hold, hold_label)
  values (p_studio_id, null, p_person_id, p_start, p_end, true, btrim(p_label))
  returning id into v_id;
  return v_id;
end;
$$;

-- Release a hold. Admins only. Removes the hold; nothing else changes.
create or replace function public.release_hold(p_hold_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_block public.work_blocks%rowtype;
begin
  select * into v_block from public.work_blocks where id = p_hold_id for update;
  if not found or not v_block.is_hold then raise exception 'Hold not found.'; end if;
  if not public.is_studio_admin(v_block.studio_id) then raise exception 'Only admins can release holds.'; end if;
  delete from public.work_blocks where id = p_hold_id;
end;
$$;

-- Confirm a hold. Admins only. Creates the task, removes the hold and schedules the task through the
-- normal writer, so the confirmed time must be clear of confirmed bookings and approved leave.
-- If the time is taken, the error explains it and the hold stays. Two admins confirming the same
-- hold: the second one finds no hold and gets a plain message.
create or replace function public.confirm_hold(p_hold_id uuid, p_title text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_block public.work_blocks%rowtype;
  v_task uuid;
begin
  select * into v_block from public.work_blocks where id = p_hold_id for update;
  if not found or not v_block.is_hold then raise exception 'Hold not found.'; end if;
  if not public.is_studio_admin(v_block.studio_id) then raise exception 'Only admins can confirm holds.'; end if;
  if p_title is null or length(btrim(p_title)) = 0 then raise exception 'Give the booking a name.'; end if;

  insert into public.tasks (studio_id, title, notes, status, needs_review, created_by, assignee_ids)
  values (v_block.studio_id, btrim(p_title), '', 'pending', false, auth.uid(), array[v_block.person_id])
  returning id into v_task;

  delete from public.work_blocks where id = p_hold_id;

  -- Same writer as any booking: clash check against confirmed bookings and leave, activity and reminders.
  perform public._apply_task_schedule(v_task, array[v_block.person_id], v_block.starts_at, v_block.ends_at);
  return v_task;
end;
$$;

revoke all on function public.create_hold(uuid, uuid, timestamptz, timestamptz, text) from public, anon;
revoke all on function public.release_hold(uuid) from public, anon;
revoke all on function public.confirm_hold(uuid, text) from public, anon;
grant execute on function public.create_hold(uuid, uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.release_hold(uuid) to authenticated;
grant execute on function public.confirm_hold(uuid, text) to authenticated;
