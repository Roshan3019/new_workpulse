-- DayBoard Phase 2: let an invited person see which studio invited them
-- before accepting (RLS hides the studio row until membership exists).

create or replace function public.invite_preview(p_invite_id uuid)
returns table (studio_name text, role text)
language sql security definer set search_path = public as $$
  select s.name, i.role
  from public.invites i
  join public.studios s on s.id = i.studio_id
  where i.id = p_invite_id
    and i.status = 'pending'
    and lower(i.email) = lower(public.my_email());
$$;

revoke execute on function public.invite_preview(uuid) from public;
grant execute on function public.invite_preview(uuid) to authenticated;
