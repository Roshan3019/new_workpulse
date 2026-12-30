-- DayBoard Phase 5: reminders tests.
-- One transaction that rolls back. Each check raises if it fails.
-- Covers: assign, reschedule (rebuild), cancel, duplicates, quiet hours, retry and backoff,
-- opt-in, opt-out and STOP, email preferences, admin-only events, and delivery status.

begin;

create or replace function pg_temp.check(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAILED: %', p_msg; end if;
end;
$$;

-- ------------------------------------------------------------ fixtures
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('ea000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated','p5-owner@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Owner"}'::jsonb, now(), now()),
  ('ea000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated','p5-member@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Member"}'::jsonb, now(), now()),
  ('ea000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated','p5-second@test.local', crypt('TestPass123!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Second"}'::jsonb, now(), now());

insert into public.studios (id, name, join_code, created_by) values
  ('eb000000-0000-0000-0000-000000000001', 'Reminder Studio', 'RMNDR1', 'ea000000-0000-0000-0000-000000000001');

insert into public.memberships (studio_id, user_id, role, status) values
  ('eb000000-0000-0000-0000-000000000001', 'ea000000-0000-0000-0000-000000000001', 'owner', 'active'),
  ('eb000000-0000-0000-0000-000000000001', 'ea000000-0000-0000-0000-000000000002', 'member', 'active'),
  ('eb000000-0000-0000-0000-000000000001', 'ea000000-0000-0000-0000-000000000003', 'member', 'active');

insert into public.tasks (id, studio_id, title, notes, status, needs_review, created_by, assignee_ids) values
  ('ec000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-000000000001', 'Logo draft', '', 'pending', true, 'ea000000-0000-0000-0000-000000000001', '{}'),
  ('ec000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-000000000001', 'Website copy', '', 'pending', false, 'ea000000-0000-0000-0000-000000000001', '{}');

select set_config('request.jwt.claims', '{"sub":"ea000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- ------------------------------------------------------------ assign
select public.set_task_schedule('ec000000-0000-0000-0000-000000000001', array['ea000000-0000-0000-0000-000000000002']::uuid[],
  '2027-01-04 11:00:00+05:30', '2027-01-04 12:00:00+05:30');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000001' and event = 'assigned'
    and recipient_id = 'ea000000-0000-0000-0000-000000000002' and channel = 'email' and status = 'queued';
  perform pg_temp.check(n = 1, format('assign: expected 1 queued email, got %s', n));

  select count(*) into n from public.message_outbox where channel = 'whatsapp';
  perform pg_temp.check(n = 0, format('assign: no WhatsApp without consent, got %s', n));
end $$;

-- ------------------------------------------------------------ reschedule rebuilds (no duplicate, no stale)
select public.set_task_schedule('ec000000-0000-0000-0000-000000000001', array['ea000000-0000-0000-0000-000000000002']::uuid[],
  '2027-01-04 14:00:00+05:30', '2027-01-04 15:00:00+05:30');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000001' and event = 'assigned' and status = 'queued';
  perform pg_temp.check(n = 0, format('reschedule: stale assigned must be cancelled, queued=%s', n));

  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000001' and event = 'schedule_changed' and status = 'queued';
  perform pg_temp.check(n = 1, format('reschedule: expected 1 queued time change, got %s', n));
end $$;

-- Saving the same time again must not drop the pending message or add a second one.
select public.set_task_schedule('ec000000-0000-0000-0000-000000000001', array['ea000000-0000-0000-0000-000000000002']::uuid[],
  '2027-01-04 14:00:00+05:30', '2027-01-04 15:00:00+05:30');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000001' and event = 'schedule_changed' and status = 'queued';
  perform pg_temp.check(n = 1, format('re-save same time: expected still 1 queued, got %s', n));
end $$;

-- Reassign: the member is removed and the second person is booked.
select public.set_task_schedule('ec000000-0000-0000-0000-000000000001', array['ea000000-0000-0000-0000-000000000003']::uuid[],
  '2027-01-04 14:00:00+05:30', '2027-01-04 15:00:00+05:30');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000001' and event = 'schedule_cancelled'
    and recipient_id = 'ea000000-0000-0000-0000-000000000002' and status = 'queued';
  perform pg_temp.check(n = 1, format('reassign: removed member gets a cancellation, got %s', n));

  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000001' and event = 'assigned'
    and recipient_id = 'ea000000-0000-0000-0000-000000000003' and status = 'queued';
  perform pg_temp.check(n = 1, format('reassign: new person gets an assignment, got %s', n));

  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000001' and event = 'schedule_changed' and status = 'queued';
  perform pg_temp.check(n = 0, format('reassign: old time-change must be cancelled, got %s', n));
end $$;

-- Clear the booking entirely: the remaining person gets a cancellation.
select public.clear_task_schedule('ec000000-0000-0000-0000-000000000001');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000001' and event = 'schedule_cancelled'
    and recipient_id = 'ea000000-0000-0000-0000-000000000003' and status = 'queued';
  perform pg_temp.check(n = 1, format('clear: expected a cancellation for the booked person, got %s', n));
end $$;

-- ------------------------------------------------------------ quiet hours
do $$
begin
  perform pg_temp.check(public._deliver_after('2027-01-04 23:30:00+05:30', 'Asia/Kolkata') = '2027-01-05 07:00:00+05:30',
    'quiet: 23:30 waits until 07:00 the next morning');
  perform pg_temp.check(public._deliver_after('2027-01-04 06:00:00+05:30', 'Asia/Kolkata') = '2027-01-04 07:00:00+05:30',
    'quiet: 06:00 waits until 07:00 the same morning');
  perform pg_temp.check(public._deliver_after('2027-01-04 10:00:00+05:30', 'Asia/Kolkata') = '2027-01-04 10:00:00+05:30',
    'quiet: daytime is sent at once');
  perform pg_temp.check(public._is_quiet('2027-01-04 21:59:00+05:30', 'Asia/Kolkata') = false, 'quiet: 21:59 is not quiet');
  perform pg_temp.check(public._is_quiet('2027-01-04 22:00:00+05:30', 'Asia/Kolkata') = true, 'quiet: 22:00 is quiet');
end $$;

-- ------------------------------------------------------------ scan: duplicates and starting soon
-- A second person gets a booking at 11:00 today, with starting-soon turned on.
select public.set_task_schedule('ec000000-0000-0000-0000-000000000002', array['ea000000-0000-0000-0000-000000000003']::uuid[],
  '2027-01-04 11:00:00+05:30', '2027-01-04 12:00:00+05:30');

select set_config('request.jwt.claims', '{"sub":"ea000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select public.set_reminder_setting('eb000000-0000-0000-0000-000000000001', 'email', 'starting_soon', true);
select public.set_reminder_setting('eb000000-0000-0000-0000-000000000001', 'email', 'morning_schedule', true);

select public.enqueue_due_reminders('2027-01-04 10:50:00+05:30');
select public.enqueue_due_reminders('2027-01-04 10:50:00+05:30');
select public.enqueue_due_reminders('2027-01-04 10:55:00+05:30');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where recipient_id = 'ea000000-0000-0000-0000-000000000003' and event = 'starting_soon' and channel = 'email' and status = 'queued';
  perform pg_temp.check(n = 1, format('scan: starting soon must not duplicate, got %s', n));

  select count(*) into n from public.message_outbox
  where recipient_id = 'ea000000-0000-0000-0000-000000000003' and event = 'morning_schedule' and status = 'queued';
  perform pg_temp.check(n = 1, format('scan: morning digest must not duplicate, got %s', n));
end $$;

-- A starting-soon message does not go out in quiet hours.
select public.enqueue_due_reminders('2027-01-04 23:00:00+05:30');
do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where event = 'starting_soon' and status = 'queued' and deliver_after > '2027-01-04 23:00:00+05:30';
  perform pg_temp.check(n = 0, 'scan: no starting-soon queued during quiet hours');
end $$;

-- ------------------------------------------------------------ WhatsApp opt-in, opt-out, STOP
select public.whatsapp_opt_in('eb000000-0000-0000-0000-000000000001', '+919876543210');
select public.set_reminder_setting('eb000000-0000-0000-0000-000000000001', 'whatsapp', 'starting_soon', true);
select public.enqueue_due_reminders('2027-01-04 10:50:00+05:30');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where recipient_id = 'ea000000-0000-0000-0000-000000000003' and event = 'starting_soon' and channel = 'whatsapp' and status = 'queued';
  perform pg_temp.check(n = 1, format('opt-in: expected a WhatsApp reminder, got %s', n));
end $$;

select public.whatsapp_opt_out('eb000000-0000-0000-0000-000000000001');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where recipient_id = 'ea000000-0000-0000-0000-000000000003' and channel = 'whatsapp' and status = 'queued';
  perform pg_temp.check(n = 0, format('opt-out: queued WhatsApp must be cancelled, got %s', n));
end $$;

-- Opting out does not block a fresh scan from the email channel.
select public.enqueue_due_reminders('2027-01-04 10:50:00+05:30');
do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where recipient_id = 'ea000000-0000-0000-0000-000000000003' and channel = 'whatsapp' and status = 'queued';
  perform pg_temp.check(n = 0, format('opt-out: no new WhatsApp after opting out, got %s', n));
end $$;

-- Opt back in, then STOP from the webhook: the number is opted out everywhere and queued messages are cancelled.
select public.whatsapp_opt_in('eb000000-0000-0000-0000-000000000001', '+919876543210');
select public.enqueue_due_reminders('2027-01-04 10:50:00+05:30');
select set_config('request.jwt.claims', '', true);

do $$
declare n int;
begin
  select public.whatsapp_stop('+919876543210') into n;
  perform pg_temp.check(n = 1, format('STOP: expected 1 consent opted out, got %s', n));
  select count(*) into n from public.message_outbox where channel = 'whatsapp' and status = 'queued';
  perform pg_temp.check(n = 0, format('STOP: no WhatsApp left queued, got %s', n));
end $$;

-- ------------------------------------------------------------ claim, retry, backoff
do $$
declare
  v_row public.message_outbox%rowtype;
  v_again int := 0;
  n int;
begin
  -- The clock here is real time, which may fall in quiet hours. Make the queued rows due now.
  update public.message_outbox set deliver_after = now(), next_attempt_at = now() where status = 'queued';

  -- Claim one due email. It is locked, so a second claim gets nothing.
  select * into v_row from public.claim_outbox(1, array['email']) limit 1;
  perform pg_temp.check(v_row.id is not null, 'claim: expected one due email');
  perform pg_temp.check(v_row.attempts = 1, format('claim: attempts is 1, got %s', v_row.attempts));
  select count(*) into n from public.claim_outbox(10, array['email']) where id = v_row.id;
  perform pg_temp.check(n = 0, 'claim: a locked message is not claimed twice');

  -- Failure schedules a retry in the future with backoff.
  perform public.mark_outbox_result(v_row.id, false, null, 'provider 500');
  select * into v_row from public.message_outbox where id = v_row.id;
  perform pg_temp.check(v_row.status = 'queued', 'retry: failed send stays queued');
  perform pg_temp.check(v_row.next_attempt_at > now(), 'retry: next attempt is in the future');
  perform pg_temp.check(v_row.last_error = 'provider 500', 'retry: error is recorded');

  -- Not claimable until its time comes.
  select count(*) into n from public.claim_outbox(10, array['email']) where id = v_row.id;
  perform pg_temp.check(n = 0, 'retry: not claimed before the backoff ends');

  -- Keep failing until the limit: the message ends failed.
  loop
    update public.message_outbox set next_attempt_at = now(), locked_until = null where id = v_row.id;
    perform 1 from public.claim_outbox(10, array['email']) where id = v_row.id;
    perform public.mark_outbox_result(v_row.id, false, null, 'still failing');
    select * into v_row from public.message_outbox where id = v_row.id;
    v_again := v_again + 1;
    exit when v_row.status <> 'queued' or v_again > 10;
  end loop;
  perform pg_temp.check(v_row.status = 'failed', format('retry: ends failed after max attempts, status=%s', v_row.status));
  perform pg_temp.check(v_row.attempts = v_row.max_attempts, format('retry: attempts reached the limit, got %s', v_row.attempts));
end $$;

-- A successful send is final and cannot be sent again by a later scan with the same key.
do $$
declare
  v_row public.message_outbox%rowtype;
  n int;
begin
  select * into v_row from public.message_outbox where channel = 'email' and status = 'queued' and event = 'morning_schedule' limit 1;
  perform pg_temp.check(v_row.id is not null, 'sent: a morning digest is queued to send');
  update public.message_outbox set next_attempt_at = now() where id = v_row.id;
  perform public.mark_outbox_result(v_row.id, true, 'resend_test_1', null);
  select * into v_row from public.message_outbox where id = v_row.id;
  perform pg_temp.check(v_row.status = 'sent' and v_row.provider_message_id = 'resend_test_1', 'sent: marked sent with the provider id');

  perform public._enqueue('eb000000-0000-0000-0000-000000000001', 'ea000000-0000-0000-0000-000000000003', 'email',
    'morning_schedule', v_row.dedupe_key, null, null, '{}'::jsonb, now());
  select count(*) into n from public.message_outbox where dedupe_key = v_row.dedupe_key;
  perform pg_temp.check(n = 1, format('sent: the same key is never queued twice, got %s', n));
end $$;

-- ------------------------------------------------------------ delivery status (verified webhook only)
do $$
declare
  v_id uuid;
  v_status text;
begin
  update public.message_outbox set provider_message_id = 'wamid.test1', channel = 'email'
  where id = (select id from public.message_outbox where event = 'assigned' limit 1)
  returning id into v_id;
  perform public.record_whatsapp_status('wamid.test1', 'read', null);
  perform public.record_whatsapp_status('wamid.test1', 'delivered', null);
  select delivery_status into v_status from public.message_outbox where id = v_id;
  perform pg_temp.check(v_status = 'read', format('status: read must not go back to delivered, got %s', v_status));
end $$;

-- ------------------------------------------------------------ review and leave go to admins only
select set_config('request.jwt.claims', '{"sub":"ea000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
insert into public.tasks (id, studio_id, title, notes, status, needs_review, created_by, assignee_ids) values
  ('ec000000-0000-0000-0000-000000000003', 'eb000000-0000-0000-0000-000000000001', 'Review me', '', 'in_progress', true,
   'ea000000-0000-0000-0000-000000000001', array['ea000000-0000-0000-0000-000000000002']::uuid[]);
update public.tasks set status = 'in_review' where id = 'ec000000-0000-0000-0000-000000000003';

insert into public.unavailability (id, studio_id, person_id, kind, starts_at, ends_at, approval, note)
values ('ed000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-000000000001', 'ea000000-0000-0000-0000-000000000002',
        'leave', '2027-01-06 10:00:00+05:30', '2027-01-06 18:00:00+05:30', 'pending', 'Family');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where event = 'review_requested' and recipient_id = 'ea000000-0000-0000-0000-000000000001' and status = 'queued';
  perform pg_temp.check(n = 1, format('review: admin gets one email (no WhatsApp consent), got %s', n));

  select count(*) into n from public.message_outbox
  where event = 'review_requested' and recipient_id = 'ea000000-0000-0000-0000-000000000002';
  perform pg_temp.check(n = 0, 'review: the member who sent it is not notified');

  select count(*) into n from public.message_outbox
  where event = 'leave_requested' and recipient_id = 'ea000000-0000-0000-0000-000000000001' and channel = 'email' and status = 'queued';
  perform pg_temp.check(n = 1, format('leave: admin gets the email, got %s', n));

  select count(*) into n from public.message_outbox
  where event = 'leave_requested' and recipient_id = 'ea000000-0000-0000-0000-000000000002';
  perform pg_temp.check(n = 0, 'leave: the member is not notified of their own request');
end $$;

-- Members cannot switch on admin-only events.
select public.set_reminder_setting('eb000000-0000-0000-0000-000000000001', 'email', 'review_requested', true);
do $$
begin
  perform pg_temp.check(public._reminder_enabled('ea000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-000000000001', 'email', 'review_requested') = false,
    'admin-only: a member cannot receive review requests');
end $$;

-- ------------------------------------------------------------ preferences
select set_config('request.jwt.claims', '{"sub":"ea000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select public.set_reminder_setting('eb000000-0000-0000-0000-000000000001', 'email', 'assigned', false);
select set_config('request.jwt.claims', '{"sub":"ea000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.set_task_schedule('ec000000-0000-0000-0000-000000000002', array['ea000000-0000-0000-0000-000000000003']::uuid[],
  '2027-01-05 10:00:00+05:30', '2027-01-05 11:00:00+05:30');

do $$
declare n int;
begin
  select count(*) into n from public.message_outbox
  where task_id = 'ec000000-0000-0000-0000-000000000002' and event = 'assigned' and recipient_id = 'ea000000-0000-0000-0000-000000000003'
    and status = 'queued' and payload->>'starts_at' like '2027-01-05%';
  perform pg_temp.check(n = 0, format('prefs: switched-off assignment email is not queued, got %s', n));
end $$;

-- ------------------------------------------------------------ access
do $$
begin
  perform pg_temp.check(has_table_privilege('authenticated', 'public.message_outbox', 'select') = false,
    'access: members cannot read the outbox directly');
  perform pg_temp.check(has_table_privilege('authenticated', 'public.reminder_settings', 'select') = true,
    'access: members can read their own settings');
  perform pg_temp.check(has_table_privilege('anon', 'public.whatsapp_consents', 'select') = false,
    'access: anonymous users cannot read consents');
end $$;

select 'PHASE5_REMINDER_TESTS_PASSED_INSIDE_TRANSACTION' as result;

rollback;
