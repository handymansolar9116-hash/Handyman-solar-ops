import { gpsWebhookAuthorized } from "@/lib/gps-auth";
import { parseTrackerPayload, recordPing } from "@/lib/gps";
import { jsonError, jsonOk, readJson } from "@/lib/http";
import { clientBucket, enforceRateLimit } from "@/lib/rate-limit";
import { requireViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limit = await enforceRateLimit(clientBucket(request, "gps-ping"), 120, 60);
  if (!limit.ok) return jsonError("Too many GPS pings. Please retry shortly.", 429);

  const webhookOk = gpsWebhookAuthorized(request);
  if (!webhookOk) {
    const viewer = await requireViewer(request);
    if (viewer instanceof Response) return viewer;
  }

  try {
    const body = await readJson<Record<string, unknown>>(request);
    const ping = parseTrackerPayload(body);
    if (webhookOk && ping.source === "web_gps") {
      ping.source = body.device_id ? "traccar" : "owntracks";
    }
    const worker = await recordPing(ping);
    return jsonOk({ ok: true, worker });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to record GPS ping", 400);
  }
}
