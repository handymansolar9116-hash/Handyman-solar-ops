import { sql } from "./db";

export function whatsappLiveConfigured() {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() &&
      process.env.WHATSAPP_APP_SECRET?.trim() &&
      process.env.WHATSAPP_VERIFY_TOKEN?.trim(),
  );
}

export function capiLiveConfigured() {
  return Boolean(
    (process.env.META_PIXEL_ID?.trim() && process.env.META_CAPI_TOKEN?.trim()) ||
      (process.env.TIKTOK_PIXEL_ID?.trim() && process.env.TIKTOK_EVENTS_TOKEN?.trim()),
  );
}

export async function recordExternalCall() {
  await sql(
    `insert into phase1_runtime (id, external_calls, updated_at)
     values ('main', 1, now())
     on conflict (id) do update set external_calls = phase1_runtime.external_calls + 1, updated_at = now()`,
  );
}

export async function externalCallCount() {
  const rows = await sql<{ external_calls: number }>("select external_calls from phase1_runtime where id = 'main'");
  return Number(rows[0]?.external_calls ?? 0);
}

export async function resetPhase1Runtime() {
  await sql(
    `insert into phase1_runtime (id, external_calls, updated_at)
     values ('main', 0, now())
     on conflict (id) do update set external_calls = 0, updated_at = now()`,
  );
}
