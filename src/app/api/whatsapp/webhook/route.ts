import { jsonError, jsonOk } from "@/lib/http";
import { handleWhatsAppWebhook, verifyWhatsAppSignature } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim() ?? "";
  if (mode === "subscribe" && expected && token === expected) {
    return new Response(challenge, { status: 200 });
  }
  return jsonError("WhatsApp verify token rejected", 403);
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 64 * 1024) return jsonError("Payload too large", 413);
  if (!verifyWhatsAppSignature(raw, request.headers.get("x-hub-signature-256"))) {
    return jsonError("Invalid WhatsApp signature", 401);
  }
  try {
    await handleWhatsAppWebhook(JSON.parse(raw) as Record<string, unknown>);
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to process WhatsApp webhook", 400);
  }
}
