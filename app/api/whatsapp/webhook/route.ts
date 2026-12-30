// WhatsApp Cloud API webhook. Outbound only: it records delivery statuses and handles STOP.
// It never replies to a message, and it never answers a person's text with anything else.
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  parseStatusUpdates,
  parseStopMessages,
  verifyMetaSignature,
} from "@/supabase/functions/_shared/reminders/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Meta's one-time check when the webhook is added.
export function GET(req: Request) {
  const url = new URL(req.url);
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN ?? "";
  if (
    verifyToken &&
    url.searchParams.get("hub.mode") === "subscribe" &&
    url.searchParams.get("hub.verify_token") === verifyToken
  ) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  const appSecret = process.env.WHATSAPP_APP_SECRET ?? "";
  // Anything unsigned is refused, even when the channel is off.
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), appSecret)) {
    return new Response("invalid signature", { status: 401 });
  }
  if (process.env.WHATSAPP_ENABLED !== "true") {
    return new Response("ok", { status: 200 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("ok", { status: 200 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !serviceKey) return new Response("server not configured", { status: 500 });
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

  for (const s of parseStatusUpdates(body)) {
    await sb.rpc("record_whatsapp_status", {
      p_provider_id: s.providerId,
      p_status: s.status,
      p_error: s.error,
    });
  }
  for (const phone of parseStopMessages(body)) {
    await sb.rpc("whatsapp_stop", { p_phone: phone });
  }

  // Always 200 once the signature is valid, so Meta does not retry the same events forever.
  return NextResponse.json({ received: true });
}
