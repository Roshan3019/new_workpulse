"use client";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { S } from "@/lib/strings";
import { useWorkspace } from "@/lib/data/workspace-context";

type Channel = "email" | "whatsapp";
type Ev =
  | "assigned" | "schedule_changed" | "schedule_cancelled" | "morning_schedule"
  | "starting_soon" | "due_tomorrow" | "overdue" | "review_requested" | "leave_requested";

const PERSON_EVENTS: Ev[] = ["assigned", "schedule_changed", "schedule_cancelled", "morning_schedule", "starting_soon", "due_tomorrow", "overdue"];
const ADMIN_EVENTS: Ev[] = ["review_requested", "leave_requested"];
// Matches the database default: email only, a few key messages.
const EMAIL_DEFAULT_ON: Ev[] = ["assigned", "schedule_changed", "schedule_cancelled", "morning_schedule", "review_requested", "leave_requested"];

const WHATSAPP_ON = process.env.NEXT_PUBLIC_WHATSAPP_ENABLED === "true";

const inputCls = "h-control w-full rounded-card border border-border bg-surface px-4 text-body placeholder:text-secondary max-md:min-h-12";

export default function RemindersPage() {
  const ws = useWorkspace();
  const { supabase, studioId, me, isAdmin } = ws;
  const events = isAdmin ? [...PERSON_EVENTS, ...ADMIN_EVENTS] : PERSON_EVENTS;

  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Record<string, boolean>>({});
  const [consent, setConsent] = useState<{ phone: string; optedOut: boolean } | null>(null);
  const [phone, setPhone] = useState("");
  const [agree, setAgree] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [s, c] = await Promise.all([
        supabase.from("reminder_settings").select("channel, event, enabled").eq("person_id", me.userId).eq("studio_id", studioId),
        supabase.from("whatsapp_consents").select("phone_e164, opted_out_at").eq("person_id", me.userId).eq("studio_id", studioId).maybeSingle(),
      ]);
      if (!alive) return;
      const map: Record<string, boolean> = {};
      for (const r of (s.data ?? []) as { channel: Channel; event: Ev; enabled: boolean }[]) map[`${r.channel}:${r.event}`] = r.enabled;
      setSettings(map);
      if (c.data) setConsent({ phone: c.data.phone_e164 as string, optedOut: c.data.opted_out_at != null });
      setLoaded(true);
    })();
    return () => { alive = false; };
  }, [supabase, studioId, me.userId]);

  const isOn = (channel: Channel, event: Ev): boolean => {
    const key = `${channel}:${event}`;
    if (key in settings) return settings[key];
    return channel === "email" && EMAIL_DEFAULT_ON.includes(event);
  };

  async function setEvent(channel: Channel, event: Ev, enabled: boolean) {
    setError(null); setMessage(null);
    const key = `${channel}:${event}`;
    setSettings((prev) => ({ ...prev, [key]: enabled }));
    const { error: e } = await supabase.rpc("set_reminder_setting", { p_studio: studioId, p_channel: channel, p_event: event, p_enabled: enabled });
    if (e) {
      setSettings((prev) => ({ ...prev, [key]: !enabled }));
      setError(S.reminders.saveFailed);
    } else setMessage(S.reminders.saved);
  }

  async function turnOnWhatsapp() {
    setError(null); setMessage(null);
    if (!agree) { setError(S.reminders.consentRequired); return; }
    const { error: e } = await supabase.rpc("whatsapp_opt_in", { p_studio: studioId, p_phone: phone.trim() });
    if (e) { setError(e.message); return; }
    setConsent({ phone: phone.trim(), optedOut: false });
    setAgree(false);
    setMessage(S.reminders.saved);
  }

  async function turnOffWhatsapp() {
    setError(null); setMessage(null);
    const { error: e } = await supabase.rpc("whatsapp_opt_out", { p_studio: studioId });
    if (e) { setError(S.reminders.saveFailed); return; }
    setConsent((c) => (c ? { ...c, optedOut: true } : c));
    setMessage(S.reminders.saved);
  }

  const whatsappOn = consent !== null && !consent.optedOut;

  return (
    <AppShell role={isAdmin ? "admin" : "member"}>
      <h1 className="text-title">{S.reminders.title}</h1>
      <p className="mt-2 text-body text-secondary">{S.reminders.intro}</p>

      {error && <p role="alert" className="mt-4 text-body text-overdue-fg">{error}</p>}
      {message && <p role="status" className="mt-4 text-body text-free-fg">{message}</p>}

      {!loaded ? (
        <p className="hint mt-6">{S.reminders.loading}</p>
      ) : (
        <section aria-labelledby="reminder-events" className="mt-6">
          <h2 id="reminder-events">{S.reminders.eventsHeading}</h2>
          <table className="mt-4 w-full text-left text-body">
            <thead>
              <tr className="text-secondary">
                <th scope="col" className="px-0 py-2 font-medium">{" "}</th>
                <th scope="col" className="px-0 py-2 font-medium">{S.reminders.email}</th>
                <th scope="col" className="px-0 py-2 font-medium">{S.reminders.whatsapp}</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev} className="border-t border-border">
                  <th scope="row" className="px-0 py-4 pr-4 font-normal">{S.reminders.eventLabel[ev]}</th>
                  <td className="px-0 py-4">
                    <label className="flex min-h-12 items-center gap-4">
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        checked={isOn("email", ev)}
                        onChange={(e) => setEvent("email", ev, e.target.checked)}
                        aria-label={`${S.reminders.email}: ${S.reminders.eventLabel[ev]}`}
                      />
                      <span className="sr-only">{S.reminders.email}</span>
                    </label>
                  </td>
                  <td className="px-0 py-4">
                    <label className="flex min-h-12 items-center gap-4">
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        disabled={!whatsappOn}
                        checked={whatsappOn && isOn("whatsapp", ev)}
                        onChange={(e) => setEvent("whatsapp", ev, e.target.checked)}
                        aria-label={`${S.reminders.whatsapp}: ${S.reminders.eventLabel[ev]}`}
                      />
                      <span className="sr-only">{S.reminders.whatsapp}</span>
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className="mt-8">{S.reminders.whatsappHeading}</h2>
          {!WHATSAPP_ON ? (
            <p className="hint mt-2">{S.reminders.whatsappOff}</p>
          ) : whatsappOn ? (
            <div className="mt-4 space-y-4">
              <p className="text-body">{S.reminders.whatsappOn} {consent?.phone}</p>
              <Button variant="secondary" onClick={turnOffWhatsapp}>{S.reminders.turnOffWhatsapp}</Button>
            </div>
          ) : (
            <div className="mt-4 max-w-md space-y-4">
              <p className="text-secondary">{S.reminders.whatsappOffNote}</p>
              <label className="block">
                <span className="label mb-2 block">{S.reminders.phoneLabel}</span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  className={inputCls}
                />
                <span className="hint mt-2 block">{S.reminders.phoneHint}</span>
              </label>
              <label className="flex items-start gap-4">
                <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>{S.reminders.whatsappConsent}</span>
              </label>
              <Button onClick={turnOnWhatsapp} disabled={!phone.trim()}>{S.reminders.turnOnWhatsapp}</Button>
            </div>
          )}
        </section>
      )}
    </AppShell>
  );
}
