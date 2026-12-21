import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function readWebhookSecret(): string {
  return (
    process.env.CRM_WEBHOOK_TOKEN?.trim() ||
    process.env.SOLAR_OPS_LEAD_WEBHOOK_TOKEN?.trim() ||
    ""
  );
}

export function extractPresentedSecret(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return request.headers.get("x-webhook-secret")?.trim() ?? "";
}

export function webhookAuthorized(request: Request): boolean {
  const expected = readWebhookSecret();
  const presented = extractPresentedSecret(request);
  if (!expected || !presented) return false;
  return timingSafeEqual(digest(expected), digest(presented));
}
