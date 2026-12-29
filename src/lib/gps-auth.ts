import { createHash, timingSafeEqual } from "node:crypto";
import { extractPresentedSecret } from "./webhook-auth";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function readGpsWebhookSecret(): string {
  return process.env.FIELD_GPS_WEBHOOK_TOKEN?.trim() ?? "";
}

export function gpsWebhookAuthorized(request: Request): boolean {
  const expected = readGpsWebhookSecret();
  const presented =
    extractPresentedSecret(request) || request.headers.get("x-field-gps-token")?.trim() || "";
  if (!expected || !presented) return false;
  return timingSafeEqual(digest(expected), digest(presented));
}
