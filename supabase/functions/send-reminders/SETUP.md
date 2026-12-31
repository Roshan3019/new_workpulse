# Reminder sender: setup

Not run yet. These steps need the Resend key and a verified sending domain, and the production migration needs approval first.

## 1. Secrets (Supabase project secrets, never in git)

| Name | Value |
| --- | --- |
| `REMINDER_CRON_SECRET` | A long random string. Also stored in Vault (step 3). |
| `RESEND_API_KEY` | Resend API key. |
| `REMINDER_FROM` | `DayBoard <reminders@your-domain>`. The domain must be verified in Resend. |
| `WHATSAPP_ENABLED` | Leave unset (off) until WhatsApp credentials exist. |

## 2. Deploy the function

    supabase functions deploy send-reminders --no-verify-jwt

`--no-verify-jwt` is intentional: the function checks the `x-reminder-secret` header itself.

## 3. Store the secret in Vault and schedule the job

Run in the SQL editor, with the same secret value as step 1:

    select vault.create_secret('<REMINDER_CRON_SECRET value>', 'reminder_cron_secret');

    select cron.schedule(
      'send-reminders',
      '*/5 * * * *',
      $$
      select net.http_post(
        url := 'https://aonldoigthreotjydomx.supabase.co/functions/v1/send-reminders',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-reminder-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret')
        ),
        body := '{}'::jsonb
      );
      $$
    );

## 4. WhatsApp (later, behind the flag)

Set `WHATSAPP_ENABLED=true`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` (function secrets), and `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY` (Next.js server env). Create and get approval for the templates named in `supabase/functions/_shared/reminders/messages.ts` (`WHATSAPP_TEMPLATES`). Point the Meta webhook at `/api/whatsapp/webhook`.

## Checks

- `select * from cron.job_run_details order by start_time desc limit 5;` shows the 5-minute runs.
- `select status, count(*) from message_outbox group by status;` shows the queue.
