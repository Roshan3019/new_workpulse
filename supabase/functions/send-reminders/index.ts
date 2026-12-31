// Reminder sender. Called every 5 minutes by Supabase Cron (via pg_net) with a secret header.
// 1. Queues the time-based events (starting soon, due tomorrow, overdue, morning schedule).
// 2. Claims due messages from message_outbox and sends them.
// 3. Records each result. Failures retry with backoff inside the database.
//
// Secrets (Supabase project secrets, never in git):
//   REMINDER_CRON_SECRET     shared with the cron job; required header x-reminder-secret
//   REMINDER_SENDING         must be "true" to send anything (kill switch)
//   RESEND_API_KEY           email provider key
//   REMINDER_FROM            "DayBoard <reminders@your-domain>" (must be a verified sender)
//   WHATSAPP_ENABLED         "true" turns the WhatsApp channel on; anything else keeps it off
//   WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN   Cloud API credentials (only when enabled)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  renderReminder,
  whatsappParams,
  WHATSAPP_TEMPLATES,
  type ReminderEvent,
} from "../_shared/reminders/messages.ts";

const BATCH = 50;

function sameSecret(given: string | null, expected: string): boolean {
  if (!given || !expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

type Row = {
  id: string;
  studio_id: string;
  recipient_id: string;
  channel: "email" | "whatsapp";
  event: ReminderEvent;
  payload: Record<string, unknown>;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });

  const secret = Deno.env.get("REMINDER_CRON_SECRET") ?? "";
  if (!sameSecret(req.headers.get("x-reminder-secret"), secret)) {
    return new Response("forbidden", { status: 403 });
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Kill switch: nothing is sent until REMINDER_SENDING is "true". The queue still fills.
  if (Deno.env.get("REMINDER_SENDING") !== "true") {
    return Response.json({ paused: true, claimed: 0, sent: 0, failed: 0 });
  }

  const whatsappOn = Deno.env.get("WHATSAPP_ENABLED") === "true";
  const channels = whatsappOn ? ["email", "whatsapp"] : ["email"];

  const queued = await sb.rpc("enqueue_due_reminders", { p_now: new Date().toISOString() });
  if (queued.error) return new Response(`scan failed: ${queued.error.message}`, { status: 500 });

  const claimed = await sb.rpc("claim_outbox", { p_limit: BATCH, p_channels: channels });
  if (claimed.error) return new Response(`claim failed: ${claimed.error.message}`, { status: 500 });

  const rows = (claimed.data ?? []) as Row[];
  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    const { data: studio } = await sb.from("studios").select("timezone").eq("id", row.studio_id).single();
    const tz = studio?.timezone ?? "Asia/Kolkata";
    let ok = false;
    let providerId: string | null = null;
    let error: string | null = null;

    try {
      if (row.channel === "email") {
        const { data: profile } = await sb.from("profiles").select("email, display_name").eq("id", row.recipient_id).single();
        if (!profile?.email) throw new Error("no email address");
        const msg = renderReminder(row.event, row.payload, tz);
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
            "Content-Type": "application/json",
            // Resend de-duplicates on this key, so a retry after a timeout cannot send twice.
            "Idempotency-Key": `outbox-${row.id}`,
          },
          body: JSON.stringify({
            from: Deno.env.get("REMINDER_FROM"),
            to: [profile.email],
            subject: msg.subject,
            text: msg.text,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`resend ${res.status}: ${body?.message ?? "error"}`);
        providerId = body.id ?? null;
        ok = true;
      } else {
        const { data: consent } = await sb
          .from("whatsapp_consents")
          .select("phone_e164, opted_out_at")
          .eq("person_id", row.recipient_id)
          .eq("studio_id", row.studio_id)
          .single();
        if (!consent || consent.opted_out_at) throw new Error("no opt-in");
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${Deno.env.get("WHATSAPP_PHONE_NUMBER_ID")}/messages`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${Deno.env.get("WHATSAPP_ACCESS_TOKEN")}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to: consent.phone_e164.replace("+", ""),
              type: "template",
              template: {
                name: WHATSAPP_TEMPLATES[row.event],
                language: { code: "en" },
                components: [
                  {
                    type: "body",
                    parameters: whatsappParams(row.event, row.payload, tz).map((text) => ({ type: "text", text })),
                  },
                ],
              },
            }),
          },
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`whatsapp ${res.status}: ${body?.error?.message ?? "error"}`);
        providerId = body.messages?.[0]?.id ?? null;
        ok = true;
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }

    await sb.rpc("mark_outbox_result", { p_id: row.id, p_ok: ok, p_provider_id: providerId, p_error: error });
    if (ok) sent++;
    else failed++;
  }

  return Response.json({ claimed: rows.length, sent, failed });
});
