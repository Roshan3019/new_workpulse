import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  REMINDER_EVENTS,
  WHATSAPP_TEMPLATES,
  renderReminder,
  whatsappParams,
} from "@/supabase/functions/_shared/reminders/messages";
import { parseStatusUpdates, parseStopMessages, verifyMetaSignature } from "@/supabase/functions/_shared/reminders/whatsapp";

const SECRET = "test-app-secret";
const sign = (body: string, secret = SECRET) =>
  "sha256=" + createHmac("sha256", secret).update(body, "utf8").digest("hex");

describe("WhatsApp webhook signature", () => {
  const body = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [] } }] }] });

  it("accepts a body signed with the app secret", () => {
    expect(verifyMetaSignature(body, sign(body), SECRET)).toBe(true);
  });

  it("rejects a changed body", () => {
    expect(verifyMetaSignature(body + " ", sign(body), SECRET)).toBe(false);
  });

  it("rejects a signature from another secret", () => {
    expect(verifyMetaSignature(body, sign(body, "other"), SECRET)).toBe(false);
  });

  it("rejects a missing or malformed header", () => {
    expect(verifyMetaSignature(body, null, SECRET)).toBe(false);
    expect(verifyMetaSignature(body, "md5=abc", SECRET)).toBe(false);
    expect(verifyMetaSignature(body, sign(body), "")).toBe(false);
  });
});

describe("WhatsApp webhook parsing", () => {
  const statusBody = {
    entry: [
      {
        changes: [
          {
            value: {
              statuses: [
                { id: "wamid.A", status: "delivered" },
                { id: "wamid.B", status: "failed", errors: [{ title: "Recipient not reachable" }] },
              ],
            },
          },
        ],
      },
    ],
  };

  it("reads delivery statuses", () => {
    expect(parseStatusUpdates(statusBody)).toEqual([
      { providerId: "wamid.A", status: "delivered", error: null },
      { providerId: "wamid.B", status: "failed", error: "Recipient not reachable" },
    ]);
  });

  const msg = (text: string, from = "919876543210", type = "text") => ({
    entry: [{ changes: [{ value: { messages: [{ from, type, text: { body: text } }] } }] }],
  });

  it("recognises STOP in any case, with spaces", () => {
    expect(parseStopMessages(msg("STOP"))).toEqual(["+919876543210"]);
    expect(parseStopMessages(msg("  stop  "))).toEqual(["+919876543210"]);
  });

  it("ignores anything other than the word STOP", () => {
    expect(parseStopMessages(msg("please stop sending"))).toEqual([]);
    expect(parseStopMessages(msg("hi"))).toEqual([]);
    expect(parseStopMessages(msg("STOP", "12ab"))).toEqual([]);
    expect(parseStopMessages(msg("STOP", "919876543210", "image"))).toEqual([]);
  });

  it("returns nothing for an unknown payload", () => {
    expect(parseStopMessages({})).toEqual([]);
    expect(parseStatusUpdates(null)).toEqual([]);
  });
});

describe("reminder copy", () => {
  const tz = "Asia/Kolkata";
  const block = {
    task_title: "Logo draft",
    starts_at: "2027-01-04T05:30:00Z", // 11:00 AM IST
    ends_at: "2027-01-04T06:30:00Z", // 12:00 PM IST
  };

  it("renders every event with a subject and text", () => {
    for (const ev of REMINDER_EVENTS) {
      const r = renderReminder(ev, { ...block, person_name: "Asha", due_at: block.starts_at, blocks: [block] }, tz);
      expect(r.subject.length).toBeGreaterThan(0);
      expect(r.text.length).toBeGreaterThan(0);
    }
  });

  it("shows the real time in the studio timezone", () => {
    const r = renderReminder("assigned", block, tz);
    expect(r.text).toMatch(/11:00/);
    expect(r.text).toMatch(/12:00/);
    expect(r.subject).toBe("New work: Logo draft");
  });

  it("keeps the review subject that the end-to-end test checks", () => {
    expect(renderReminder("review_requested", { task_title: "Logo draft", person_name: "Asha" }, tz).subject).toBe(
      "Ready for review: Logo draft",
    );
  });

  it("says nothing is scheduled when the morning digest is empty", () => {
    expect(renderReminder("morning_schedule", { blocks: [] }, tz).text).toBe("Nothing is scheduled for you today.");
  });

  it("gives every event a WhatsApp template name", () => {
    for (const ev of REMINDER_EVENTS) {
      expect(WHATSAPP_TEMPLATES[ev]).toMatch(/^dayboard_[a-z_]+$/);
    }
  });

  it("builds WhatsApp template parameters in order", () => {
    expect(whatsappParams("assigned", block, tz)).toEqual(["Logo draft", "Mon, 4 Jan, 11:00 am–12:00 pm"]);
    expect(whatsappParams("morning_schedule", { blocks: [block, block] }, tz)[0]).toBe("2");
  });
});
