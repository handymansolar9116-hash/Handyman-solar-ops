import { createHash } from "node:crypto";
import { sql } from "./db";
import { createId, nowIso } from "./ids";
import { capiLiveConfigured, recordExternalCall } from "./phase1-runtime";
import type { Deal } from "./types";

function sha256(value: string) {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

function digits(phone: string) {
  return phone.replace(/\D/g, "");
}

export async function queueConversionEvent(deal: Deal, eventName: "qualified_lead" | "purchase", valueMyr: number) {
  const existing = await sql<{ id: string }>(
    "select id from ad_conversion_events where deal_id = $1 and event_name = $2 limit 1",
    [deal.id, eventName],
  );
  if (existing[0]) return existing[0].id;
  const id = createId("capi");
  await sql(
    `insert into ad_conversion_events
      (id, deal_id, event_name, fbclid, ttclid, gclid, phone_hash, email_hash, value_myr, status, destination, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'queued','meta_tiktok', now())`,
    [
      id,
      deal.id,
      eventName,
      deal.fbclid ?? null,
      deal.ttclid ?? null,
      deal.gclid ?? null,
      deal.phone ? sha256(digits(deal.phone)) : null,
      deal.email ? sha256(deal.email) : null,
      valueMyr,
    ],
  );
  await flushConversionEvents();
  return id;
}

export async function listConversionEvents() {
  return sql<Record<string, unknown>>(
    `select id, deal_id, event_name, fbclid, ttclid, gclid, value_myr, status, destination, created_at, sent_at, last_error
     from ad_conversion_events order by created_at desc limit 50`,
  );
}

async function sendMeta(event: Record<string, unknown>) {
  const pixel = process.env.META_PIXEL_ID!.trim();
  const token = process.env.META_CAPI_TOKEN!.trim();
  await recordExternalCall();
  const response = await fetch(`https://graph.facebook.com/v21.0/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      data: [
        {
          event_name: event.event_name === "purchase" ? "Purchase" : "Lead",
          event_time: Math.floor(Date.now() / 1000),
          action_source: "system_generated",
          user_data: {
            ph: event.phone_hash ? [event.phone_hash] : undefined,
            em: event.email_hash ? [event.email_hash] : undefined,
            fbc: event.fbclid || undefined,
          },
          custom_data: { currency: "MYR", value: Number(event.value_myr ?? 0) },
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`Meta CAPI failed (${response.status})`);
}

async function sendTikTok(event: Record<string, unknown>) {
  const pixel = process.env.TIKTOK_PIXEL_ID!.trim();
  const token = process.env.TIKTOK_EVENTS_TOKEN!.trim();
  await recordExternalCall();
  const response = await fetch("https://business-api.tiktok.com/open_api/v1.3/event/track/", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Access-Token": token },
    body: JSON.stringify({
      event_source: "web",
      event_source_id: pixel,
      data: [
        {
          event: event.event_name === "purchase" ? "CompletePayment" : "SubmitForm",
          event_time: Math.floor(Date.now() / 1000),
          user: { ttclid: event.ttclid || undefined, phone: event.phone_hash || undefined, email: event.email_hash || undefined },
          properties: { currency: "MYR", value: Number(event.value_myr ?? 0) },
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`TikTok Events failed (${response.status})`);
}

export async function flushConversionEvents() {
  if (!capiLiveConfigured()) return { sent: 0, queued: true };
  const rows = await sql<Record<string, unknown>>("select * from ad_conversion_events where status = 'queued'");
  let sent = 0;
  for (const event of rows) {
    try {
      if (process.env.META_PIXEL_ID?.trim() && process.env.META_CAPI_TOKEN?.trim()) await sendMeta(event);
      if (process.env.TIKTOK_PIXEL_ID?.trim() && process.env.TIKTOK_EVENTS_TOKEN?.trim()) await sendTikTok(event);
      await sql("update ad_conversion_events set status = 'sent', sent_at = $2, last_error = null where id = $1", [
        event.id,
        nowIso(),
      ]);
      sent += 1;
    } catch (error) {
      await sql("update ad_conversion_events set last_error = $2 where id = $1", [
        event.id,
        error instanceof Error ? error.message : "send failed",
      ]);
    }
  }
  return { sent, queued: false };
}

export async function resetConversionEvents() {
  await sql("delete from ad_conversion_events");
}
