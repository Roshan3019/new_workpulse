-- DayBoard Phase 5: reminders (email now, WhatsApp behind a flag).
-- Outbound only. Events are queued in message_outbox; a secret-protected sender (Supabase Cron -> edge
-- function) claims and delivers them. Unique keys stop duplicates, failed sends retry with backoff, quiet
-- hours move messages to 07:00 studio time, and a reschedule cancels and rebuilds the queued reminders.

-- ------------------------------------------------------------ settings
-- Which channel gets which event, per person and studio. No row means the default below.
create table public.reminder_settings (
  person_id uuid not null references public.profiles (id) on delete cascade,
  studio_id uuid not null references public.studios (id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp')),
  event text not null check (event in (
    'assigned', 'schedule_changed', 'schedule_cancelled', 'morning_schedule',
    'starting_soon', 'due_tomorrow', 'overdue', 'review_requested', 'leave_requested'
  )),
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (person_id, studio_id, channel, event)
);

-- WhatsApp needs an explicit opt-in per person per studio. STOP sets opted_out_at.
create table public.whatsapp_consents (
  person_id uuid not null references public.profiles (id) on delete cascade,
  studio_id uuid not null references public.studios (id) on delete cascade,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  opted_in_at timestamptz not null default now(),
  opted_out_at timestamptz,
  primary key (person_id, studio_id)
);
create index whatsapp_consents_phone_idx on public.whatsapp_consents (phone_e164);

-- ------------------------------------------------------------ outbox
create table public.message_outbox (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp')),
  event text not null check (event in (
    'assigned', 'schedule_changed', 'schedule_cancelled', 'morning_schedule',
    'starting_soon', 'due_tomorrow', 'overdue', 'review_requested', 'leave_requested'
  )),
  dedupe_key text not null,
  task_id uuid references public.tasks (id) on delete cascade,
  unavailability_id uuid references public.unavailability (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'cancelled')),
  attempts int not null default 0,
  max_attempts int not null default 5,
  deliver_after timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  provider_message_id text,
  delivery_status text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One live (queued or sent) message per key. Cancelled and failed rows do not block a rebuild.
create unique index message_outbox_live_key_idx on public.message_outbox (dedupe_key)
  where status in ('queued', 'sent');
create index message_outbox_due_idx on public.message_outbox (next_attempt_at) where status = 'queued';
create index message_outbox_task_idx on public.message_outbox (task_id);
create index message_outbox_provider_idx on public.message_outbox (provider_message_id);

create trigger message_outbox_set_updated_at before update on public.message_outbox
  for each row execute function public.set_updated_at();

alter table public.reminder_settings enable row level security;
alter table public.whatsapp_consents enable row level security;
alter table public.message_outbox enable row level security;

create policy reminder_settings_own on public.reminder_settings for select to authenticated
  using (person_id = auth.uid());
create policy whatsapp_consents_own on public.whatsapp_consents for select to authenticated
  using (person_id = auth.uid());
-- The outbox has no policies: only the service role (sender and webhook) touches it.

revoke all on public.reminder_settings, public.whatsapp_consents, public.message_outbox from public, anon, authenticated;
grant select on public.reminder_settings, public.whatsapp_consents to authenticated;

-- ------------------------------------------------------------ time helpers
create or replace function public._is_quiet(p_ts timestamptz, p_tz text)
returns boolean language sql stable as $$
  select (p_ts at time zone p_tz)::time >= time '22:00' or (p_ts at time zone p_tz)::time < time '07:00';
$$;

-- The next 07:00 local time at or after p_ts (only meaningful during quiet hours).
create or replace function public._next_morning(p_ts timestamptz, p_tz text)
returns timestamptz language plpgsql stable as $$
declare
  v_local timestamp := p_ts at time zone p_tz;
begin
  if v_local::time < time '07:00' then
    return (v_local::date + time '07:00') at time zone p_tz;
  end if;
  return ((v_local::date + 1) + time '07:00') at time zone p_tz;
end;
$$;

-- When a message may be sent: now, or 07:00 local if it falls in quiet hours.
create or replace function public._deliver_after(p_ts timestamptz, p_tz text)
returns timestamptz language sql stable as $$
  select case when public._is_quiet(p_ts, p_tz) then public._next_morning(p_ts, p_tz) else p_ts end;
$$;

-- ------------------------------------------------------------ preferences
-- Defaults: email only, few events. Everything else is opt-in.
create or replace function public._reminder_default(p_channel text, p_event text)
returns boolean language sql immutable as $$
  select p_channel = 'email' and p_event in (
    'assigned', 'schedule_changed', 'schedule_cancelled', 'morning_schedule',
    'review_requested', 'leave_requested'
  );
$$;

-- Whether a person should receive this event on this channel right now.
-- Re-checked at send time, so a STOP or a switched-off setting takes effect immediately.
create or replace function public._reminder_enabled(
  p_person uuid, p_studio uuid, p_channel text, p_event text
) returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_setting boolean;
  v_ok boolean;
begin
  if not exists (
    select 1 from public.memberships m
    where m.user_id = p_person and m.studio_id = p_studio and m.status = 'active'
  ) then
    return false;
  end if;

  select rs.enabled into v_setting from public.reminder_settings rs
  where rs.person_id = p_person and rs.studio_id = p_studio and rs.channel = p_channel and rs.event = p_event;
  v_ok := coalesce(v_setting, public._reminder_default(p_channel, p_event));

  -- Admin-only events never go to members, even if a setting asks for them.
  if p_event in ('review_requested', 'leave_requested') and not exists (
    select 1 from public.memberships m
    where m.user_id = p_person and m.studio_id = p_studio and m.status = 'active' and m.role in ('owner', 'admin')
  ) then
    return false;
  end if;

  if p_channel = 'whatsapp' then
    v_ok := v_ok and exists (
      select 1 from public.whatsapp_consents c
      where c.person_id = p_person and c.studio_id = p_studio
        and c.opted_in_at is not null and c.opted_out_at is null
    );
  end if;
  return coalesce(v_ok, false);
end;
$$;

-- ------------------------------------------------------------ enqueue
create or replace function public._enqueue(
  p_studio uuid, p_recipient uuid, p_channel text, p_event text, p_key text,
  p_task uuid, p_unavailability uuid, p_payload jsonb, p_deliver_after timestamptz
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._reminder_enabled(p_recipient, p_studio, p_channel, p_event) then
    return;
  end if;
  insert into public.message_outbox
    (studio_id, recipient_id, channel, event, dedupe_key, task_id, unavailability_id, payload, deliver_after, next_attempt_at)
  values
    (p_studio, p_recipient, p_channel, p_event, p_key, p_task, p_unavailability, coalesce(p_payload, '{}'), p_deliver_after, p_deliver_after)
  on conflict (dedupe_key) where status in ('queued', 'sent') do nothing;
end;
$$;

-- Enqueue one event for both channels.
create or replace function public._enqueue_both(
  p_studio uuid, p_recipient uuid, p_event text, p_key_base text,
  p_task uuid, p_unavailability uuid, p_payload jsonb, p_deliver_after timestamptz
) returns void language plpgsql security definer set search_path = public as $$
declare ch text;
begin
  foreach ch in array array['email', 'whatsapp'] loop
    perform public._enqueue(p_studio, p_recipient, ch, p_event, p_key_base || ':' || ch,
                            p_task, p_unavailability, p_payload, p_deliver_after);
  end loop;
end;
$$;

-- ------------------------------------------------------------ schedule rebuild
-- Called by _apply_task_schedule after the bookings change. p_old is the bookings before the change:
-- [{p: person, s: start, e: end}, ...]. Queued reminders for the task are cancelled and rebuilt:
-- newly booked people get "assigned", moved people get "schedule_changed", removed people get
-- "schedule_cancelled". Morning digests for the affected people are cancelled so they rebuild.
create or replace function public._reminder_rebuild_schedule(
  p_task uuid, p_actor uuid, p_old jsonb
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_task public.tasks%rowtype;
  v_tz text;
  v_now timestamptz := clock_timestamp();
  v_deliver timestamptz;
  v_block record;
  v_old record;
  v_affected uuid[];
  v_base text;
begin
  select * into v_task from public.tasks where id = p_task;
  if not found then return; end if;
  select timezone into v_tz from public.studios where id = v_task.studio_id;
  v_deliver := public._deliver_after(v_now, v_tz);

  select array_agg(distinct x) into v_affected from (
    select (e->>'p')::uuid as x from jsonb_array_elements(coalesce(p_old, '[]')) e
    union
    select person_id from public.work_blocks where task_id = p_task
  ) affected;

  -- Task-timing reminders for this task are stale now; the scan rebuilds them.
  update public.message_outbox set status = 'cancelled', last_error = 'schedule changed', updated_at = now()
  where task_id = p_task and status = 'queued'
    and event in ('starting_soon', 'due_tomorrow', 'overdue');
  -- Morning digests for the affected people are rebuilt by the next scan.
  update public.message_outbox set status = 'cancelled', last_error = 'schedule changed', updated_at = now()
  where status = 'queued' and event = 'morning_schedule' and recipient_id = any (coalesce(v_affected, '{}'));

  -- People who were booked before and are not now.
  for v_old in
    select (e->>'p')::uuid as person, (e->>'s')::timestamptz as s, (e->>'e')::timestamptz as e
    from jsonb_array_elements(coalesce(p_old, '[]')) e
    where not exists (select 1 from public.work_blocks wb where wb.task_id = p_task and wb.person_id = (e->>'p')::uuid)
  loop
    v_base := 'cancelled:' || p_task || ':' || v_old.person || ':' || extract(epoch from v_old.s)::bigint;
    perform public._enqueue_both(v_task.studio_id, v_old.person, 'schedule_cancelled', v_base,
      p_task, null,
      jsonb_build_object('task_title', v_task.title, 'starts_at', v_old.s, 'ends_at', v_old.e, 'tz', v_tz),
      v_deliver);
  end loop;

  -- People booked now.
  for v_block in select * from public.work_blocks where task_id = p_task loop
    if exists (select 1 from jsonb_array_elements(coalesce(p_old, '[]')) e
               where (e->>'p')::uuid = v_block.person_id) then
      -- Still booked. Only a time change counts.
      if exists (select 1 from jsonb_array_elements(coalesce(p_old, '[]')) e
                 where (e->>'p')::uuid = v_block.person_id
                   and ((e->>'s')::timestamptz <> v_block.starts_at or (e->>'e')::timestamptz <> v_block.ends_at)) then
        v_base := 'changed:' || p_task || ':' || v_block.person_id || ':' || extract(epoch from v_block.starts_at)::bigint
                  || ':' || extract(epoch from v_block.ends_at)::bigint;
            perform public._enqueue_both(v_task.studio_id, v_block.person_id, 'schedule_changed', v_base,
          p_task, null,
          jsonb_build_object('task_title', v_task.title, 'starts_at', v_block.starts_at, 'ends_at', v_block.ends_at, 'tz', v_tz),
          v_deliver);
      end if;
    else
      v_base := 'assigned:' || p_task || ':' || v_block.person_id || ':' || extract(epoch from v_block.starts_at)::bigint;
        perform public._enqueue_both(v_task.studio_id, v_block.person_id, 'assigned', v_base,
        p_task, null,
        jsonb_build_object('task_title', v_task.title, 'starts_at', v_block.starts_at, 'ends_at', v_block.ends_at, 'tz', v_tz),
        v_deliver);
    end if;
  end loop;

  -- Queued booking messages must still match the bookings: an assignment or time change matches only
  -- the exact current time for a person still booked; a cancellation matches only a person no longer booked.
  -- A re-save with the same times keeps what is still pending.
  update public.message_outbox o set status = 'cancelled', last_error = 'schedule changed', updated_at = now()
  where o.task_id = p_task and o.status = 'queued'
    and o.event in ('assigned', 'schedule_changed', 'schedule_cancelled')
    and not (
      case when o.event in ('assigned', 'schedule_changed') then exists (
          select 1 from public.work_blocks wb
          where wb.task_id = p_task and wb.person_id = o.recipient_id
            and wb.starts_at = (o.payload->>'starts_at')::timestamptz
            and wb.ends_at = (o.payload->>'ends_at')::timestamptz)
        else not exists (
          select 1 from public.work_blocks wb
          where wb.task_id = p_task and wb.person_id = o.recipient_id)
      end);
end;
$$;

-- ------------------------------------------------------------ _apply_task_schedule (Phase 3, now with reminders)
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
  v_old jsonb;
begin
  select * into v_task from public.tasks where id = p_task_id;
  if not found then raise exception 'Task not found.'; end if;

  v_ids := coalesce(array(select distinct unnest(p_person_ids)), '{}');
  perform set_config('dayboard.schedule', 'on', true);

  select coalesce(jsonb_agg(jsonb_build_object('p', person_id, 's', starts_at, 'e', ends_at)), '[]'::jsonb)
  into v_old from public.work_blocks where task_id = p_task_id;

  delete from public.work_blocks where task_id = p_task_id;
  update public.tasks set assignee_ids = v_ids where id = p_task_id;

  if cardinality(v_ids) = 0 then
    insert into public.task_activity (studio_id, task_id, actor_id, text)
    values (v_task.studio_id, p_task_id, auth.uid(), 'Booking cancelled');
    perform public._reminder_rebuild_schedule(p_task_id, auth.uid(), v_old);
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

  perform public._reminder_rebuild_schedule(p_task_id, auth.uid(), v_old);
end;
$$;

revoke execute on function public._apply_task_schedule(uuid, uuid[], timestamptz, timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------ task and leave triggers
-- Review requested: tell the admins (not the person who sent it).
create or replace function public._tasks_reminders_after_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_tz text;
  v_admin uuid;
  v_name text;
begin
  select timezone into v_tz from public.studios where id = new.studio_id;

  if new.status = 'in_review' and old.status is distinct from 'in_review' then
    select coalesce(nullif(display_name, ''), email) into v_name from public.profiles where id = auth.uid();
    for v_admin in select unnest(public._studio_admin_ids(new.studio_id)) loop
      if v_admin is distinct from auth.uid() then
        perform public._enqueue_both(new.studio_id, v_admin, 'review_requested',
          'review:' || new.id || ':' || extract(epoch from clock_timestamp())::bigint || ':' || v_admin,
          new.id, null,
          jsonb_build_object('task_title', new.title, 'person_name', coalesce(v_name, ''), 'tz', v_tz),
          public._deliver_after(clock_timestamp(), v_tz));
      end if;
    end loop;
  end if;

  -- Done, or the due time moved: queued task reminders no longer apply. The next scan rebuilds them.
  if (new.status = 'done' and old.status is distinct from 'done')
     or new.due_at is distinct from old.due_at then
    update public.message_outbox set status = 'cancelled', last_error = 'task changed', updated_at = now()
    where task_id = new.id and status = 'queued'
      and event in ('starting_soon', 'due_tomorrow', 'overdue');
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_reminders_after_update on public.tasks;
create trigger tasks_reminders_after_update after update on public.tasks
  for each row execute function public._tasks_reminders_after_update();

-- Leave filed by a member: tell the admins.
create or replace function public._unavailability_reminders_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_tz text;
  v_admin uuid;
  v_name text;
begin
  if new.kind <> 'leave' or new.approval <> 'pending' then return new; end if;
  select timezone into v_tz from public.studios where id = new.studio_id;
  select coalesce(nullif(display_name, ''), email) into v_name from public.profiles where id = new.person_id;
  for v_admin in select unnest(public._studio_admin_ids(new.studio_id)) loop
    if v_admin is distinct from new.person_id then
      perform public._enqueue_both(new.studio_id, v_admin, 'leave_requested',
        'leave:' || new.id || ':' || v_admin,
        null, new.id,
        jsonb_build_object('person_name', coalesce(v_name, ''), 'starts_at', new.starts_at,
                           'ends_at', new.ends_at, 'note', coalesce(new.note, ''), 'tz', v_tz),
        public._deliver_after(clock_timestamp(), v_tz));
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists unavailability_reminders_after_insert on public.unavailability;
create trigger unavailability_reminders_after_insert after insert on public.unavailability
  for each row execute function public._unavailability_reminders_after_insert();

-- ------------------------------------------------------------ scan (called every 5 minutes)
-- Starting soon: a booking starts within 15 minutes. Skipped in quiet hours (too late to matter).
-- Due tomorrow and overdue: once a day per person and task. Morning schedule: once a day, 07:00 to 12:00.
-- Daily events are not sent in quiet hours; they wait for the next scan outside them.
create or replace function public.enqueue_due_reminders(p_now timestamptz default now())
returns void language plpgsql security definer set search_path = public as $$
declare
  s record;
  v_today date;
  v_local time;
  v_quiet boolean;
begin
  for s in select id, timezone from public.studios loop
    v_today := (p_now at time zone s.timezone)::date;
    v_local := (p_now at time zone s.timezone)::time;
    v_quiet := public._is_quiet(p_now, s.timezone);

    if not v_quiet then
      -- Starting soon (each booking, once per start time).
      perform public._enqueue_both(s.id, wb.person_id, 'starting_soon',
        'soon:' || wb.id || ':' || extract(epoch from wb.starts_at)::bigint,
        wb.task_id, null,
        jsonb_build_object('task_title', t.title, 'starts_at', wb.starts_at, 'ends_at', wb.ends_at, 'tz', s.timezone),
        p_now)
      from public.work_blocks wb join public.tasks t on t.id = wb.task_id
      where wb.studio_id = s.id and t.status <> 'done'
        and wb.starts_at > p_now and wb.starts_at <= p_now + interval '15 minutes';
    end if;

    if not v_quiet then
      -- Due tomorrow (local date).
      perform public._enqueue_both(s.id, a.person_id, 'due_tomorrow',
        'due_tomorrow:' || t.id || ':' || a.person_id || ':' || extract(epoch from t.due_at)::bigint,
        t.id, null,
        jsonb_build_object('task_title', t.title, 'due_at', t.due_at, 'tz', s.timezone),
        p_now)
      from public.tasks t
      cross join lateral unnest(t.assignee_ids) as a(person_id)
      where t.studio_id = s.id and t.status <> 'done' and t.due_at is not null
        and (t.due_at at time zone s.timezone)::date = v_today + 1;

      -- Overdue (once per local day).
      perform public._enqueue_both(s.id, a.person_id, 'overdue',
        'overdue:' || t.id || ':' || a.person_id || ':' || v_today::text,
        t.id, null,
        jsonb_build_object('task_title', t.title, 'due_at', t.due_at, 'tz', s.timezone),
        p_now)
      from public.tasks t
      cross join lateral unnest(t.assignee_ids) as a(person_id)
      where t.studio_id = s.id and t.status <> 'done' and t.due_at is not null
        and t.due_at < p_now;
    end if;

    -- Morning schedule: today's bookings, once per person per local day, 07:00 to 12:00, not on holidays.
    if v_local >= time '07:00' and v_local < time '12:00'
       and not exists (select 1 from public.holidays h where h.studio_id = s.id and h.date = v_today) then
      perform public._enqueue_both(s.id, d.person_id, 'morning_schedule',
        'morning:' || d.person_id || ':' || v_today::text,
        null, null,
        jsonb_build_object('tz', s.timezone, 'date', v_today,
          'blocks', d.blocks),
        public._deliver_after(p_now, s.timezone))
      from (
        select wb.person_id,
               jsonb_agg(jsonb_build_object('task_title', t.title, 'starts_at', wb.starts_at, 'ends_at', wb.ends_at)
                         order by wb.starts_at) as blocks
        from public.work_blocks wb join public.tasks t on t.id = wb.task_id
        where wb.studio_id = s.id and t.status <> 'done'
          and (wb.starts_at at time zone s.timezone)::date = v_today
        group by wb.person_id
      ) d;
    end if;
  end loop;

end;
$$;

-- ------------------------------------------------------------ sender queue
-- Claims due messages for the sender. Messages that are no longer allowed (switched off, STOP, left the
-- studio) are cancelled here, not sent.
create or replace function public.claim_outbox(p_limit int, p_channels text[])
returns setof public.message_outbox language plpgsql security definer set search_path = public as $$
begin
  update public.message_outbox o
  set status = 'cancelled', last_error = 'no longer allowed', updated_at = now()
  where o.status = 'queued' and o.next_attempt_at <= now()
    and o.channel = any (p_channels)
    and not public._reminder_enabled(o.recipient_id, o.studio_id, o.channel, o.event);

  return query
  update public.message_outbox o
  set attempts = o.attempts + 1, locked_until = now() + interval '5 minutes', updated_at = now()
  where o.id in (
    select m.id from public.message_outbox m
    where m.status = 'queued' and m.next_attempt_at <= now() and m.deliver_after <= now()
      and (m.locked_until is null or m.locked_until < now())
      and m.channel = any (p_channels)
    order by m.next_attempt_at
    limit p_limit
    for update skip locked
  )
  returning o.*;
end;
$$;

-- Records the result of one send. Failures retry with backoff (2, 4, 8 ... minutes, capped at 4 hours)
-- until max_attempts, then the message is marked failed.
create or replace function public.mark_outbox_result(
  p_id uuid, p_ok boolean, p_provider_id text, p_error text
) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.message_outbox m
  set status = case
        when p_ok then 'sent'
        when m.attempts >= m.max_attempts then 'failed'
        else 'queued' end,
      next_attempt_at = case
        when p_ok or m.attempts >= m.max_attempts then m.next_attempt_at
        else now() + make_interval(mins => least(power(2, m.attempts)::int, 240)) end,
      locked_until = null,
      provider_message_id = coalesce(p_provider_id, m.provider_message_id),
      last_error = case when p_ok then null else left(coalesce(p_error, 'unknown error'), 500) end,
      sent_at = case when p_ok then now() else m.sent_at end
  where m.id = p_id;
end;
$$;

-- ------------------------------------------------------------ consent and STOP
-- A person opts in to WhatsApp for one studio with their phone number.
create or replace function public.whatsapp_opt_in(p_studio uuid, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  if not exists (select 1 from public.memberships where studio_id = p_studio and user_id = auth.uid() and status = 'active') then
    raise exception 'You are not a member of this studio.';
  end if;
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Enter the number with the country code, like +919876543210.';
  end if;
  insert into public.whatsapp_consents (person_id, studio_id, phone_e164, opted_in_at, opted_out_at)
  values (auth.uid(), p_studio, p_phone, now(), null)
  on conflict (person_id, studio_id)
  do update set phone_e164 = excluded.phone_e164, opted_in_at = now(), opted_out_at = null;
end;
$$;

-- The person opts out in the app. Queued WhatsApp messages for them are cancelled.
create or replace function public.whatsapp_opt_out(p_studio uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  update public.whatsapp_consents set opted_out_at = now()
  where person_id = auth.uid() and studio_id = p_studio and opted_out_at is null;
  update public.message_outbox set status = 'cancelled', last_error = 'opted out', updated_at = now()
  where recipient_id = auth.uid() and studio_id = p_studio and channel = 'whatsapp' and status = 'queued';
end;
$$;

-- STOP from WhatsApp (verified webhook only, service role). Opts the number out everywhere.
create or replace function public.whatsapp_stop(p_phone text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  update public.whatsapp_consents set opted_out_at = now()
  where phone_e164 = p_phone and opted_out_at is null;
  get diagnostics v_n = row_count;
  update public.message_outbox m set status = 'cancelled', last_error = 'STOP received', updated_at = now()
  where m.channel = 'whatsapp' and m.status = 'queued'
    and exists (select 1 from public.whatsapp_consents c
                where c.person_id = m.recipient_id and c.studio_id = m.studio_id and c.phone_e164 = p_phone);
  return v_n;
end;
$$;

-- Delivery status from the verified WhatsApp webhook. Statuses only move forward.
create or replace function public.record_whatsapp_status(p_provider_id text, p_status text, p_error text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_rank int;
begin
  if p_status not in ('sent', 'delivered', 'read', 'failed') then return; end if;
  v_rank := case p_status when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 else 4 end;
  update public.message_outbox m
  set delivery_status = p_status,
      last_error = case when p_status = 'failed' then left(coalesce(p_error, 'failed'), 500) else m.last_error end
  where m.provider_message_id = p_provider_id
    and (m.delivery_status is null
         or (case m.delivery_status when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 else 4 end) < v_rank);
end;
$$;

-- ------------------------------------------------------------ settings RPC
create or replace function public.set_reminder_setting(
  p_studio uuid, p_channel text, p_event text, p_enabled boolean
) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  if not exists (select 1 from public.memberships where studio_id = p_studio and user_id = auth.uid() and status = 'active') then
    raise exception 'You are not a member of this studio.';
  end if;
  insert into public.reminder_settings (person_id, studio_id, channel, event, enabled, updated_at)
  values (auth.uid(), p_studio, p_channel, p_event, p_enabled, now())
  on conflict (person_id, studio_id, channel, event)
  do update set enabled = excluded.enabled, updated_at = now();
end;
$$;

-- ------------------------------------------------------------ grants
revoke execute on function public._is_quiet(timestamptz, text) from public, anon, authenticated;
revoke execute on function public._next_morning(timestamptz, text) from public, anon, authenticated;
revoke execute on function public._deliver_after(timestamptz, text) from public, anon, authenticated;
revoke execute on function public._reminder_default(text, text) from public, anon, authenticated;
revoke execute on function public._reminder_enabled(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public._enqueue(uuid, uuid, text, text, text, uuid, uuid, jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public._enqueue_both(uuid, uuid, text, text, uuid, uuid, jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public._reminder_rebuild_schedule(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public._tasks_reminders_after_update() from public, anon, authenticated;
revoke execute on function public._unavailability_reminders_after_insert() from public, anon, authenticated;
revoke execute on function public.enqueue_due_reminders(timestamptz) from public, anon, authenticated;
revoke execute on function public.claim_outbox(int, text[]) from public, anon, authenticated;
revoke execute on function public.mark_outbox_result(uuid, boolean, text, text) from public, anon, authenticated;
revoke execute on function public.whatsapp_stop(text) from public, anon, authenticated;
revoke execute on function public.record_whatsapp_status(text, text, text) from public, anon, authenticated;

grant execute on function public.enqueue_due_reminders(timestamptz) to service_role;
grant execute on function public.claim_outbox(int, text[]) to service_role;
grant execute on function public.mark_outbox_result(uuid, boolean, text, text) to service_role;
grant execute on function public.whatsapp_stop(text) to service_role;
grant execute on function public.record_whatsapp_status(text, text, text) to service_role;

revoke execute on function public.whatsapp_opt_in(uuid, text) from public, anon;
revoke execute on function public.whatsapp_opt_out(uuid) from public, anon;
revoke execute on function public.set_reminder_setting(uuid, text, text, boolean) from public, anon;
grant execute on function public.whatsapp_opt_in(uuid, text) to authenticated;
grant execute on function public.whatsapp_opt_out(uuid) to authenticated;
grant execute on function public.set_reminder_setting(uuid, text, text, boolean) to authenticated;
