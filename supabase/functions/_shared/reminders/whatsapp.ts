// WhatsApp Cloud API webhook helpers. Outbound only: no chatbot, and no replies.
// Accepts delivery statuses and the word STOP. Everything else is ignored.
import { createHmac, timingSafeEqual } from "node:crypto";

// Meta signs the raw request body with the app secret: header "sha256=<hex>".
export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header || !appSecret || !header.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const got = header.slice("sha256=".length);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(got, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export type StatusUpdate = { providerId: string; status: string; error: string | null };

type Json = Record<string, unknown>;

function asArray(v: unknown): Json[] {
  return Array.isArray(v) ? (v as Json[]) : [];
}

function changes(body: unknown): Json[] {
  const out: Json[] = [];
  for (const entry of asArray((body as Json)?.entry)) {
    for (const change of asArray(entry.changes)) out.push(change.value as Json);
  }
  return out.filter(Boolean);
}

// Delivery statuses for messages we sent (sent, delivered, read, failed).
export function parseStatusUpdates(body: unknown): StatusUpdate[] {
  const out: StatusUpdate[] = [];
  for (const value of changes(body)) {
    for (const s of asArray(value.statuses)) {
      const id = typeof s.id === "string" ? s.id : "";
      const status = typeof s.status === "string" ? s.status : "";
      if (!id || !status) continue;
      const err = asArray(s.errors)[0];
      out.push({
        providerId: id,
        status,
        error: err ? String(err.title ?? err.message ?? "failed") : null,
      });
    }
  }
  return out;
}

// Phone numbers (E.164, with +) that sent exactly STOP. Other inbound messages are ignored.
export function parseStopMessages(body: unknown): string[] {
  const phones: string[] = [];
  for (const value of changes(body)) {
    for (const m of asArray(value.messages)) {
      const text = (m.text as Json | undefined)?.body;
      const from = typeof m.from === "string" ? m.from : "";
      if (m.type === "text" && typeof text === "string" && text.trim().toUpperCase() === "STOP" && /^\d{8,15}$/.test(from)) {
        phones.push(`+${from}`);
      }
    }
  }
  return [...new Set(phones)];
}
