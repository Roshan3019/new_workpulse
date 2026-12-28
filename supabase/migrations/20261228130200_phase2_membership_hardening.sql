-- DayBoard Phase 2 (hardening): memberships are admin-writable only (a member
-- must not be able to promote themselves); members edit their own working
-- hours through a narrow RPC; profile email is immutable here because invite
-- matching trusts it.

drop policy memberships_update on public.memberships;
create policy memberships_update on public.memberships for update to authenticated
  using (public.is_studio_admin(studio_id))
  with check (public.is_studio_admin(studio_id));

create or replace function public.update_my_membership_hours(
  p_studio_id uuid,
  p_working_days int[] default null,
  p_work_start time default null,
  p_work_end time default null
)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_working_days is not null and (cardinality(p_working_days) = 0 or not (p_working_days <@ '{0,1,2,3,4,5,6}')) then
    raise exception 'invalid working days';
  end if;
  if p_work_start is not null and p_work_end is not null and p_work_end <= p_work_start then
    raise exception 'work end must be after work start';
  end if;

  update public.memberships
  set working_days = coalesce(p_working_days, working_days),
      work_start = coalesce(p_work_start, work_start),
      work_end = coalesce(p_work_end, work_end)
  where studio_id = p_studio_id and user_id = auth.uid() and status = 'active';

  if not found then raise exception 'active membership not found'; end if;
end;
$$;

revoke execute on function public.update_my_membership_hours(uuid, int[], time, time) from public;
grant execute on function public.update_my_membership_hours(uuid, int[], time, time) to authenticated;

create or replace function public.guard_profile_email()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and new.email is distinct from old.email then
    raise exception 'email cannot be changed from your profile';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_email before update on public.profiles
  for each row execute function public.guard_profile_email();
