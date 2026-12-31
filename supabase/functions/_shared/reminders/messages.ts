// Reminder copy and WhatsApp template mapping. Pure functions, no I/O.
// Plain words and real times only. Times are shown in the studio's timezone.

export const REMINDER_EVENTS = [
  "assigned",
  "schedule_changed",
  "schedule_cancelled",
  "morning_schedule",
  "starting_soon",
  "due_tomorrow",
  "overdue",
  "review_requested",
  "leave_requested",
] as const;

export type ReminderEvent = (typeof REMINDER_EVENTS)[number];

export type Rendered = { subject: string; text: string };

// WhatsApp utility templates. Create and approve these in Meta Business Manager with these names.
// Each template takes the parameters listed here, in order.
export const WHATSAPP_TEMPLATES: Record<ReminderEvent, string> = {
  assigned: "dayboard_assigned",
  schedule_changed: "dayboard_schedule_changed",
  schedule_cancelled: "dayboard_schedule_cancelled",
  morning_schedule: "dayboard_morning_schedule",
  starting_soon: "dayboard_starting_soon",
  due_tomorrow: "dayboard_due_tomorrow",
  overdue: "dayboard_overdue",
  review_requested: "dayboard_review_requested",
  leave_requested: "dayboard_leave_requested",
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function timeIn(iso: unknown, tz: string): string {
  if (typeof iso !== "string" || iso === "") return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

function dayIn(iso: unknown, tz: string): string {
  if (typeof iso !== "string" || iso === "") return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
}

function range(start: unknown, end: unknown, tz: string): string {
  return `${dayIn(start, tz)}, ${timeIn(start, tz)}–${timeIn(end, tz)}`;
}

// Parameters for the WhatsApp template, in the order the template expects.
export function whatsappParams(
  event: ReminderEvent,
  p: Record<string, unknown>,
  tz: string,
): string[] {
  const title = str(p.task_title);
  switch (event) {
    case "assigned":
    case "schedule_changed":
      return [title, range(p.starts_at, p.ends_at, tz)];
    case "schedule_cancelled":
      return [title, range(p.starts_at, p.ends_at, tz)];
    case "starting_soon":
      return [title, timeIn(p.starts_at, tz)];
    case "due_tomorrow":
      return [title, dayIn(p.due_at, tz)];
    case "overdue":
      return [title];
    case "review_requested":
      return [title, str(p.person_name)];
    case "leave_requested":
      return [str(p.person_name), range(p.starts_at, p.ends_at, tz)];
    case "morning_schedule": {
      const blocks = Array.isArray(p.blocks) ? (p.blocks as Record<string, unknown>[]) : [];
      const lines = blocks.map((b) => `${str(b.task_title)} ${timeIn(b.starts_at, tz)}–${timeIn(b.ends_at, tz)}`);
      return [String(blocks.length), lines.join("; ")];
    }
  }
}

export function renderReminder(event: ReminderEvent, p: Record<string, unknown>, tz: string): Rendered {
  const title = str(p.task_title);
  switch (event) {
    case "assigned":
      return {
        subject: `New work: ${title}`,
        text: `You are booked for "${title}", ${range(p.starts_at, p.ends_at, tz)}.`,
      };
    case "schedule_changed":
      return {
        subject: `Time changed: ${title}`,
        text: `The time for "${title}" changed. It is now ${range(p.starts_at, p.ends_at, tz)}.`,
      };
    case "schedule_cancelled":
      return {
        subject: `Booking cancelled: ${title}`,
        text: `"${title}" is no longer booked for you (it was ${range(p.starts_at, p.ends_at, tz)}).`,
      };
    case "morning_schedule": {
      const blocks = Array.isArray(p.blocks) ? (p.blocks as Record<string, unknown>[]) : [];
      if (blocks.length === 0) {
        return { subject: "Your day", text: "Nothing is scheduled for you today." };
      }
      const lines = blocks.map((b) => `- ${str(b.task_title)}: ${timeIn(b.starts_at, tz)}–${timeIn(b.ends_at, tz)}`);
      return {
        subject: `Your day: ${blocks.length} ${blocks.length === 1 ? "booking" : "bookings"}`,
        text: ["Today's schedule:", ...lines].join("\n"),
      };
    }
    case "starting_soon":
      return {
        subject: `Starting soon: ${title}`,
        text: `"${title}" starts at ${timeIn(p.starts_at, tz)}.`,
      };
    case "due_tomorrow":
      return {
        subject: `Due tomorrow: ${title}`,
        text: `"${title}" is due ${dayIn(p.due_at, tz)}.`,
      };
    case "overdue":
      return {
        subject: `Overdue: ${title}`,
        text: `"${title}" is past its due date and not done yet.`,
      };
    case "review_requested":
      return {
        subject: `Ready for review: ${title}`,
        text: `${str(p.person_name) || "Someone"} sent "${title}" for review.`,
      };
    case "leave_requested":
      return {
        subject: `Leave request from ${str(p.person_name)}`,
        text: `${str(p.person_name)} asked for leave, ${range(p.starts_at, p.ends_at, tz)}.${
          str(p.note) ? ` Note: ${str(p.note)}` : ""
        } Approve or reject it in DayBoard.`,
      };
  }
}
